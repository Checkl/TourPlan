import { describe, expect, it } from "vitest";
import { defaultScoring, type MatchFormat } from "@/lib/domain/settings";
import { buildStage } from "@/lib/domain/stages/build";
import { buildTemplate, resolveTemplateRefs } from "@/lib/domain/stages/templates";
import type { StagePlan, StageRef } from "@/lib/domain/stages/types";
import { evaluateResult } from "./score";
import { groupTable, stageTable, type PlayedMatch } from "./standings";
import { affectedByChange, resolveTournament, type MatchOutcome } from "./resolve";

const fixed2: MatchFormat = { type: "SETS", mode: "FIXED", sets: 2, pointsPerSet: 21, decidingSetPoints: 15, winByTwo: true, pointCap: null };
const bo3: MatchFormat = { type: "SETS", mode: "BEST_OF", sets: 3, pointsPerSet: 21, decidingSetPoints: 15, winByTwo: true, pointCap: null };
const timed: MatchFormat = { type: "TIMED", minutes: 12 };

describe("Ergebnis prüfen", () => {
  it("2 feste Sätze: 1:1 ist in der Gruppe ein Remis", () => {
    const e = evaluateResult(fixed2, [{ a: 21, b: 15 }, { a: 18, b: 21 }], false);
    expect(e.errors).toEqual([]);
    expect(e.winner).toBeNull();
    expect([e.ballsA, e.ballsB]).toEqual([39, 36]);
  });
  it("2 feste Sätze im K.-o.: 1:1 braucht einen Entscheidungssatz bis 15", () => {
    expect(evaluateResult(fixed2, [{ a: 21, b: 15 }, { a: 18, b: 21 }], true).errors).toHaveLength(1);
    const e = evaluateResult(fixed2, [{ a: 21, b: 15 }, { a: 18, b: 21 }, { a: 15, b: 12 }], true);
    expect(e.errors).toEqual([]);
    expect(e.warnings).toEqual([]);
    expect(e.winner).toBe("A");
  });
  it("Best of 3: entschieden nach 2:0, dritter Satz wäre zu viel", () => {
    expect(evaluateResult(bo3, [{ a: 21, b: 10 }, { a: 21, b: 12 }], false).winner).toBe("A");
    expect(evaluateResult(bo3, [{ a: 21, b: 10 }, { a: 21, b: 12 }, { a: 10, b: 15 }], false).errors).toHaveLength(1);
    expect(evaluateResult(bo3, [{ a: 21, b: 10 }], false).errors).toHaveLength(1);
  });
  it("ungewöhnliche Satzergebnisse sind nur ein Hinweis", () => {
    const e = evaluateResult(fixed2, [{ a: 21, b: 20 }, { a: 25, b: 23 }], false);
    expect(e.errors).toEqual([]);
    expect(e.warnings).toHaveLength(1); // 21:20 fehlt der Abstand, 25:23 ist korrekt verlängert
  });
  it("unentschiedener Satz ist ein Fehler", () => {
    expect(evaluateResult(fixed2, [{ a: 20, b: 20 }, { a: 21, b: 10 }], false).errors).toHaveLength(1);
  });
  it("Zeitspiel: Remis nur in der Gruppe", () => {
    expect(evaluateResult(timed, [{ a: 14, b: 14 }], false).errors).toEqual([]);
    expect(evaluateResult(timed, [{ a: 14, b: 14 }], true).errors).toHaveLength(1);
    expect(evaluateResult(timed, [{ a: 17, b: 14 }], true).winner).toBe("A");
  });
});

const pm = (teamA: string, teamB: string, setsA: number, setsB: number, ballsA: number, ballsB: number): PlayedMatch => ({
  teamA,
  teamB,
  setsA,
  setsB,
  ballsA,
  ballsB,
  winner: setsA > setsB ? "A" : setsB > setsA ? "B" : null,
});

describe("Tabelle", () => {
  it("Punkte, dann Satzdifferenz, dann Bälle", () => {
    const t = groupTable(
      ["A", "B", "C"],
      [pm("A", "B", 2, 0, 42, 30), pm("B", "C", 2, 0, 42, 20), pm("C", "A", 2, 0, 42, 40)],
      defaultScoring,
      ["A", "B", "C"],
    );
    // alle 2 Punkte, alle Satzdifferenz 0 → Balldifferenz: B +10, A -10? A: 42+40=82 : 30+42=72 → +10; B: 72:62 → +10; C: 62:82 → -20
    expect(t.rows.map((r) => r.teamId).slice(2)).toEqual(["C"]);
  });
  it("direkter Vergleich entscheidet zwischen zwei Gleichen", () => {
    const t = groupTable(
      ["A", "B", "C", "D"],
      [pm("A", "B", 1, 1, 40, 40), pm("A", "C", 2, 0, 42, 30), pm("B", "C", 2, 0, 42, 30), pm("A", "D", 0, 2, 30, 42), pm("B", "D", 0, 2, 30, 42), pm("C", "D", 1, 1, 40, 40)],
      { ...defaultScoring, tieBreakers: ["MATCH_POINTS", "HEAD_TO_HEAD", "SET_DIFF"] },
      ["A", "B", "C", "D"],
    );
    expect(t.rows[0].teamId).toBe("D");
    // A und B sind komplett gleich → Setzliste vorläufig, Gleichstand gemeldet
    expect(t.unresolvedTies).toEqual([["A", "B"]]);
  });
  it("Festlegung der Leitung löst den Gleichstand", () => {
    const matches = [pm("A", "B", 1, 1, 40, 40)];
    const t = groupTable(["A", "B"], matches, defaultScoring, ["A", "B"], ["B", "A"]);
    expect(t.rows.map((r) => r.teamId)).toEqual(["B", "A"]);
    expect(t.unresolvedTies).toEqual([]);
    expect(t.manualTies).toEqual([["A", "B"]]);
  });
  it("Gesamtranking ungleicher Gruppen: Quotient pro Spiel", () => {
    const g1 = groupTable(["A", "B", "C"], [pm("A", "B", 2, 0, 42, 20), pm("A", "C", 2, 0, 42, 20), pm("B", "C", 2, 0, 42, 20)], defaultScoring, []);
    const g2 = groupTable(["D", "E"], [pm("D", "E", 2, 0, 42, 40)], defaultScoring, []);
    const s = stageTable([g1, g2], []);
    expect(s.rows.map((r) => r.teamId)).toEqual(["A", "D", "B", "E", "C"]);
  });
});

function setup(n: number, groups: number) {
  const tpl = buildTemplate("GROUPS_KO_CROSS", n, { groups, placement: "ALL" });
  const ids = tpl.map((_, i) => `s${i}`);
  const stages: StageRef[] = tpl.map((s, i) => ({ id: ids[i], order: i, name: s.name, def: resolveTemplateRefs(s.def, ids) }));
  const plans = new Map<string, StagePlan>(stages.map((s) => [s.id, buildStage(s.id, s.def)]));
  const draw = Array.from({ length: n }, (_, i) => `T${i + 1}`);
  return { stages, plans, draw };
}

describe("Auflösung", () => {
  it("Gruppenplätze stehen erst fest, wenn die Gruppe komplett ist; dann ziehen Sieger weiter", () => {
    const { stages, plans, draw } = setup(8, 2);
    const outcomes = new Map<string, MatchOutcome>();
    const resolve = () => resolveTournament(stages, plans, draw, outcomes, defaultScoring);
    // Gruppe A (Index 0): Team mit kleinerer Nummer gewinnt immer
    const win = (id: string, aWins: boolean) =>
      outcomes.set(id, { winner: aWins ? "A" : "B", setsA: aWins ? 2 : 0, setsB: aWins ? 0 : 2, ballsA: aWins ? 42 : 30, ballsB: aWins ? 30 : 42 });
    const decide = (stageId: string, key: string) => {
      const [a, b] = resolve().matchTeams.get(`${stageId}:${key}`)!;
      win(`${stageId}:${key}`, Number(a!.slice(1)) < Number(b!.slice(1)));
    };
    const groupMatches = plans.get("s0")!.matches;
    groupMatches.slice(0, -1).forEach((m) => decide("s0", m.key));
    expect(resolve().groups.get("s0:0")!.complete || resolve().groups.get("s0:1")!.complete).toBe(true);
    // Viertelfinale "1. Gruppe A – 2. Gruppe B": B noch offen
    const first = plans.get("s1")!.matches.find((m) => m.round === 1)!;
    expect(resolve().matchTeams.get(`s1:${first.key}`)!.includes(null)).toBe(true);
    decide("s0", groupMatches[groupMatches.length - 1].key);
    const teams = resolve().matchTeams.get(`s1:${first.key}`)!;
    expect(teams).toEqual(["T1", "T3"]); // Zickzack: Gruppe A = T1,T4,T5,T8; Gruppe B = T2,T3,T6,T7
    // Halbfinale wird nach dem Viertelfinale aufgelöst
    decide("s1", first.key);
    const p1 = plans.get("s1")!;
    const semi = p1.matches.find((m) => {
      const src = p1.slots.find((x) => x.key === m.slotA)!.source;
      return src.type === "MATCH_WINNER" && src.matchKey === first.key;
    })!;
    expect(resolve().matchTeams.get(`s1:${semi.key}`)![0]).toBe("T1");
  });

  it("Korrektur eines Ergebnisses meldet betroffene Folgespiele", () => {
    const draw = ["T1", "T2", "T3", "T4"];
    // einfacher K.-o. mit 4 Teams
    const ko: StageRef[] = [
      { id: "k", order: 0, name: "K.-o.", def: { type: "KNOCKOUT", pairing: "SEEDED", placement: "THIRD", entrants: draw.slice(0, 4).map((_, i) => ({ type: "SEED", rank: i + 1 })) } },
    ];
    const kplans = new Map([["k", buildStage("k", ko[0].def)]]);
    const resolve = (o: Map<string, MatchOutcome>) => resolveTournament(ko, kplans, draw, o, defaultScoring);
    const semis = kplans.get("k")!.matches.filter((m) => m.round === 1);
    const final = kplans.get("k")!.matches.find((m) => m.placementWinner === 1)!;
    const aWins: MatchOutcome = { winner: "A", setsA: 2, setsB: 0, ballsA: 42, ballsB: 30 };
    const bWins: MatchOutcome = { winner: "B", setsA: 0, setsB: 2, ballsA: 30, ballsB: 42 };
    const before = new Map<string, MatchOutcome>([
      [`k:${semis[0].key}`, aWins],
      [`k:${semis[1].key}`, aWins],
      [`k:${final.key}`, aWins],
    ]);
    const after = new Map(before).set(`k:${semis[0].key}`, bWins);
    const affected = affectedByChange(resolve, before, after, `k:${semis[0].key}`);
    expect(affected).toEqual([`k:${final.key}`]);
    // gleiches Ergebnis noch einmal → nichts betroffen
    expect(affectedByChange(resolve, before, new Map(before), `k:${semis[0].key}`)).toEqual([]);
  });
});
