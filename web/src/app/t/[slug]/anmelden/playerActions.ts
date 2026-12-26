"use server";

import { after } from "next/server";
import { z } from "zod";
import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { GENDERS } from "@/lib/domain/playerDraw";
import { parseFields, statusForNewRegistration, validateFieldValues, withCapacity } from "@/lib/domain/registration";
import { transferActive } from "@/lib/payment";
import { sendPlayerMail, sendPlayerNotice } from "@/lib/playerMail";
import { appOrigin } from "@/lib/print";
import { transferInfo, type PaymentInfo } from "@/lib/transferInfo";
import { t } from "@/i18n/de";

const p = t.publicPage;
const F = t.players.form;

export type PlayerRegisterState =
  | { error: string }
  | { done: { name: string; status: "CONFIRMED" | "PENDING" | "WAITLIST"; waitlistPos: number; payment?: PaymentInfo } }
  | undefined;

const baseSchema = z.object({
  name: z.string().trim().min(1, F.errors.name).max(100),
  email: z.string().trim().pipe(z.email(p.errors.email)),
  gender: z.enum(GENDERS, F.errors.gender),
});

/** Einzelne Person anmelden; Plätze werden wie bei Teams unter einer Sperre auf dem Turnier vergeben */
export async function registerPlayerAction(slug: string, _: PlayerRegisterState, formData: FormData): Promise<PlayerRegisterState> {
  // Unsichtbares Feld gegen Spam-Bots: echte Menschen lassen es leer
  if (String(formData.get("website") ?? "") !== "") return { error: p.errors.notPossible };
  const base = baseSchema.safeParse({ name: formData.get("name") ?? "", email: formData.get("email") ?? "", gender: formData.get("gender") ?? "" });
  if (!base.success) return { error: base.error.issues[0]?.message ?? p.errors.notPossible };
  const extraRaw: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (k.startsWith("extra.") && typeof v === "string") extraRaw[k.slice(6)] = v;
  const email = base.data.email.toLowerCase();

  const origin = await appOrigin();
  const result = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Tournament" WHERE slug = ${slug} FOR UPDATE`;
    if (rows.length === 0) return { error: p.errors.notPossible };
    const tr = await withPaymentAccount(await tx.tournament.findUniqueOrThrow({ where: { id: rows[0].id } }), tx);
    if (tr.status === "DRAFT" || tr.registrationMode !== "PLAYERS") return { error: p.errors.notPossible };

    const extra = validateFieldValues(parseFields(tr.registrationFields), extraRaw);
    if ("error" in extra) return { error: extra.error };

    // Name und Mail zusammen: Familien teilen sich manchmal eine Adresse
    const duplicate = await tx.player.findFirst({ where: { tournamentId: tr.id, email, name: { equals: base.data.name, mode: "insensitive" } } });
    if (duplicate) return { error: F.errors.duplicate };

    const occupied = await tx.player.count({ where: { tournamentId: tr.id, status: { not: "WAITLIST" } } });
    const status = statusForNewRegistration(withCapacity(tr), occupied);
    if (!status) return { error: p.errors.notPossible };

    const player = await tx.player.create({
      data: { tournamentId: tr.id, name: base.data.name, email, gender: base.data.gender, status, viaForm: true, extraFields: extra.values },
    });
    const waitlistPos = status === "WAITLIST" ? await tx.player.count({ where: { tournamentId: tr.id, status: "WAITLIST" } }) : 0;
    return { id: player.id, done: { name: player.name, status, waitlistPos }, pay: status === "CONFIRMED" && transferActive(tr) ? tr : null };
  });
  if ("error" in result) return result;

  after(async () => {
    await sendPlayerMail(result.id, "received", origin);
    await sendPlayerNotice(result.id, origin);
  });
  // Zahlungsinfos gleich auf der Bestätigungsseite zeigen (Platz ist sicher)
  return { done: { ...result.done, ...(result.pay ? { payment: await transferInfo(result.pay, slug, result.done.name) } : {}) } };
}
