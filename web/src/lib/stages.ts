import "server-only";
import { db, type Tx } from "@/lib/db";
import { buildStage } from "@/lib/domain/stages/build";
import { stageDefSchema, type StageDef, type StagePlan, type StageRef } from "@/lib/domain/stages/types";



/** Alle Phasen eines Turniers mit geprüfter Definition */
export async function loadStages(tournamentId: string, tx: Tx = db): Promise<StageRef[]> {
  const rows = await tx.stage.findMany({ where: { tournamentId }, orderBy: { order: "asc" } });
  return rows.flatMap((r) => {
    const def = stageDefSchema.safeParse(r.config);
    return def.success ? [{ id: r.id, order: r.order, name: r.name, def: def.data }] : [];
  });
}

/** Hat eine Phase schon Ergebnisse? Dann darf ihre Struktur nicht mehr neu erzeugt werden. */
export async function stageHasResults(stageId: string, tx: Tx = db): Promise<boolean> {
  const n = await tx.match.count({ where: { stageId, OR: [{ status: { not: "SCHEDULED" } }, { sets: { some: {} } }] } });
  return n > 0;
}

function sourceColumns(s: StagePlan["slots"][number]["source"]) {
  return {
    sourceType: s.type,
    sourceRank: s.type === "SEED" || s.type === "GROUP_RANK" || s.type === "STAGE_RANK" ? s.rank : null,
    sourceStageId: s.type === "SEED" ? null : s.stageId,
    sourceGroupIndex: s.type === "GROUP_RANK" ? s.group : null,
    sourceMatchKey: s.type === "MATCH_WINNER" || s.type === "MATCH_LOSER" ? s.matchKey : null,
  };
}

/** Gruppen, Startplätze und Spiele einer Phase aus der Definition neu erzeugen */
export async function regenerateStage(tx: Tx, stageId: string, def: StageDef) {
  const plan = buildStage(stageId, def);
  await tx.match.deleteMany({ where: { stageId } });
  await tx.slot.deleteMany({ where: { stageId } });
  await tx.group.deleteMany({ where: { stageId } });
  await tx.stage.update({ where: { id: stageId }, data: { config: def, type: def.type, swissPairings: {} } });

  const groupIds = new Map<number, string>();
  for (const g of plan.groups) {
    const row = await tx.group.create({ data: { stageId, name: g.name, order: g.index } });
    groupIds.set(g.index, row.id);
  }
  const slotIds = new Map<string, string>();
  for (const s of plan.slots) {
    const row = await tx.slot.create({
      data: {
        stageId,
        key: s.key,
        position: s.position,
        groupId: s.groupIndex === null ? null : groupIds.get(s.groupIndex)!,
        ...sourceColumns(s.source),
      },
    });
    slotIds.set(s.key, row.id);
  }
  await tx.match.createMany({
    data: plan.matches.map((m) => ({
      stageId,
      key: m.key,
      round: m.round,
      groupId: m.groupIndex === null ? null : groupIds.get(m.groupIndex)!,
      label: m.label,
      placementWinner: m.placementWinner,
      placementLoser: m.placementLoser,
      slotAId: slotIds.get(m.slotA)!,
      slotBId: slotIds.get(m.slotB)!,
    })),
  });
}

export async function createStage(tx: Tx, tournamentId: string, order: number, name: string, def: StageDef) {
  const row = await tx.stage.create({ data: { tournamentId, order, name, type: def.type, config: def } });
  await regenerateStage(tx, row.id, def);
  return row.id;
}
