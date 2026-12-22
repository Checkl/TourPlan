"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { parseFields, validateFieldValues } from "@/lib/domain/registration";
import { t } from "@/i18n/de";
import { after } from "next/server";
import { appOrigin } from "@/lib/print";
import { sendTeamMail } from "@/lib/teamMail";
import { onlineActive } from "@/lib/payment";
import { ensurePayToken } from "@/lib/payments/link";
import { availableProviders } from "@/lib/payments/providers";
import { tryCloseOpenPayments } from "@/lib/payments/service";

type Result = { error?: string };

const refresh = (id: string) => {
  revalidatePath(`/dashboard/t/${id}/teams`);
  revalidatePath(`/dashboard/t/${id}`);
};

/** Stellt sicher, dass das Team zum Turnier gehört und das Konto Zugriff hat */
async function requireTeam(tournamentId: string, teamId: string) {
  await requireTournamentAccess(tournamentId);
  const team = await db.team.findFirst({ where: { id: teamId, tournamentId } });
  if (!team) throw new Error("Team nicht gefunden");
  return team;
}

/** Ein oder mehrere Teams anlegen (eine Zeile = ein Team) */
export async function addTeamsAction(tournamentId: string, text: string): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const names = [...new Set(text.split("\n").map((l) => l.trim()).filter(Boolean))].map((n) => n.slice(0, 100));
  if (names.length === 0) return { error: t.teams.errors.nameRequired };
  if (names.length > 200) return { error: t.teams.errors.tooMany };
  await db.team.createMany({ data: names.map((name) => ({ tournamentId, name, status: "CONFIRMED" as const })) });
  refresh(tournamentId);
  return {};
}

const teamSchema = z.object({
  name: z.string().trim().min(1).max(100),
  contactName: z.string().trim().max(100),
  contactEmail: z.union([z.literal(""), z.email()]),
});

export async function updateTeamAction(
  tournamentId: string,
  teamId: string,
  data: { name: string; contactName: string; contactEmail: string; extra: Record<string, string | boolean> },
): Promise<Result> {
  await requireTeam(tournamentId, teamId);
  const parsed = teamSchema.safeParse({ ...data, contactEmail: data.contactEmail.trim() });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.path[0] === "contactEmail" ? t.auth.invalidEmail : t.teams.errors.nameRequired };
  }
  const tr = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { registrationFields: true } });
  // Die Leitung darf Pflichtfelder leer lassen – nur Werte bereinigen
  const fields = parseFields(tr.registrationFields).map((f) => ({ ...f, required: false }));
  const extra = validateFieldValues(fields, data.extra);
  if ("error" in extra) return { error: extra.error };
  await db.team.update({
    where: { id: teamId },
    data: {
      name: parsed.data.name,
      contactName: parsed.data.contactName || null,
      contactEmail: parsed.data.contactEmail || null,
      extraFields: extra.values,
    },
  });
  refresh(tournamentId);
  return {};
}

export async function setTeamStatusAction(tournamentId: string, teamId: string, status: "PENDING" | "CONFIRMED" | "WAITLIST") {
  const team = await requireTeam(tournamentId, teamId);
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: { entryFeeCents: true, paymentMode: true, paymentDeadlineDays: true },
  });
  // Online-Zahlung: Bestätigen reserviert den Platz und fordert zur Zahlung auf.
  // Bei einem schon reservierten Team heißt Bestätigen: Platz auch ohne Zahlung fest vergeben.
  if (status === "CONFIRMED" && team.status !== "CONFIRMED" && !team.paidAt && !team.reservedUntil && onlineActive(tr) && availableProviders().length > 0) {
    await db.team.update({
      where: { id: teamId },
      data: { status: "PENDING", reservedUntil: new Date(Date.now() + tr.paymentDeadlineDays * 86_400_000), reservedByOrganizer: true },
    });
    await ensurePayToken(teamId);
    refresh(tournamentId);
    const origin = await appOrigin();
    after(() => sendTeamMail(teamId, "paymentDue", origin));
    return;
  }
  // Kein Platz mehr: offene Bezahlseite schließen. Ist das Geld gerade angekommen oder die Zahlung in Arbeit, bleibt alles, wie es ist.
  if (status === "WAITLIST" && (await tryCloseOpenPayments(teamId)) !== "CLOSED") return refresh(tournamentId);
  // Wer von der Warteliste nachrückt, kommt ans Ende der Setzliste (kein Setzplatz)
  await db.team.update({ where: { id: teamId }, data: { status, reservedUntil: null, reservedByOrganizer: false, ...(status !== "CONFIRMED" ? { seed: null } : {}) } });
  refresh(tournamentId);
  // Team per Mail informieren, wenn sich der Status wirklich ändert
  if (team.status !== status && (status === "CONFIRMED" || status === "WAITLIST")) {
    const origin = await appOrigin();
    after(() => sendTeamMail(teamId, status === "CONFIRMED" ? "confirmed" : "waitlist", origin));
  }
}

export async function deleteTeamAction(tournamentId: string, teamId: string) {
  await requireTeam(tournamentId, teamId);
  // nicht löschen, solange eine Zahlung läuft oder gerade angekommen ist
  if ((await tryCloseOpenPayments(teamId)) !== "CLOSED") return refresh(tournamentId);
  await db.team.delete({ where: { id: teamId } });
  refresh(tournamentId);
}

/** Setzplatz eines Teams ändern; andere Teams mit gleichem Platz werden frei */
export async function setSeedAction(tournamentId: string, teamId: string, seed: number | null): Promise<Result> {
  await requireTeam(tournamentId, teamId);
  if (seed !== null && (!Number.isInteger(seed) || seed < 1 || seed > 500)) return { error: t.teams.errors.seed };
  await db.$transaction([
    ...(seed !== null
      ? [db.team.updateMany({ where: { tournamentId, seed, NOT: { id: teamId } }, data: { seed: null } })]
      : []),
    db.team.update({ where: { id: teamId }, data: { seed } }),
  ]);
  refresh(tournamentId);
  return {};
}

/** Startgeld als bezahlt markieren oder zurücknehmen (nur intern sichtbar) */
export async function setPaidAction(tournamentId: string, teamId: string, paid: boolean) {
  const team = await requireTeam(tournamentId, teamId);
  if (paid && (await tryCloseOpenPayments(teamId)) !== "CLOSED") return refresh(tournamentId);
  await db.team.update({
    where: { id: teamId },
    data: { paidAt: paid ? new Date() : null, ...(paid && team.reservedUntil ? { status: "CONFIRMED", reservedUntil: null, reservedByOrganizer: false } : {}) },
  });
  refresh(tournamentId);
  if (paid && team.reservedUntil) {
    const origin = await appOrigin();
    after(() => sendTeamMail(teamId, "paymentReceived", origin));
  }
}

/** Online-Zahlung als erstattet vermerken (die Erstattung selbst läuft beim Anbieter) */
export async function markRefundedAction(tournamentId: string, paymentId: string) {
  await requireTournamentAccess(tournamentId);
  const payment = await db.payment.findFirst({ where: { id: paymentId, tournamentId, status: "PAID", refundedAt: null } });
  if (!payment) return refresh(tournamentId);
  await db.$transaction([
    db.payment.update({ where: { id: payment.id }, data: { refundedAt: new Date() } }),
    // nur zurücknehmen, wenn genau diese Zahlung das Team bezahlt gemacht hat
    ...(payment.teamId && payment.paidAt ? [db.team.updateMany({ where: { id: payment.teamId, paidAt: payment.paidAt }, data: { paidAt: null } })] : []),
  ]);
  refresh(tournamentId);
}
