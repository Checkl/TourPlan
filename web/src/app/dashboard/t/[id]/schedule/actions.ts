"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { publishLive } from "@/lib/live";
import { requireTournamentAccess } from "@/lib/auth/access";
import { hasResult, loadScheduleContext, savePlacements } from "@/lib/schedule";
import { planSchedule, type Placement } from "@/lib/domain/schedule/plan";
import { scheduleConfigSchema, toMinutes } from "@/lib/domain/schedule/times";
import { matchFormatSchema } from "@/lib/domain/settings";
import { t } from "@/i18n/de";

type Result = { error?: string };
const E = t.schedule.errors;
const TX = { timeout: 60_000 };
const refresh = (id: string) => {
  revalidatePath(`/dashboard/t/${id}`, "layout");
  publishLive(id, { type: "refresh" });
};

const settingsSchema = z.object({
  courts: z.array(z.object({ id: z.string().nullable(), name: z.string().trim().min(1).max(40) })).min(1).max(50),
  slotMinutes: z.number().int().min(1).max(240),
  breakMinutes: z.number().int().min(0).max(120),
  minRestSlots: z.number().int().min(0).max(10),
  assignReferees: z.boolean(),
  config: scheduleConfigSchema,
});
export type ScheduleSettingsInput = z.infer<typeof settingsSchema>;

export async function saveScheduleSettingsAction(tournamentId: string, input: ScheduleSettingsInput): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { error: E.invalid };
  const d = parsed.data;
  if (d.config.pauses.some((p) => toMinutes(p.end) <= toMinutes(p.start))) return { error: E.pauseOrder };

  const existing = await db.court.findMany({ where: { tournamentId }, select: { id: true, _count: { select: { matches: true } } } });
  const keep = new Set(d.courts.flatMap((c) => (c.id ? [c.id] : [])));
  const removed = existing.filter((c) => !keep.has(c.id));
  if (removed.some((c) => c._count.matches > 0)) return { error: E.courtInUse };

  // Zeitspiel: das Zeitfenster ist die Spielzeit, also beides gemeinsam ändern
  const tr = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { matchFormat: true } });
  const format = matchFormatSchema.parse(tr.matchFormat);
  if (format.type === "TIMED" && d.slotMinutes > 180) return { error: E.invalid };
  const matchFormat = format.type === "TIMED" ? { ...format, minutes: d.slotMinutes } : undefined;

  await db.$transaction(async (tx) => {
    await tx.tournament.update({
      where: { id: tournamentId },
      data: {
        matchSlotMinutes: d.slotMinutes,
        breakMinutes: d.breakMinutes,
        ...(matchFormat && { matchFormat }),
        minRestSlots: d.minRestSlots,
        assignReferees: d.assignReferees,
        scheduleConfig: d.config,
      },
    });
    if (removed.length) await tx.court.deleteMany({ where: { id: { in: removed.map((c) => c.id) } } });
    for (const [order, c] of d.courts.entries()) {
      if (c.id && existing.some((x) => x.id === c.id)) await tx.court.update({ where: { id: c.id }, data: { name: c.name, order } });
      else await tx.court.create({ data: { tournamentId, name: c.name, order } });
    }
    // Uhrzeiten des bestehenden Plans an neue Zeiten anpassen
    const ctx = await loadScheduleContext(tournamentId, tx);
    await savePlacements(tx, ctx, ctx.placements);
  }, TX);
  refresh(tournamentId);
  return {};
}

export async function generateScheduleAction(tournamentId: string): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const locked = await db.$transaction(async (tx) => {
    const ctx = await loadScheduleContext(tournamentId, tx);
    if (ctx.dbMatches.some(hasResult)) return true;
    const { placements } = planSchedule(ctx.model, {
      courts: ctx.tr.courts.length,
      minRestSlots: ctx.tr.minRestSlots,
      assignReferees: ctx.tr.assignReferees,
    });
    await savePlacements(tx, ctx, placements);
    return false;
  }, TX);
  if (locked) return { error: E.locked };
  refresh(tournamentId);
  return {};
}

export async function clearScheduleAction(tournamentId: string): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const ctx = await loadScheduleContext(tournamentId);
  if (ctx.dbMatches.some(hasResult)) return { error: E.locked };
  await db.match.updateMany({
    where: { stage: { tournamentId } },
    data: { timeSlot: null, courtId: null, refereeTeamId: null, number: null, scheduledAt: null },
  });
  refresh(tournamentId);
  return {};
}

/** Spiel in ein Zeitfenster/Feld verschieben; ein dort liegendes Spiel tauscht den Platz */
export async function moveMatchAction(tournamentId: string, dbMatchId: string, slot: number, court: number): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  if (!Number.isInteger(slot) || slot < 0 || slot > 2000 || !Number.isInteger(court) || court < 0) return { error: E.invalid };
  await db.$transaction(async (tx) => {
    const ctx = await loadScheduleContext(tournamentId, tx);
    if (court >= ctx.tr.courts.length) return;
    const mover = ctx.dbMatches.find((m) => m.id === dbMatchId);
    if (!mover || hasResult(mover)) return;
    const moverId = `${mover.stageId}:${mover.key}`;
    const from = ctx.placements.find((p) => p.matchId === moverId);
    const occupant = ctx.placements.find((p) => p.slot === slot && p.court === court && p.matchId !== moverId);
    if (occupant) {
      const occDb = ctx.dbByModelId.get(occupant.matchId);
      if (occDb && hasResult(occDb)) return;
    }
    const next: Placement[] = ctx.placements.flatMap((p) => {
      if (p.matchId === moverId) return [{ ...p, slot, court }];
      if (occupant && p.matchId === occupant.matchId) return from ? [{ ...p, slot: from.slot, court: from.court }] : [];
      return [p];
    });
    if (!from) next.push({ matchId: moverId, slot, court, referee: null });
    await savePlacements(tx, ctx, next);
  }, TX);
  refresh(tournamentId);
  return {};
}

export async function setRefereeAction(tournamentId: string, dbMatchId: string, teamId: string | null): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const match = await db.match.findFirst({ where: { id: dbMatchId, stage: { tournamentId } }, select: { id: true } });
  if (!match) return { error: E.invalid };
  if (teamId) {
    const team = await db.team.findFirst({ where: { id: teamId, tournamentId, status: "CONFIRMED" }, select: { id: true } });
    if (!team) return { error: E.invalid };
  }
  await db.match.update({ where: { id: dbMatchId }, data: { refereeTeamId: teamId } });
  refresh(tournamentId);
  return {};
}

/** Spielplan und Tabellen öffentlich zeigen oder verbergen */
export async function setPublishedAction(tournamentId: string, published: boolean): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const tr = await db.tournament.update({ where: { id: tournamentId }, data: { schedulePublished: published }, select: { slug: true } });
  refresh(tournamentId);
  revalidatePath(`/t/${tr.slug}`, "layout");
  return {};
}
