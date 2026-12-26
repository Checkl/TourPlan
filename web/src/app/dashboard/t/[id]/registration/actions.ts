"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { defaultPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { TEAM_SIZE_MAX, TEAM_SIZE_MIN } from "@/lib/domain/playerDraw";
import { registrationFieldsSchema } from "@/lib/domain/registration";
import { NOTES_MAX, NOTES_MODES } from "@/lib/domain/registrationNotes";
import { localDateTime } from "@/lib/domain/settings";
import { localInputToDate } from "@/lib/timezone";
import { t } from "@/i18n/de";
import { parseAccount, parseEuro } from "@/lib/payment";
import { availableProviders } from "@/lib/payments/providers";
import { releaseExpired } from "@/lib/payments/service";
import { compactMailTexts, mailTextsSchema, type MailTexts } from "@/lib/teamMailTexts";

const S = t.players.settings;

const settingsSchema = z
  .object({
    registrationEnabled: z.boolean(),
    registrationOpensAt: localDateTime.nullable(),
    registrationClosesAt: localDateTime.nullable(),
    registrationMode: z.enum(["TEAMS", "PLAYERS"]),
    teamSize: z.number(S.errors.teamSize).int(S.errors.teamSize).min(TEAM_SIZE_MIN, S.errors.teamSize).max(TEAM_SIZE_MAX, S.errors.teamSize),
    maxPlayers: z.number().int().min(4).max(1000).nullable(),
    maxTeams: z.number().int().min(2).max(500).nullable(),
    waitlistEnabled: z.boolean(),
    registrationNeedsApproval: z.boolean(),
    showTeamList: z.boolean(),
    registrationFields: registrationFieldsSchema,
    registrationNotesMode: z.enum(NOTES_MODES),
    registrationNotes: z.string().max(NOTES_MAX).nullable(),
  })
  .refine((d) => !d.registrationOpensAt || !d.registrationClosesAt || d.registrationOpensAt < d.registrationClosesAt, {
    message: t.registration.errors.closeBeforeOpen,
  });

export type RegistrationSettingsInput = z.input<typeof settingsSchema>;

export async function saveRegistrationSettingsAction(
  tournamentId: string,
  input: RegistrationSettingsInput,
): Promise<{ error?: string; ok?: boolean }> {
  await requireTournamentAccess(tournamentId);
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t.wizard.errors.generic };
  const d = parsed.data;
  const current = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { registrationMode: true, paymentMode: true, entryFeeCents: true } });
  if (d.registrationMode !== current.registrationMode) {
    if (d.registrationMode === "PLAYERS") {
      if (current.paymentMode === "ONLINE" && current.entryFeeCents) return { error: S.errors.online };
      if ((await db.team.count({ where: { tournamentId, viaForm: true } })) > 0) return { error: S.errors.hasTeams };
    } else if ((await db.player.count({ where: { tournamentId } })) > 0) return { error: S.errors.hasPlayers };
  }
  await db.tournament.update({
    where: { id: tournamentId },
    data: {
      ...d,
      registrationNotes: d.registrationNotes?.trim() || null,
      registrationOpensAt: d.registrationOpensAt ? localInputToDate(d.registrationOpensAt) : null,
      registrationClosesAt: d.registrationClosesAt ? localInputToDate(d.registrationClosesAt) : null,
    },
  });
  revalidatePath(`/dashboard/t/${tournamentId}`, "layout");
  return { ok: true };
}

const mailSettingsSchema = z.object({ enabled: z.boolean(), texts: mailTextsSchema });

/** Mails an Teams ein-/ausschalten und eigene Texte speichern (nur Abweichungen vom Standard) */
export async function saveTeamMailSettingsAction(
  tournamentId: string,
  input: { enabled: boolean; texts: MailTexts },
): Promise<{ error?: string; ok?: boolean }> {
  await requireTournamentAccess(tournamentId);
  const parsed = mailSettingsSchema.safeParse(input);
  if (!parsed.success) return { error: t.teamMail.tooLong };
  await db.tournament.update({
    where: { id: tournamentId },
    data: { teamMailsEnabled: parsed.data.enabled, teamMailTexts: compactMailTexts(parsed.data.texts) },
  });
  revalidatePath(`/dashboard/t/${tournamentId}/registration`);
  return { ok: true };
}

export type PaymentSettingsInput = { mode: "TRANSFER" | "ONLINE"; deadlineDays: string; fee: string; ownAccount: boolean; holder: string; iban: string; bic: string; note: string };

/** Startgeld und Bankverbindung speichern (leerer Betrag = kein Startgeld) */
export async function savePaymentSettingsAction(tournamentId: string, input: PaymentSettingsInput): Promise<{ error?: string; ok?: boolean }> {
  await requireTournamentAccess(tournamentId);
  const P = t.payment.errors;
  const cents = parseEuro(input.fee);
  if (cents !== null && (Number.isNaN(cents) || cents < 0)) return { error: P.fee };
  const mode = input.mode === "ONLINE" ? "ONLINE" : "TRANSFER";
  const deadline = Number(input.deadlineDays);
  if (mode === "ONLINE") {
    const { registrationMode } = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { registrationMode: true } });
    if (cents && registrationMode === "PLAYERS") return { error: S.onlineOff };
    if (cents && availableProviders().length === 0) return { error: P.onlineOff };
    if (!Number.isInteger(deadline) || deadline < 1 || deadline > 60) return { error: P.deadline };
  }
  // Beim zentralen Konto bleibt eine früher eingetragene eigene Bankverbindung unverändert gespeichert
  const needsAccount = !!cents && mode === "TRANSFER";
  let account = {};
  if (input.ownAccount) {
    const parsed = parseAccount(input, needsAccount);
    if ("error" in parsed) return { error: P[parsed.error] };
    account = { ...parsed.account, paymentOwnAccount: parsed.account.paymentIban !== null };
  } else {
    if (needsAccount && !(await defaultPaymentAccount())) return { error: P.noCentral };
    account = { paymentOwnAccount: false };
  }
  // Umstellen erst, wenn niemand mehr mitten in der Bezahlung steckt
  if (mode !== "ONLINE" || !cents) {
    await releaseExpired(tournamentId);
    const waiting = await db.team.count({ where: { tournamentId, reservedUntil: { not: null } } });
    if (waiting > 0) return { error: P.reservations(waiting) };
  }
  await db.tournament.update({
    where: { id: tournamentId },
    data: {
      paymentMode: mode,
      ...(mode === "ONLINE" ? { paymentDeadlineDays: deadline } : {}),
      entryFeeCents: cents || null,
      ...account,
      paymentNote: input.note.trim().slice(0, 1000) || null,
    },
  });
  revalidatePath(`/dashboard/t/${tournamentId}`, "layout");
  return { ok: true };
}
