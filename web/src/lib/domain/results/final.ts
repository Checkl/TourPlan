import { sourceKey, tableGroups } from "@/lib/domain/stages/analyze";
import type { StagePlan, StageRef } from "@/lib/domain/stages/types";
import type { MatchOutcome, Resolution } from "./resolve";

/**
 * Endplatzierung aus der Phasenstruktur ableiten.
 *
 * Jedes Ergebnis, das von keiner späteren Stelle mehr verwendet wird (Gruppenplatz, Sieger/Verlierer eines Spiels,
 * Gesamtrang einer Phase), ist ein „Endpunkt“ für genau ein Team. Endpunkte mit gleichem Platzbereich bilden einen
 * Block; mehrere Teams in einem Block teilen sich den Platz (z. B. alle Viertelfinal-Verlierer ohne Platzierungsspiele).
 * Die tatsächlichen Platznummern werden fortlaufend vergeben, damit Freilose keine Lücken erzeugen.
 */

export type FinalBlock = {
  place: number;
  size: number;
  shared: boolean;
  teams: string[]; // feststehende Teams des Blocks
  open: number; // noch offene Plätze im Block
};

export type FinalRanking = { blocks: FinalBlock[]; complete: boolean };

type Endpoint = { block: string; sort: number[]; team: string | null };

export function finalRanking(stages: StageRef[], plans: Map<string, StagePlan>, resolution: Resolution, outcomes: Map<string, MatchOutcome>): FinalRanking {
  const sorted = [...stages].sort((a, b) => a.order - b.order);
  const used = new Set<string>();
  const stageRankUsed = new Set<string>();
  for (const st of sorted) {
    for (const slot of plans.get(st.id)?.slots ?? []) {
      used.add(sourceKey(slot.source));
      if (slot.source.type === "STAGE_RANK") stageRankUsed.add(slot.source.stageId);
    }
  }

  const ends: Endpoint[] = [];
  // Blöcke mit festem Platzbereich nach Platz sortieren; ohne Bereich danach (spätere Phase = besser, dann Rang)
  const ranged = (from: number, to: number): Pick<Endpoint, "block" | "sort"> => ({ block: `R:${from}-${to}`, sort: [0, from, to] });
  const unranged = (order: number, rank: number, kind: string): Pick<Endpoint, "block" | "sort"> => ({
    block: `U:${order}:${rank}:${kind}`,
    sort: [1, -order, rank],
  });

  for (const st of sorted) {
    const plan = plans.get(st.id);
    if (!plan) continue;
    const groups = tableGroups(st.def);

    if (groups.length > 0) {
      const ranking = resolution.stageRankings.get(st.id);
      if (stageRankUsed.has(st.id) && ranking) {
        const n = plan.slots.length;
        const tied = new Set(ranking.table.unresolvedTies.flat());
        for (let k = 1; k <= n; k++) {
          if (used.has(sourceKey({ type: "STAGE_RANK", stageId: st.id, rank: k }))) continue;
          const id = ranking.complete ? (ranking.table.rows[k - 1]?.teamId ?? null) : null;
          ends.push({ ...unranged(st.order, k, "S"), team: id && !tied.has(id) ? id : null });
        }
        continue;
      }
      groups.forEach((g, gi) => {
        const state = resolution.groups.get(`${st.id}:${gi}`);
        const size = plan.slots.filter((s) => s.groupIndex === gi).length;
        const tied = new Set(state?.table.unresolvedTies.flat() ?? []);
        for (let r = 1; r <= size; r++) {
          if (used.has(sourceKey({ type: "GROUP_RANK", stageId: st.id, group: gi, rank: r }))) continue;
          const id = state?.complete ? (state.table.rows[r - 1]?.teamId ?? null) : null;
          const pos = g.firstPlace ? ranged(g.firstPlace + r - 1, g.firstPlace + r - 1) : unranged(st.order, r, "G");
          ends.push({ ...pos, team: id && !tied.has(id) ? id : null });
        }
      });
      continue;
    }

    for (const m of plan.matches) {
      const id = `${st.id}:${m.key}`;
      const o = outcomes.get(id);
      const teams = resolution.matchTeams.get(id);
      const decided = o?.winner && teams ? (o.winner === "A" ? teams : ([teams[1], teams[0]] as const)) : null;
      if (!used.has(sourceKey({ type: "MATCH_WINNER", stageId: st.id, matchKey: m.key }))) {
        const pos = m.winnerPlaces ? ranged(...m.winnerPlaces) : unranged(st.order, 0, "W");
        ends.push({ ...pos, team: decided?.[0] ?? null });
      }
      if (!used.has(sourceKey({ type: "MATCH_LOSER", stageId: st.id, matchKey: m.key }))) {
        const pos = m.loserPlaces ? ranged(...m.loserPlaces) : unranged(st.order, 1, "L");
        ends.push({ ...pos, team: decided?.[1] ?? null });
      }
    }
  }

  // zu Blöcken zusammenfassen und Plätze fortlaufend vergeben
  const byBlock = new Map<string, Endpoint[]>();
  for (const e of ends) byBlock.set(e.block, [...(byBlock.get(e.block) ?? []), e]);
  const ordered = [...byBlock.values()].sort((a, b) => compare(a[0].sort, b[0].sort));
  const blocks: FinalBlock[] = [];
  let place = 1;
  for (const list of ordered) {
    const teams = list.map((e) => e.team).filter((x): x is string => x !== null);
    blocks.push({ place, size: list.length, shared: list.length > 1, teams, open: list.length - teams.length });
    place += list.length;
  }
  return { blocks, complete: blocks.every((b) => b.open === 0) };
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
