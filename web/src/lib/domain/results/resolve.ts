import type { Scoring } from "@/lib/domain/settings";
import type { Source, StagePlan, StageRef } from "@/lib/domain/stages/types";
import { tableGroups } from "@/lib/domain/stages/analyze";
import { storedRound, type SwissPairings } from "./swiss";
import { groupTable, stageTable, type PlayedMatch, type Table } from "./standings";

/** Gewertetes Ergebnis eines Spiels (Seite A/B wie im Spiel) */
export type MatchOutcome = { winner: "A" | "B" | null; setsA: number; setsB: number; ballsA: number; ballsB: number };

export type GroupState = {
  table: Table;
  complete: boolean;
  teams: string[];
  /** Schweizer System mit ungerader Teamzahl: wer in welcher Runde spielfrei ist; counted = Runde beendet, zählt als Sieg */
  byes: { round: number; teamId: string; counted: boolean }[];
};

export type Resolution = {
  /** `${stageId}:${slotKey}` → Team (null = steht noch nicht fest) */
  slotTeam: Map<string, string | null>;
  /** `${stageId}:${matchKey}` → Teams der Seiten A und B */
  matchTeams: Map<string, [string | null, string | null]>;
  /** `${stageId}:${groupIndex}` → Tabelle */
  groups: Map<string, GroupState>;
  /** Gesamtranking von Gruppenphasen mit mehreren Gruppen */
  stageRankings: Map<string, { table: Table; complete: boolean }>;
};

export type TieOrders = { groups: Map<string, string[]>; stages: Map<string, string[]> };

/**
 * Löst alle Startplätze des Turniers aus Auslosung und Ergebnissen auf.
 * Gruppenplätze stehen erst fest, wenn alle Spiele der Gruppe gewertet sind.
 * outcomes: `${stageId}:${matchKey}` → Ergebnis (nur Spiele mit Ergebnis).
 */
export function resolveTournament(
  stages: StageRef[],
  plans: Map<string, StagePlan>,
  draw: string[],
  outcomes: Map<string, MatchOutcome>,
  scoring: Scoring,
  ties: TieOrders = { groups: new Map(), stages: new Map() },
  swiss: Map<string, SwissPairings> = new Map(),
): Resolution {
  const res: Resolution = { slotTeam: new Map(), matchTeams: new Map(), groups: new Map(), stageRankings: new Map() };

  function resolveSource(src: Source): string | null {
    switch (src.type) {
      case "SEED":
        return draw[src.rank - 1] ?? null;
      case "GROUP_RANK": {
        const g = res.groups.get(`${src.stageId}:${src.group}`);
        return g?.complete ? (g.table.rows[src.rank - 1]?.teamId ?? null) : null;
      }
      case "STAGE_RANK": {
        const s = res.stageRankings.get(src.stageId);
        return s?.complete ? (s.table.rows[src.rank - 1]?.teamId ?? null) : null;
      }
      case "MATCH_WINNER":
      case "MATCH_LOSER": {
        const id = `${src.stageId}:${src.matchKey}`;
        const o = outcomes.get(id);
        const teams = res.matchTeams.get(id);
        if (!o || !teams || !o.winner) return null;
        const winnerIsA = o.winner === "A";
        return src.type === "MATCH_WINNER" ? (winnerIsA ? teams[0] : teams[1]) : winnerIsA ? teams[1] : teams[0];
      }
    }
  }

  /** Je feststehender Runde das Team ohne Spiel */
  function freeTeams(stageId: string, matches: StagePlan["matches"], teams: string[]): GroupState["byes"] {
    return [...new Set(matches.map((m) => m.round))].flatMap((round) => {
      const own = matches.filter((m) => m.round === round).map((m) => `${stageId}:${m.key}`);
      const playing = own.flatMap((id) => res.matchTeams.get(id)!);
      if (playing.includes(null)) return [];
      const teamId = teams.find((x) => !playing.includes(x))!;
      return [{ round, teamId, counted: own.every((id) => outcomes.has(id)) }];
    });
  }

  for (const st of [...stages].sort((a, b) => a.order - b.order)) {
    const plan = plans.get(st.id);
    if (!plan) continue;
    const entrants = () => plan.slots.filter((s) => s.groupIndex === 0).map((s) => slotTeam(s.key));
    // K.-o.: Startplätze späterer Runden hängen von früheren Spielen derselben Phase ab → nach Runden auflösen
    const matches = [...plan.matches].sort((a, b) => a.round - b.round);
    const slotTeam = (key: string): string | null => {
      const id = `${st.id}:${key}`;
      if (!res.slotTeam.has(id)) {
        const src = plan.slots.find((s) => s.key === key)!.source;
        const team = src.type === "SWISS_PAIRING" ? storedRound(swiss.get(st.id), src.round, entrants())?.[src.match][src.side] : resolveSource(src);
        res.slotTeam.set(id, team ?? null);
      }
      return res.slotTeam.get(id)!;
    };
    for (const m of matches) res.matchTeams.set(`${st.id}:${m.key}`, [slotTeam(m.slotA), slotTeam(m.slotB)]);
    plan.slots.forEach((s) => slotTeam(s.key));

    const defGroups = tableGroups(st.def);
    if (defGroups.length === 0) continue;
    const tables: Table[] = [];
    let allComplete = true;
    defGroups.forEach((_, gi) => {
      const teams = plan.slots.filter((s) => s.groupIndex === gi).map((s) => res.slotTeam.get(`${st.id}:${s.key}`) ?? null);
      const gMatches = plan.matches.filter((m) => m.groupIndex === gi);
      const played: PlayedMatch[] = [];
      for (const m of gMatches) {
        const [a, b] = res.matchTeams.get(`${st.id}:${m.key}`)!;
        const o = outcomes.get(`${st.id}:${m.key}`);
        if (a && b && o) played.push({ teamA: a, teamB: b, ...o });
      }
      const known = teams.filter((x): x is string => x !== null);
      const complete = known.length === teams.length && played.length === gMatches.length;
      const byes = st.def.type === "SWISS" && known.length === teams.length && known.length % 2 === 1 ? freeTeams(st.id, gMatches, known) : [];
      const table = groupTable(
        known,
        played,
        scoring,
        draw,
        ties.groups.get(`${st.id}:${gi}`) ?? [],
        byes.filter((b) => b.counted).map((b) => b.teamId),
      );
      res.groups.set(`${st.id}:${gi}`, { table, complete, teams: known, byes });
      tables.push(table);
      if (!complete) allComplete = false;
    });
    if (defGroups.length > 1) {
      res.stageRankings.set(st.id, { table: stageTable(tables, draw, ties.stages.get(st.id) ?? []), complete: allComplete });
    }
  }
  return res;
}

/**
 * Welche Spiele mit Ergebnis bekommen durch eine Änderung andere Teams?
 * Diese Ergebnisse passen nicht mehr und müssen zurückgesetzt werden – auch in Folge.
 */
export function affectedByChange(
  resolve: (outcomes: Map<string, MatchOutcome>) => Resolution,
  before: Map<string, MatchOutcome>,
  after: Map<string, MatchOutcome>,
  changedMatch: string,
): string[] {
  const base = resolve(before);
  const reset = new Set<string>();
  let current = new Map(after);
  for (let i = 0; i < 50; i++) {
    const next = resolve(current);
    const newly = [...current.keys()].filter((id) => {
      if (id === changedMatch || reset.has(id)) return false;
      const a = base.matchTeams.get(id);
      const b = next.matchTeams.get(id);
      return !a || !b || a[0] !== b[0] || a[1] !== b[1];
    });
    if (newly.length === 0) break;
    newly.forEach((id) => reset.add(id));
    current = new Map([...current].filter(([id]) => !reset.has(id)));
  }
  return [...reset];
}
