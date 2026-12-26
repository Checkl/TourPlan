import { describe, expect, it } from "vitest";
import { defaultScoring } from "@/lib/domain/settings";
import { analyzeStages } from "@/lib/domain/stages/analyze";
import { matchTitle } from "@/lib/domain/stages/names";
import { buildTemplate } from "@/lib/domain/stages/templates";
import type { StageRef } from "@/lib/domain/stages/types";
import { buildScheduleModel } from "@/lib/domain/schedule/model";
import { checkSchedule } from "@/lib/domain/schedule/check";
import { planSchedule } from "@/lib/domain/schedule/plan";
import { finalRanking } from "./final";
import { affectedByChange, resolveTournament, type MatchOutcome } from "./resolve";
import { isSwiss, nextPairings, outdatedRound, type SwissPairings, type SwissStage } from "./swiss";

const win = (aWins: boolean, balls = 30): MatchOutcome => ({ winner: aWins ? "A" : "B", setsA: aWins ? 2 : 0, setsB: aWins ? 0 : 2, ballsA: aWins ? 42 : balls, ballsB: aWins ? balls : 42 });

/** Turnier im Schweizer System wie im Server: Ergebnis eintragen → Paarungen fortschreiben */
function setup(n: number, rounds: number, more: StageRef[] = []) {
  const stages: StageRef[] = [{ id: "s", order: 0, name: "Schweizer System", def: buildTemplate("SWISS", n, { groups: 1, placement: "ALL", rounds })[0].def }, ...more];
  const draw = Array.from({ length: n }, (_, i) => `T${i + 1}`);
  const { plans, issues } = analyzeStages(stages, n);
  const st = stages.find(isSwiss) as SwissStage;
  const ties = { groups: new Map<string, string[]>(), stages: new Map<string, string[]>() };
  const outcomes = new Map<string, MatchOutcome>();
  const live = new Set<string>();
  let stored: SwissPairings = {};
  const resolve = (o = outcomes) => resolveTournament(stages, plans, draw, o, defaultScoring, ties, new Map([["s", stored]]));
  const ctx = () => ({ plans, draw, scoring: defaultScoring, ties, outcomes, resolution: resolve() });
  const started = (key: string) => outcomes.has(`s:${key}`) || live.has(key);
  const sync = () => (stored = nextPairings(ctx(), st, stored, started));
  const matches = (round: number) => plans.get("s")!.matches.filter((m) => m.round === round);
  const teams = (key: string) => resolve().matchTeams.get(`s:${key}`)!;
  /** Team mit kleinerer Nummer gewinnt */
  const play = (key: string, upset = false) => {
    const [a, b] = teams(key);
    outcomes.set(`s:${key}`, win(Number(a!.slice(1)) < Number(b!.slice(1)) !== upset));
    sync();
  };
  const playRound = (round: number) => matches(round).forEach((m) => play(m.key));
  return { stages, plans, draw, issues, outcomes, live, st, resolve, sync, matches, teams, play, playRound, stored: () => stored, setStored: (s: SwissPairings) => (stored = s), outdated: () => outdatedRound(ctx(), st, stored, started) };
}

describe("Schweizer System", () => {
  it("die nächste Runde steht erst fest, wenn die vorige fertig ist", () => {
    const s = setup(8, 3);
    expect(s.issues).toEqual([]);
    expect(s.matches(1).map((m) => s.teams(m.key))).toEqual([["T1", "T5"], ["T2", "T6"], ["T3", "T7"], ["T4", "T8"]]);
    s.matches(1).slice(0, 3).forEach((m) => s.play(m.key));
    expect(s.teams("R2-1")).toEqual([null, null]);
    s.play("R1-4");
    // Sieger gegen Sieger, Verlierer gegen Verlierer
    expect(s.matches(2).map((m) => s.teams(m.key))).toEqual([["T1", "T2"], ["T3", "T4"], ["T5", "T6"], ["T7", "T8"]]);
    expect(s.teams("R3-1")).toEqual([null, null]);
  });

  it("ganzes Turnier: keine doppelten Begegnungen, Tabelle ist der Endstand", () => {
    for (const [n, rounds] of [[8, 4], [9, 5], [6, 5]]) {
      const s = setup(n, rounds);
      for (let r = 1; r <= rounds; r++) s.playRound(r);
      const pairs = [...s.resolve().matchTeams.values()].map((p) => [...p].sort().join("-"));
      expect(new Set(pairs).size).toBe(rounds * Math.floor(n / 2));
      const final = finalRanking(s.stages, s.plans, s.resolve(), s.outcomes);
      expect(final.blocks).toHaveLength(n);
      expect(final.blocks[0].teams).toEqual(["T1"]);
      expect(s.resolve().groups.get("s:0")!.complete).toBe(true);
    }
  });

  it("ungerade Teamzahl: spielfrei zählt nach der Runde als Sieg, niemand zweimal", () => {
    const s = setup(5, 3);
    const group = () => s.resolve().groups.get("s:0")!;
    const points = (id: string) => group().table.rows.find((r) => r.teamId === id)!.points;
    expect(group().byes).toEqual([{ round: 1, teamId: "T5", counted: false }]);
    expect(points("T5")).toBe(0);
    s.playRound(1);
    expect(points("T5")).toBe(defaultScoring.pointsWin);
    s.playRound(2);
    s.playRound(3);
    const byes = group().byes.map((b) => b.teamId);
    expect(byes).toHaveLength(3);
    expect(new Set(byes).size).toBe(3);
  });

  it("Korrektur: feststehende Paarungen bleiben, die Leitung sieht den Hinweis", () => {
    const s = setup(8, 3);
    s.playRound(1);
    const before = s.stored();
    expect(s.outdated()).toBeNull();
    s.play("R1-1", true); // T5 schlägt doch T1
    expect(s.stored()).toEqual(before);
    expect(s.outdated()).toBe(2);
    // kein Spiel der Runde 2 müsste zurückgesetzt werden
    s.play("R2-1");
    const after = new Map(s.outcomes).set("s:R1-1", win(true));
    expect(affectedByChange((o) => s.resolve(o), s.outcomes, after, "s:R1-1")).toEqual([]);
    // begonnene Runden lassen sich nicht neu paaren
    expect(s.outdated()).toBeNull();
  });

  it("gelöschtes Ergebnis: die nächste Runde fällt weg, außer ein Spiel läuft schon", () => {
    const s = setup(8, 3);
    s.playRound(1);
    const before = s.stored();
    s.outcomes.delete("s:R1-1");
    s.sync();
    expect(s.stored()).toEqual({});
    s.setStored(before);
    s.live.add("R2-1");
    s.sync();
    expect(s.stored()).toEqual(before);
  });

  it("Paarungen mit fremden Teams werden nicht verwendet", () => {
    const s = setup(4, 2);
    s.setStored({ 2: [["T1", "X"], ["T3", "T4"]] });
    expect(s.teams("R2-1")).toEqual([null, null]);
  });

  it("Spielplan: Runden nacheinander, Spiele heißen nach ihrer Runde", () => {
    const s = setup(9, 4);
    const model = buildScheduleModel(s.stages, s.draw, { plans: s.plans });
    const { placements, unscheduled } = planSchedule(model, { courts: 3, minRestSlots: 0, assignReferees: true });
    expect(unscheduled).toEqual([]);
    const slots = (round: number) => placements.filter((p) => p.matchId.startsWith(`s:R${round}-`)).map((p) => p.slot);
    for (let r = 2; r <= 4; r++) expect(Math.min(...slots(r))).toBeGreaterThan(Math.max(...slots(r - 1)));
    expect(checkSchedule(model, placements, 0, (x) => x).filter((i) => i.severity === "error")).toEqual([]);
    // das spielfreie Team kann in Runde 1 pfeifen
    expect(placements.filter((p) => p.matchId.startsWith("s:R1-")).map((p) => p.referee)).toContain("T9");
    // Schiris der weiteren Runden erst, wenn die Teams feststehen
    expect(placements.filter((p) => p.matchId.startsWith("s:R2-")).every((p) => p.referee === null)).toBe(true);
    expect(matchTitle("s", "R2-1", s.stages, s.plans)).toBe("Runde 2");
  });

  it("danach K.-o. mit den Besten der Tabelle", () => {
    const ko: StageRef = {
      id: "k",
      order: 1,
      name: "K.-o.",
      def: { type: "KNOCKOUT", pairing: "SEEDED", placement: "THIRD", entrants: [1, 2, 3, 4].map((rank) => ({ type: "GROUP_RANK", stageId: "s", group: 0, rank })) },
    };
    const s = setup(8, 3, [ko]);
    expect(s.issues).toEqual([]);
    for (let r = 1; r <= 3; r++) s.playRound(r);
    const table = s.resolve().groups.get("s:0")!.table.rows.map((r) => r.teamId);
    const semi = s.plans.get("k")!.matches.filter((m) => m.round === 1).map((m) => s.resolve().matchTeams.get(`k:${m.key}`));
    expect(semi).toEqual([[table[0], table[3]], [table[1], table[2]]]);
  });
});
