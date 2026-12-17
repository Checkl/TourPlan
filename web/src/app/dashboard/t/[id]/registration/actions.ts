"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { registrationFieldsSchema } from "@/lib/domain/registration";
import { localDateTime } from "@/lib/domain/settings";
import { localInputToDate } from "@/lib/timezone";
import { t } from "@/i18n/de";
import { compactMailTexts, mailTextsSchema, type MailTexts } from "@/lib/teamMailTexts";

const settingsSchema = z
  .object({
    registrationEnabled: z.boolean(),
    registrationOpensAt: localDateTime.nullable(),
    registrationClosesAt: localDateTime.nullable(),
    maxTeams: z.number().int().min(2).max(500).nullable(),
    waitlistEnabled: z.boolean(),
    registrationNeedsApproval: z.boolean(),
    showTeamList: z.boolean(),
    registrationFields: registrationFieldsSchema,
    registrationNotes: z.string().max(4000).nullable(),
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
