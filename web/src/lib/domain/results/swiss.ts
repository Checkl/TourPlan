import { z } from "zod";
import type { Scoring } from "@/lib/domain/settings";
import type { StagePlan, StageRef, SwissDef } from "@/lib/domain/stages/types";
import { pairRound } from "@/lib/domain/swiss/pairing";
import type { MatchOutcome, Resolution, TieOrders } from "./resolve";
import { groupTable, type PlayedMatch } from "./standings";

/**
 * Gespeicherte Paarungen einer Phase im Schweizer System: Runde → Paare (Team-IDs), Reihenfolge wie die Spiele der Runde.
 * Runde 1 ergibt sich aus der Setzliste und steht nicht darin. Einmal festgelegt bleiben Paarungen stehen, auch wenn ein
 * früheres Ergebnis korrigiert wird – die Teams stehen dann vielleicht schon auf dem Feld.
 */
const pairingsSchema = z.record(z.string(), z.array(z.tuple([z.string(), z.string()])));
export type SwissPairings = z.infer<typeof pairingsSchema>;
export const parseSwissPairings = (v: unknown): SwissPairings => pairingsSchema.safeParse(v).data ?? {};

export type SwissStage = StageRef & { def: SwissDef };
export const isSwiss = (s: StageRef): s is SwissStage => s.def.type === "SWISS";

/** Gespeicherte Paarung einer Runde, sofern sie zu den Teams der Phase passt */
export function storedRound(stored: SwissPairings | undefined, round: number, teams: (string | null)[]): [string, string][] | null {
  const pairs = stored?.[String(round)];
  if (!pairs || pairs.length !== Math.floor(teams.length / 2)) return null;
  const ids = pairs.flat();
  return new Set(ids).size === ids.length && ids.every((id) => teams.includes(id)) ? pairs : null;
}

type Context = {
  plans: Map<string, StagePlan>;
  draw: string[];
  scoring: Scoring;
  ties: TieOrders;
  outcomes: Map<string, MatchOutcome>;
  resolution: Resolution;
};

const roundMatches = (ctx: Context, stageId: string, round: number) => ctx.plans.get(stageId)!.matches.filter((m) => m.round === round);
const roundDone = (ctx: Context, stageId: string, round: number) =>
  roundMatches(ctx, stageId, round).every((m) => ctx.outcomes.has(`${stageId}:${m.key}`) && ctx.resolution.matchTeams.get(`${stageId}:${m.key}`)?.every(Boolean));

/** Paarungen einer Runde aus dem Stand nach der vorigen Runde berechnen (null = Teams oder Ergebnisse fehlen) */
export function computeRound(ctx: Context, st: SwissStage, round: number): [string, string][] | null {
  const state = ctx.resolution.groups.get(`${st.id}:0`);
  if (!state || state.teams.length !== st.def.entrants.length) return null;
  const matches: PlayedMatch[] = [];
  for (let r = 1; r < round; r++) {
    if (!roundDone(ctx, st.id, r)) return null;
    for (const m of roundMatches(ctx, st.id, r)) {
      const [a, b] = ctx.resolution.matchTeams.get(`${st.id}:${m.key}`)!;
      matches.push({ teamA: a!, teamB: b!, ...ctx.outcomes.get(`${st.id}:${m.key}`)! });
    }
  }
  const byes = state.byes.filter((b) => b.round < round).map((b) => b.teamId);
  const table = groupTable(state.teams, matches, ctx.scoring, ctx.draw, ctx.ties.groups.get(`${st.id}:0`) ?? [], byes);
  return pairRound({
    order: table.rows.map((r) => r.teamId),
    played: matches.map((m) => [m.teamA, m.teamB]),
    byes,
    roundsAfter: st.def.rounds - round,
  });
}

/**
 * Paarungen nach einer Änderung fortschreiben: Ist eine Runde fertig, wird die nächste gepaart; ist sie es nicht mehr,
 * fällt die nächste wieder weg. Runden mit begonnenen Spielen bleiben immer stehen.
 */
export function nextPairings(ctx: Context, st: SwissStage, stored: SwissPairings, started: (matchKey: string) => boolean): SwissPairings {
  const next: SwissPairings = {};
  let done = roundDone(ctx, st.id, 1);
  for (let r = 2; r <= st.def.rounds; r++) {
    const current = stored[String(r)];
    if (current && roundMatches(ctx, st.id, r).some((m) => started(m.key))) next[r] = current;
    else if (done) {
      const pairs = storedRound(stored, r, ctx.resolution.groups.get(`${st.id}:0`)?.teams ?? []) ?? computeRound(ctx, st, r);
      if (pairs) next[r] = pairs;
    }
    done &&= Boolean(next[r]) && roundDone(ctx, st.id, r);
  }
  return next;
}

/**
 * Runde, deren Paarungen nicht (mehr) zum Stand passen und die noch nicht begonnen hat – z. B. nach der Korrektur
 * eines früheren Ergebnisses. Die Leitung kann sie neu paaren.
 */
export function outdatedRound(ctx: Context, st: SwissStage, stored: SwissPairings, started: (matchKey: string) => boolean): number | null {
  for (let r = 2; r <= st.def.rounds; r++) {
    if (!roundDone(ctx, st.id, r - 1)) return null;
    if (roundMatches(ctx, st.id, r).some((m) => started(m.key))) continue;
    const fresh = computeRound(ctx, st, r);
    return fresh && pairSet(fresh) !== pairSet(stored[String(r)] ?? []) ? r : null;
  }
  return null;
}

const pairSet = (pairs: [string, string][]) =>
  pairs
    .map((p) => [...p].sort().join("|"))
    .sort()
    .join();
