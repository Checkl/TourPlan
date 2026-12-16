"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { publishLive } from "@/lib/live";
import { requireTournamentAccess } from "@/lib/auth/access";
import { loadScheduleContext, savePlacements } from "@/lib/schedule";
import { localDateTime, matchFormatSchema, scoringSchema } from "@/lib/domain/settings";
import { localInputToDate } from "@/lib/timezone";
import { t } from "@/i18n/de";

const E = t.settings.errors;

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  discipline: z.enum(["INDOOR", "BEACH"]),
  startsAt: localDateTime.nullable(),
  location: z.string().trim().max(200).nullable(),
  status: z.enum(["DRAFT", "REGISTRATION", "RUNNING", "FINISHED"]),
  listedPublicly: z.boolean(),
  organizerEmail: z.union([z.literal(""), z.email().max(200)]).nullable(),
  matchFormat: matchFormatSchema,
  scoring: scoringSchema,
  // nur bei Zeitspielen: Pause zwischen den Spielen
  breakMinutes: z.number().int().min(0).max(120),
});
export type TournamentSettingsInput = z.infer<typeof settingsSchema>;

export async function saveTournamentSettingsAction(tournamentId: string, input: TournamentSettingsInput): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === "name" ? t.wizard.errors.name : field === "organizerEmail" ? E.email : E.invalid };
  }
  const d = parsed.data;

  const current = await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: { matchFormat: true, matchSlotMinutes: true, breakMinutes: true },
  });
  const oldFormat = matchFormatSchema.parse(current.matchFormat);
  const formatChanged = JSON.stringify(oldFormat) !== JSON.stringify(d.matchFormat);
  if (formatChanged) {
    // Gespeicherte Ergebnisse passen sonst nicht mehr zu den Satzregeln
    const withResults = await db.match.count({
      where: { stage: { tournamentId }, OR: [{ status: { not: "SCHEDULED" } }, { sets: { some: {} } }] },
    });
    if (withResults > 0) return { error: E.formatLocked };
  }

  // Zeitspiel: Zeitfenster = Spielzeit, danach die Pause. Bei Sätzen bleiben die Zeiten unter „Spielplan“ unverändert.
  const timing =
    d.matchFormat.type === "TIMED"
      ? { matchSlotMinutes: d.matchFormat.minutes, breakMinutes: d.breakMinutes }
      : { matchSlotMinutes: current.matchSlotMinutes, breakMinutes: current.breakMinutes };
  const timingChanged = timing.matchSlotMinutes !== current.matchSlotMinutes || timing.breakMinutes !== current.breakMinutes;

  await db.$transaction(
    async (tx) => {
      await tx.tournament.update({
        where: { id: tournamentId },
        data: {
          name: d.name,
          discipline: d.discipline,
          startsAt: d.startsAt ? localInputToDate(d.startsAt) : null,
          location: d.location || null,
          status: d.status,
          listedPublicly: d.listedPublicly,
          organizerEmail: d.organizerEmail || null,
          matchFormat: d.matchFormat,
          scoring: d.scoring,
          ...timing,
        },
      });
      if (timingChanged) {
        // Uhrzeiten eines bestehenden Spielplans an den neuen Rhythmus anpassen
        const ctx = await loadScheduleContext(tournamentId, tx);
        await savePlacements(tx, ctx, ctx.placements);
      }
    },
    { timeout: 60_000 },
  );

  revalidatePath(`/dashboard/t/${tournamentId}`, "layout");
  revalidatePath("/");
  publishLive(tournamentId, { type: "refresh" });
  return {};
}
