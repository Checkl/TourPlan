import { snakeGroups } from "./templates";
export { seedList } from "./templates";
import type { RoundRobinDef, Source } from "./types";

// Schnellbefüllung im Phasen-Editor

/** Setzliste im Zickzack auf Gruppen verteilen */
export function fillGroupsFromSeeds(teams: number, groupNames: string[]): RoundRobinDef["groups"] {
  return snakeGroups(teams, groupNames.length).map((entrants, i) => ({ name: groupNames[i], entrants }));
}

/** Schichtung: neue Gruppe k enthält alle k-ten der Gruppen einer früheren Phase */
export function fillLayered(prev: RoundRobinDef, stageId: string, nameFor: (layer: number) => string): RoundRobinDef["groups"] {
  const max = Math.max(...prev.groups.map((g) => g.entrants.length));
  const out: RoundRobinDef["groups"] = [];
  for (let r = 1; r <= max; r++) {
    const entrants: Source[] = [];
    prev.groups.forEach((g, gi) => g.entrants.length >= r && entrants.push({ type: "GROUP_RANK", stageId, group: gi, rank: r }));
    if (entrants.length >= 2) out.push({ name: nameFor(r), entrants });
  }
  return out;
}

/** Gesamtrang einer früheren Phase im Zickzack auf neue Gruppen verteilen */
export function fillSnakeByStageRank(stageId: string, teams: number, groupNames: string[]): RoundRobinDef["groups"] {
  return snakeGroups(teams, groupNames.length).map((entrants, i) => ({
    name: groupNames[i],
    entrants: entrants.map((s) => ({ type: "STAGE_RANK", stageId, rank: s.type === "SEED" ? s.rank : 1 }) as Source),
  }));
}

/** Die ersten n einer früheren Tabelle in Tabellenreihenfolge */
export const fillByRank = (stageId: string, n: number): Source[] =>
  Array.from({ length: n }, (_, i) => ({ type: "GROUP_RANK", stageId, group: 0, rank: i + 1 }));

/** Über Kreuz: Platz r gegen Platz r+1 der Nachbargruppe (A–B, C–D …), Reihenfolge für einen K.-o.-Baum */
export function crossEntrants(stageId: string, groups: number, r: number): Source[] {
  const gr = (group: number, rank: number): Source => ({ type: "GROUP_RANK", stageId, group, rank });
  const first: Source[] = [];
  const second: Source[] = [];
  for (let p = 0; p + 1 < groups; p += 2) {
    first.push(gr(p, r), gr(p + 1, r + 1));
    second.push(gr(p + 1, r), gr(p, r + 1));
  }
  return [...first, ...second];
}

export function crossPairs(stageId: string, groups: number, r: number): { a: Source; b: Source }[] {
  const list = crossEntrants(stageId, groups, r);
  const out: { a: Source; b: Source }[] = [];
  for (let i = 0; i < list.length; i += 2) out.push({ a: list[i], b: list[i + 1] });
  return out;
}
