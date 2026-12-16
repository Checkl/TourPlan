import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { loadStages } from "@/lib/stages";
import { loadResultsContext } from "@/lib/results";
import { reconcileDraw } from "@/lib/domain/draw";
import { buildStage } from "@/lib/domain/stages/build";
import { buildScheduleModel, matchId, type SchedMatch } from "@/lib/domain/schedule/model";
import type { Placement } from "@/lib/domain/schedule/plan";
import { parseScheduleConfig, slotStarts, type ScheduleConfig } from "@/lib/domain/schedule/times";
import { dateToLocalInput, localInputToDate } from "@/lib/timezone";
import type { StagePlan } from "@/lib/domain/stages/types";
import { describeSource } from "@/lib/domain/stages/analyze";
import { matchTitle as stageMatchTitle } from "@/lib/domain/stages/names";

type Tx = Prisma.TransactionClient;

export type ScheduleContext = Awaited<ReturnType<typeof loadScheduleContext>>;

/** Alles, was für Planung, Prüfung und Anzeige des Spielplans gebraucht wird */
export async function loadScheduleContext(tournamentId: string, tx: Tx = db) {
  const [tr, stages, dbMatches] = await Promise.all([
    tx.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      select: {
        startsAt: true,
        matchSlotMinutes: true,
        breakMinutes: true,
        minRestSlots: true,
        assignReferees: true,
        scheduleConfig: true,
        drawOrder: true,
        courts: { orderBy: { order: "asc" }, select: { id: true, name: true } },
        teams: { where: { status: "CONFIRMED" }, select: { id: true, name: true }, orderBy: { name: "asc" } },
      },
    }),
    loadStages(tournamentId, tx),
    tx.match.findMany({
      where: { stage: { tournamentId } },
      select: {
        id: true,
        stageId: true,
        key: true,
        timeSlot: true,
        courtId: true,
        refereeTeamId: true,
        number: true,
        status: true,
        _count: { select: { sets: true } },
      },
    }),
  ]);

  const draw = reconcileDraw(Array.isArray(tr.drawOrder) ? (tr.drawOrder as string[]) : [], tr.teams.map((x) => x.id)).order;
  const plans = new Map<string, StagePlan>(stages.map((s) => [s.id, buildStage(s.id, s.def)]));
  const resolved = (await loadResultsContext(tournamentId, tx)).resolution.slotTeam;
  const model = buildScheduleModel(stages, draw, { minRestSlots: tr.minRestSlots, plans, resolvedSlots: resolved });

  const config = withDefaultDay(parseScheduleConfig(tr.scheduleConfig), tr.startsAt);
  const courtIndex = new Map(tr.courts.map((c, i) => [c.id, i]));
  const dbByModelId = new Map(dbMatches.map((m) => [matchId(m.stageId, m.key), m]));
  const placements: Placement[] = [];
  for (const m of dbMatches) {
    if (m.timeSlot === null || m.courtId === null || !courtIndex.has(m.courtId)) continue;
    placements.push({ matchId: matchId(m.stageId, m.key), slot: m.timeSlot, court: courtIndex.get(m.courtId)!, referee: m.refereeTeamId });
  }

  return { tr, stages, plans, model, draw, resolved, config, dbMatches, dbByModelId, placements };
}

/** Ohne eigene Spieltage gilt der Turnierbeginn als einziger Spieltag */
export function withDefaultDay(config: ScheduleConfig, startsAt: Date | null): ScheduleConfig {
  if (config.days.length || !startsAt) return config;
  return { ...config, days: [{ start: dateToLocalInput(startsAt), end: null }] };
}

export const hasResult = (m: { status: string; _count: { sets: number } }) => m.status !== "SCHEDULED" || m._count.sets > 0;

/**
 * Plan in die Datenbank schreiben: Zeitfenster, Feld, Schiri, Spielnummer und Uhrzeit.
 * Spiele ohne Platzierung werden aus dem Plan genommen.
 */
export async function savePlacements(tx: Tx, ctx: ScheduleContext, placements: Placement[]) {
  const { starts } = slotStarts(placements.length ? Math.max(...placements.map((p) => p.slot)) + 1 : 0, {
    slotMinutes: ctx.tr.matchSlotMinutes,
    breakMinutes: ctx.tr.breakMinutes,
    config: ctx.config,
  });
  const sorted = [...placements].sort((a, b) => a.slot - b.slot || a.court - b.court);
  const placed = new Set(sorted.map((p) => p.matchId));
  let number = 0;
  for (const p of sorted) {
    const m = ctx.dbByModelId.get(p.matchId);
    if (!m) continue;
    await tx.match.update({
      where: { id: m.id },
      data: {
        timeSlot: p.slot,
        courtId: ctx.tr.courts[p.court]?.id ?? null,
        refereeTeamId: p.referee,
        number: ++number,
        scheduledAt: starts[p.slot] ? localInputToDate(starts[p.slot]) : null,
      },
    });
  }
  const unplaced = ctx.dbMatches.filter((m) => !placed.has(matchId(m.stageId, m.key)) && (m.timeSlot !== null || m.number !== null));
  if (unplaced.length) {
    await tx.match.updateMany({
      where: { id: { in: unplaced.map((m) => m.id) } },
      data: { timeSlot: null, courtId: null, refereeTeamId: null, number: null, scheduledAt: null },
    });
  }
}

/** Anzeigenamen der Teams eines Spiels (Teamname, sobald bekannt, sonst Herkunft) */
export function sideLabels(m: SchedMatch, ctx: ScheduleContext, teamName: (id: string) => string): [string, string] {
  const plan = ctx.plans.get(m.stageId)!;
  const pm = plan.matches.find((x) => x.key === m.key)!;
  return [pm.slotA, pm.slotB].map((k) => {
    const fixed = ctx.resolved.get(`${m.stageId}:${k}`);
    if (fixed) return teamName(fixed);
    const src = plan.slots.find((s) => s.key === k)!.source;
    return describeSource(src, ctx.stages, ctx.plans, m.stageId);
  }) as [string, string];
}

/** Kurzbezeichnung eines Spiels: Gruppe bzw. "Halbfinale 1", "Spiel um Platz 9" … */
export function matchTitle(m: SchedMatch, ctx: ScheduleContext): string {
  return stageMatchTitle(m.stageId, m.key, ctx.stages, ctx.plans);
}
