import { requireTournamentAccess } from "@/lib/auth/access";
import { hasResult, loadScheduleContext, matchTitle, sideLabels } from "@/lib/schedule";
import { checkSchedule } from "@/lib/domain/schedule/check";
import { fromMinutes, parseScheduleConfig, slotStarts, toMinutes } from "@/lib/domain/schedule/times";
import { db } from "@/lib/db";
import { matchFormatSchema } from "@/lib/domain/settings";
import { ScheduleClient, type ScheduleView } from "./ScheduleClient";

export default async function SchedulePage({ params }: PageProps<"/dashboard/t/[id]/schedule">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const ctx = await loadScheduleContext(id);
  const stored = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: { scheduleConfig: true, schedulePublished: true, slug: true, matchFormat: true },
  });

  const names = new Map(ctx.tr.teams.map((x) => [x.id, x.name]));
  const teamName = (tid: string) => names.get(tid) ?? "?";
  const byModel = new Map(ctx.model.map((m) => [m.id, m]));
  const issues = checkSchedule(ctx.model, ctx.placements, ctx.tr.minRestSlots, teamName);

  const slotCount = ctx.placements.length ? Math.max(...ctx.placements.map((p) => p.slot)) + 1 : 0;
  const times = { slotMinutes: ctx.tr.matchSlotMinutes, breakMinutes: ctx.tr.breakMinutes, config: ctx.config };
  // ein zusätzliches leeres Zeitfenster, um Spiele ans Ende verschieben zu können
  const { starts } = slotStarts(slotCount + 1, times);
  const { overflow } = slotStarts(slotCount, times);

  const rows: ScheduleView["rows"] = Array.from({ length: slotCount + (slotCount ? 1 : 0) }, (_, slot) => ({
    slot,
    start: starts[slot] ?? null,
    cells: ctx.tr.courts.map((_, court) => {
      const p = ctx.placements.find((x) => x.slot === slot && x.court === court);
      if (!p) return null;
      const m = byModel.get(p.matchId);
      const dbm = ctx.dbByModelId.get(p.matchId);
      if (!m || !dbm) return null;
      const [a, b] = sideLabels(m, ctx, teamName);
      return {
        dbId: dbm.id,
        number: dbm.number,
        title: matchTitle(m, ctx),
        a,
        b,
        refereeId: p.referee,
        refereeName: p.referee ? teamName(p.referee) : null,
        refereeOpen: !p.referee && m.known.length < 2 && ctx.tr.assignReferees,
        issues: issues.filter((i) => i.matchId === m.id).map(({ severity, message }) => ({ severity, message })),
        locked: hasResult(dbm),
      };
    }),
  }));

  const lastStart = slotCount ? starts[slotCount - 1] : null;
  const view: ScheduleView = {
    rows,
    courts: ctx.tr.courts,
    teams: ctx.tr.teams,
    hasStages: ctx.stages.length > 0,
    hasDays: ctx.config.days.length > 0,
    placedCount: ctx.placements.length,
    slotCount,
    end: lastStart ? fromMinutes(toMinutes(lastStart) + ctx.tr.matchSlotMinutes) : null,
    overflow,
    unscheduled: ctx.model.length - ctx.placements.filter((p) => byModel.has(p.matchId)).length,
    issueCount: { error: issues.filter((i) => i.severity === "error").length, warning: issues.filter((i) => i.severity === "warning").length },
    locked: ctx.dbMatches.some(hasResult),
    published: stored.schedulePublished,
    slug: stored.slug,
    timed: matchFormatSchema.parse(stored.matchFormat).type === "TIMED",
    settings: {
      courts: ctx.tr.courts.map((c) => ({ id: c.id, name: c.name })),
      slotMinutes: ctx.tr.matchSlotMinutes,
      breakMinutes: ctx.tr.breakMinutes,
      minRestSlots: ctx.tr.minRestSlots,
      assignReferees: ctx.tr.assignReferees,
      // gespeicherte Spieltage; ohne eigene Angabe der Turnierbeginn als Vorschlag
      config: parseScheduleConfig(stored.scheduleConfig).days.length ? parseScheduleConfig(stored.scheduleConfig) : ctx.config,
    },
  };
  return <ScheduleClient tournamentId={id} view={view} />;
}
