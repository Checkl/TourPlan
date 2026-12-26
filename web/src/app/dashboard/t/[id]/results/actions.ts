"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { publishLive } from "@/lib/live";
import { Prisma } from "@/generated/prisma/client";
import { requireTournamentAccess } from "@/lib/auth/access";
import { applyResult, ensureCodes, ensurePins, loadResultsContext, repairRound, syncResolution, titleOf, type ApplyResult } from "@/lib/results";
import { PIN_MAX, PIN_MIN } from "@/lib/domain/results/pin";
import { hasTable } from "@/lib/domain/stages/analyze";
import { resolveTournament } from "@/lib/domain/results/resolve";
import { t } from "@/i18n/de";

const R = t.results;
const refresh = (id: string) => {
  revalidatePath(`/dashboard/t/${id}`, "layout");
  publishLive(id, { type: "refresh" });
};

const setsSchema = z.array(z.object({ a: z.number().int().min(0).max(999), b: z.number().int().min(0).max(999) })).min(1).max(9);

export async function saveResultAction(
  tournamentId: string,
  matchId: string,
  sets: { a: number; b: number }[] | null,
  force: boolean,
  confirmCascade: boolean,
): Promise<ApplyResult> {
  const { user } = await requireTournamentAccess(tournamentId);
  if (sets !== null && !setsSchema.safeParse(sets).success) return { error: R.validation.invalidNumber };
  const res = await applyResult(tournamentId, matchId, sets, { by: R.byAdmin(user.name), force, confirmCascade, viaCode: false });
  if (res.ok) refresh(tournamentId);
  return res;
}

export async function saveCodeSettingsAction(
  tournamentId: string,
  mode: "ADMIN_ONLY" | "CODES",
  type: "COURT" | "TEAM",
  confirmWithPin: boolean,
  pinLength: number,
): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  if (!["ADMIN_ONLY", "CODES"].includes(mode) || !["COURT", "TEAM"].includes(type)) return { error: R.errors.invalid };
  if (typeof confirmWithPin !== "boolean" || !z.number().int().min(PIN_MIN).max(PIN_MAX).safeParse(pinLength).success) return { error: R.errors.invalid };
  await db.$transaction(async (tx) => {
    await tx.tournament.update({ where: { id: tournamentId }, data: { resultEntryMode: mode, resultCodeType: type, confirmWithPin, pinLength } });
    if (mode === "CODES") {
      await ensureCodes(tx, tournamentId, false);
      await ensurePins(tournamentId, { tx });
    }
  });
  refresh(tournamentId);
  return {};
}

export async function regenerateCodesAction(tournamentId: string): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  await db.$transaction((tx) => ensureCodes(tx, tournamentId, true));
  refresh(tournamentId);
  return {};
}

export async function regeneratePinsAction(tournamentId: string): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  await db.$transaction((tx) => ensurePins(tournamentId, { all: true, tx }));
  refresh(tournamentId);
  return {};
}

/** Schweizer System: noch nicht begonnene Runde nach einer Korrektur neu paaren */
export async function repairRoundAction(tournamentId: string, stageId: string, round: number): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  if (typeof stageId !== "string" || !Number.isInteger(round)) return { error: R.errors.invalid };
  const res = await repairRound(tournamentId, stageId, round);
  if (!res.error) refresh(tournamentId);
  return res;
}

/**
 * Reihenfolge bei komplettem Gleichstand festlegen (order = Teams des Gleichstands in gewünschter Reihenfolge,
 * leer = Festlegung aufheben). Abgelehnt, wenn sich dadurch Teams in Spielen mit Ergebnis ändern würden.
 */
export async function setTieOrderAction(
  tournamentId: string,
  stageId: string,
  groupIndex: number | null,
  teams: string[],
  order: string[],
): Promise<{ error?: string; affected?: string[] }> {
  await requireTournamentAccess(tournamentId);
  const ctx = await loadResultsContext(tournamentId);
  const stage = ctx.stages.find((s) => s.id === stageId);
  if (!stage || !hasTable(stage.def.type)) return { error: R.errors.invalid };
  const valid = new Set(ctx.tr.teams.map((x) => x.id));
  if (![...teams, ...order].every((x) => valid.has(x))) return { error: R.errors.invalid };

  const stageRow = await db.stage.findUniqueOrThrow({
    where: { id: stageId },
    select: { tieOrder: true, groups: { where: { order: groupIndex ?? -1 }, select: { id: true, tieOrder: true } } },
  });
  const group = stageRow.groups[0];
  if (groupIndex !== null && !group) return { error: R.errors.invalid };
  const current = ((groupIndex === null ? stageRow.tieOrder : group.tieOrder) as string[]) ?? [];
  const next = [...current.filter((x) => !teams.includes(x)), ...order];

  // Würden sich Teams in Spielen mit Ergebnis ändern?
  const groupsTies = new Map<string, string[]>();
  const stagesTies = new Map<string, string[]>();
  const rows = await db.stage.findMany({ where: { tournamentId }, select: { id: true, tieOrder: true, groups: { select: { order: true, tieOrder: true } } } });
  for (const s of rows) {
    stagesTies.set(s.id, (s.tieOrder as string[]) ?? []);
    for (const g of s.groups) groupsTies.set(`${s.id}:${g.order}`, (g.tieOrder as string[]) ?? []);
  }
  if (groupIndex === null) stagesTies.set(stageId, next);
  else groupsTies.set(`${stageId}:${groupIndex}`, next);
  const after = resolveTournament(ctx.stages, ctx.plans, ctx.draw, ctx.outcomes, ctx.scoring, { groups: groupsTies, stages: stagesTies }, ctx.swiss);
  const affected = [...ctx.outcomes.keys()].filter((id) => {
    const a = ctx.resolution.matchTeams.get(id);
    const b = after.matchTeams.get(id);
    return a?.[0] !== b?.[0] || a?.[1] !== b?.[1];
  });
  if (affected.length) return { affected: affected.map((id) => titleOf(ctx, ctx.byModelId.get(id)!)) };

  await db.$transaction(async (tx) => {
    if (groupIndex === null) await tx.stage.update({ where: { id: stageId }, data: { tieOrder: next } });
    else await tx.group.update({ where: { id: group.id }, data: { tieOrder: next } });
    await syncResolution(tx, tournamentId);
  });
  refresh(tournamentId);
  return {};
}

/** Endplatzierung manuell festlegen (places: Team → Platz, null = offen) oder zurücksetzen (null) */
export async function setFinalOverrideAction(tournamentId: string, places: Record<string, number | null> | null): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  if (places !== null) {
    const parsed = z.record(z.string(), z.number().int().min(1).max(999).nullable()).safeParse(places);
    const teams = await db.team.findMany({ where: { tournamentId, status: "CONFIRMED" }, select: { id: true } });
    const valid = new Set(teams.map((x) => x.id));
    if (!parsed.success || !Object.keys(parsed.data).every((id) => valid.has(id))) return { error: R.errors.invalid };
  }
  await db.tournament.update({ where: { id: tournamentId }, data: { finalOverride: places ?? Prisma.DbNull } });
  refresh(tournamentId);
  return {};
}
