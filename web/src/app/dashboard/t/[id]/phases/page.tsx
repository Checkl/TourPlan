import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { loadStages, stageHasResults } from "@/lib/stages";
import { analyzeStages } from "@/lib/domain/stages/analyze";
import { availableTemplates } from "@/lib/domain/stages/templates";
import { reconcileDraw } from "@/lib/domain/draw";
import { PhasesClient } from "./PhasesClient";

export default async function PhasesPage({ params }: PageProps<"/dashboard/t/[id]/phases">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const [tr, stages] = await Promise.all([
    db.tournament.findUniqueOrThrow({
      where: { id },
      select: { drawOrder: true, teams: { where: { status: "CONFIRMED" }, select: { id: true, name: true, seed: true } } },
    }),
    loadStages(id),
  ]);
  const teamCount = tr.teams.length;
  const { issues } = analyzeStages(stages, teamCount);
  const draw = reconcileDraw(Array.isArray(tr.drawOrder) ? (tr.drawOrder as string[]) : [], tr.teams.map((x) => x.id));
  const names = new Map(tr.teams.map((x) => [x.id, x.name]));
  const locked = (await Promise.all(stages.map((s) => stageHasResults(s.id)))).some(Boolean);
  const scheduled = (await db.match.count({ where: { stage: { tournamentId: id }, timeSlot: { not: null } } })) > 0;

  return (
    <PhasesClient
      tournamentId={id}
      stages={stages}
      teamCount={teamCount}
      issues={issues}
      templates={availableTemplates(teamCount)}
      draw={draw.order.map((teamId) => ({ teamId, name: names.get(teamId) ?? "?" }))}
      drawStale={draw.stale && stages.length > 0 && (tr.drawOrder as string[]).length > 0}
      locked={locked}
      scheduled={scheduled}
    />
  );
}
