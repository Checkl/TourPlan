"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { loadStages, regenerateStage, stageHasResults } from "@/lib/stages";
import { analyzeStages, entrantsOf } from "@/lib/domain/stages/analyze";
import { buildTemplate, resolveTemplateRefs, type TemplateId } from "@/lib/domain/stages/templates";
import { KO_PLACEMENTS, SWISS_MAX_ROUNDS, stageDefSchema, type StageDef } from "@/lib/domain/stages/types";
import { drawOrder, reconcileDraw } from "@/lib/domain/draw";
import { t } from "@/i18n/de";

type Result = { error?: string };
const P = t.phases;
const TX = { timeout: 30_000 };

const refresh = (id: string) => revalidatePath(`/dashboard/t/${id}`, "layout");

async function anyResults(tournamentId: string) {
  const stages = await db.stage.findMany({ where: { tournamentId }, select: { id: true } });
  for (const s of stages) if (await stageHasResults(s.id)) return true;
  return false;
}

async function confirmedTeams(tournamentId: string) {
  return db.team.findMany({ where: { tournamentId, status: "CONFIRMED" }, select: { id: true, seed: true } });
}

const templateSchema = z.object({
  id: z.enum(["ROUND_ROBIN", "GROUPS_KO_CROSS", "GROUPS_LAYERED", "TRIPLES_CROSS", "KNOCKOUT", "SWISS"]),
  groups: z.number().int().min(1).max(32),
  placement: z.enum(KO_PLACEMENTS),
  rounds: z.number().int().min(1).max(SWISS_MAX_ROUNDS).optional(),
});

/** Ersetzt alle Phasen durch eine Vorlage */
export async function applyTemplateAction(
  tournamentId: string,
  input: { id: TemplateId; groups: number; placement: (typeof KO_PLACEMENTS)[number]; rounds?: number },
): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const opts = templateSchema.safeParse(input);
  if (!opts.success) return { error: t.wizard.errors.generic };
  if (await anyResults(tournamentId)) return { error: P.errors.hasResults };
  const teams = (await confirmedTeams(tournamentId)).length;
  if (teams < 2) return { error: P.errors.tooFewTeams };

  const tpl = buildTemplate(opts.data.id, teams, opts.data);
  await db.$transaction(async (tx) => {
    await tx.stage.deleteMany({ where: { tournamentId } });
    const ids: string[] = [];
    for (let i = 0; i < tpl.length; i++) {
      const row = await tx.stage.create({
        data: { tournamentId, order: i, name: tpl[i].name, type: "ROUND_ROBIN", config: {} },
      });
      ids.push(row.id);
    }
    for (let i = 0; i < tpl.length; i++) await regenerateStage(tx, ids[i], resolveTemplateRefs(tpl[i].def, ids));
  }, TX);
  await ensureDraw(tournamentId);
  refresh(tournamentId);
  return {};
}

/** Phase anlegen oder ändern */
export async function saveStageAction(
  tournamentId: string,
  stageId: string | null,
  name: string,
  rawDef: StageDef,
): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const def = stageDefSchema.safeParse(rawDef);
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return { error: P.errors.nameRequired };
  if (!def.success) return { error: P.errors.invalid };

  const stages = await loadStages(tournamentId);
  const existing = stageId ? stages.find((s) => s.id === stageId) : null;
  if (stageId && !existing) return { error: P.errors.invalid };
  if (existing && (await stageHasResults(existing.id))) return { error: P.errors.hasResults };

  const order = existing ? existing.order : stages.length ? Math.max(...stages.map((s) => s.order)) + 1 : 0;
  const id = existing?.id ?? "__new__";
  const next = [...stages.filter((s) => s.id !== id), { id, order, name: cleanName, def: def.data }];
  const teams = (await confirmedTeams(tournamentId)).length;
  // Nur Fehler dieser Phase blockieren das Speichern; fehlende Zuordnungen werden angezeigt
  const issues = analyzeStages(next, teams).issues.filter((i) => i.stageId === id);
  if (issues.length) return { error: issues[0].message };

  await db.$transaction(async (tx) => {
    let sid = existing?.id;
    if (!sid) {
      const row = await tx.stage.create({ data: { tournamentId, order, name: cleanName, type: "ROUND_ROBIN", config: {} } });
      sid = row.id;
    } else {
      await tx.stage.update({ where: { id: sid }, data: { name: cleanName } });
    }
    await regenerateStage(tx, sid, def.data);
  }, TX);
  await ensureDraw(tournamentId);
  refresh(tournamentId);
  return {};
}

export async function deleteStageAction(tournamentId: string, stageId: string): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const stages = await loadStages(tournamentId);
  const dependent = stages.find((s) => entrantsOf(s.def).some((src) => "stageId" in src && src.stageId === stageId));
  if (dependent) return { error: P.errors.referenced(dependent.name) };
  if (await stageHasResults(stageId)) return { error: P.errors.hasResults };
  await db.stage.deleteMany({ where: { id: stageId, tournamentId } });
  refresh(tournamentId);
  return {};
}

export async function deleteAllStagesAction(tournamentId: string): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  if (await anyResults(tournamentId)) return { error: P.errors.hasResults };
  await db.stage.deleteMany({ where: { tournamentId } });
  refresh(tournamentId);
  return {};
}

/** Auslosen, falls noch keine (gültige) Auslosung existiert */
async function ensureDraw(tournamentId: string) {
  const tr = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { drawOrder: true } });
  if (Array.isArray(tr.drawOrder) && tr.drawOrder.length > 0) return;
  const teams = await confirmedTeams(tournamentId);
  await db.tournament.update({ where: { id: tournamentId }, data: { drawOrder: drawOrder(teams) } });
}

export async function drawAction(tournamentId: string): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  if (await anyResults(tournamentId)) return { error: P.errors.hasResults };
  const teams = await confirmedTeams(tournamentId);
  await db.tournament.update({ where: { id: tournamentId }, data: { drawOrder: drawOrder(teams) } });
  refresh(tournamentId);
  return {};
}

/** Zwei Setzplätze der Auslosung tauschen (manuelles Verschieben) */
export async function swapDrawAction(tournamentId: string, a: number, b: number): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  if (await anyResults(tournamentId)) return { error: P.errors.hasResults };
  const [tr, teams] = await Promise.all([
    db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { drawOrder: true } }),
    confirmedTeams(tournamentId),
  ]);
  const { order } = reconcileDraw((tr.drawOrder as string[]) ?? [], teams.map((x) => x.id));
  if (a < 0 || b < 0 || a >= order.length || b >= order.length) return { error: P.errors.invalid };
  [order[a], order[b]] = [order[b], order[a]];
  await db.tournament.update({ where: { id: tournamentId }, data: { drawOrder: order } });
  refresh(tournamentId);
  return {};
}
