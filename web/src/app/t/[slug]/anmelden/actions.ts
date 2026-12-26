"use server";

import { z } from "zod";
import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { RESERVATION_MINUTES, occupiedSlots, parseFields, statusForNewRegistration, validateFieldValues } from "@/lib/domain/registration";
import { t } from "@/i18n/de";
import { after } from "next/server";
import { appOrigin } from "@/lib/print";
import { sendOrganizerNotice, sendTeamMail } from "@/lib/teamMail";
import { epcPayload, formatEuro, formatIban, onlineActive, paymentReference, transferActive } from "@/lib/payment";
import { qrSvg } from "@/lib/print";
import { newPayToken, payPath } from "@/lib/payments/link";
import { availableProviders } from "@/lib/payments/providers";
import { releaseExpired } from "@/lib/payments/service";

const p = t.publicPage;

export type PaymentInfo = { amount: string; holder: string; iban: string; bic: string | null; reference: string; note: string | null; qr: string };

export type RegisterState =
  | { error: string }
  | { done: { team: string; status: "CONFIRMED" | "PENDING" | "WAITLIST"; waitlistPos: number; payment?: PaymentInfo } }
  | undefined;

const baseSchema = z.object({
  teamName: z.string().trim().min(1, p.errors.teamName).max(100),
  contactName: z.string().trim().min(1, p.errors.contactName).max(100),
  contactEmail: z.string().trim().pipe(z.email(p.errors.email)),
});

export async function registerTeamAction(slug: string, _: RegisterState, formData: FormData): Promise<RegisterState> {
  // Unsichtbares Feld gegen Spam-Bots: echte Menschen lassen es leer
  if (String(formData.get("website") ?? "") !== "") return { error: p.errors.notPossible };

  const base = baseSchema.safeParse({
    teamName: formData.get("teamName") ?? "",
    contactName: formData.get("contactName") ?? "",
    contactEmail: formData.get("contactEmail") ?? "",
  });
  if (!base.success) return { error: base.error.issues[0]?.message ?? p.errors.notPossible };

  const extraRaw: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (k.startsWith("extra.") && typeof v === "string") extraRaw[k.slice(6)] = v;

  // Abgelaufene Reservierungen vorher freigeben (fragt beim Anbieter nach, deshalb außerhalb der Sperre)
  const target = await db.tournament.findUnique({ where: { slug }, select: { id: true } });
  if (target) await releaseExpired(target.id);

  // Plätze werden in einer Transaktion mit Sperre auf dem Turnier vergeben,
  // damit gleichzeitige Anmeldungen die Obergrenze nicht überschreiten.
  const origin = await appOrigin();
  const result = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Tournament" WHERE slug = ${slug} FOR UPDATE`;
    if (rows.length === 0) return { error: p.errors.notPossible };
    const tr = await withPaymentAccount(await tx.tournament.findUniqueOrThrow({ where: { id: rows[0].id } }), tx);
    if (tr.status === "DRAFT") return { error: p.errors.notPossible };

    const extra = validateFieldValues(parseFields(tr.registrationFields), extraRaw);
    if ("error" in extra) return { error: extra.error };

    const duplicate = await tx.team.findFirst({
      where: { tournamentId: tr.id, name: { equals: base.data.teamName, mode: "insensitive" } },
    });
    if (duplicate) return { error: p.errors.duplicate };

    const occupied = occupiedSlots(await tx.team.findMany({ where: { tournamentId: tr.id }, select: { status: true, reservedUntil: true } }));
    const status = statusForNewRegistration(tr, occupied);
    if (!status) return { error: p.errors.notPossible };

    // Online-Zahlung: Platz nur reservieren, fest wird er mit der Zahlung
    const payOnline = status === "CONFIRMED" && onlineActive(tr);
    if (payOnline && availableProviders().length === 0) {
      console.error(`Turnier ${tr.id}: Online-Zahlung ist gewählt, aber kein Anbieter eingerichtet`);
      return { error: p.errors.notPossible };
    }
    const payToken = payOnline ? newPayToken() : null;

    const team = await tx.team.create({
      data: {
        tournamentId: tr.id,
        name: base.data.teamName,
        contactName: base.data.contactName,
        contactEmail: base.data.contactEmail.toLowerCase(),
        status: payOnline ? "PENDING" : status,
        reservedUntil: payOnline ? new Date(Date.now() + RESERVATION_MINUTES * 60_000) : null,
        payToken,
        viaForm: true,
        extraFields: extra.values,
      },
    });
    const waitlistPos = status === "WAITLIST" ? await tx.team.count({ where: { tournamentId: tr.id, status: "WAITLIST" } }) : 0;
    const pay = status === "CONFIRMED" && transferActive(tr) ? tr : null;
    return { done: { team: base.data.teamName, status, waitlistPos }, teamId: team.id, pay, payToken, slug: tr.slug };
  });
  if ("error" in result) return result;

  if (result.payToken) {
    // Zahlungslink auch per Mail; die Turnierleitung erfährt von der Anmeldung, sobald bezahlt ist
    after(() => sendTeamMail(result.teamId, "paymentDue", origin));
    redirect(payPath(result.slug, result.payToken));
  }

  // Bestätigung an das Team und Hinweis an die Turnierleitung – erst nach der Antwort verschicken
  after(async () => {
    await sendTeamMail(result.teamId, "received", origin);
    await sendOrganizerNotice(result.teamId, origin);
  });
  // Zahlungsinfos gleich auf der Bestätigungsseite zeigen (Platz ist sicher)
  if (result.pay) {
    const reference = paymentReference(result.slug, result.done.team);
    const cfg = result.pay;
    return {
      done: {
        ...result.done,
        payment: {
          amount: formatEuro(cfg.entryFeeCents),
          holder: cfg.paymentHolder,
          iban: formatIban(cfg.paymentIban),
          bic: cfg.paymentBic,
          reference,
          note: cfg.paymentNote,
          qr: await qrSvg(epcPayload({ holder: cfg.paymentHolder, iban: cfg.paymentIban, bic: cfg.paymentBic, cents: cfg.entryFeeCents, reference })),
        },
      },
    };
  }
  return { done: result.done };
}
