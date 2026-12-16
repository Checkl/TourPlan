import { describe, expect, it } from "vitest";
import { defaultScoring } from "@/lib/domain/settings";
import { buildStage } from "@/lib/domain/stages/build";
import { buildTemplate, resolveTemplateRefs, type TemplateId } from "@/lib/domain/stages/templates";
import type { KoPlacement, StagePlan, StageRef } from "@/lib/domain/stages/types";
import { finalRanking } from "./final";
import { resolveTournament, type MatchOutcome } from "./resolve";

const teams = (n: number) => Array.from({ length: n }, (_, i) => `T${i + 1}`);

function setup(id: TemplateId, n: number, opts: { groups: number; placement: KoPlacement }) {
  const tpl = buildTemplate(id, n, opts);
  const ids = tpl.map((_, i) => `s${i}`);
  const stages: StageRef[] = tpl.map((s, i) => ({ id: ids[i], order: i, name: s.name, def: resolveTemplateRefs(s.def, ids) }));
  const plans = new Map<string, StagePlan>(stages.map((s) => [s.id, buildStage(s.id, s.def)]));
  return { stages, plans, draw: teams(n) };
}

/** Alle Spiele so lange austragen, bis nichts mehr geht – das Team mit der kleineren Nummer gewinnt */
function playAll({ stages, plans, draw }: ReturnType<typeof setup>, upTo = Infinity) {
  const outcomes = new Map<string, MatchOutcome>();
  const num = (t: string) => Number(t.slice(1));
  for (let pass = 0; pass < 50; pass++) {
    const res = resolveTournament(stages, plans, draw, outcomes, defaultScoring);
    let changed = false;
    for (const [id, [a, b]] of res.matchTeams) {
      if (!a || !b || outcomes.has(id) || outcomes.size >= upTo) continue;
      const aWins = num(a) < num(b);
      outcomes.set(id, { winner: aWins ? "A" : "B", setsA: aWins ? 2 : 0, setsB: aWins ? 0 : 2, ballsA: aWins ? 42 : 30, ballsB: aWins ? 30 : 42 });
      changed = true;
    }
    if (!changed) break;
  }
  const resolution = resolveTournament(stages, plans, draw, outcomes, defaultScoring);
  return finalRanking(stages, plans, resolution, outcomes);
}

const places = (r: ReturnType<typeof finalRanking>) => r.blocks.flatMap((b) => [...b.teams].sort().map((t) => `${b.place}${b.shared ? "=" : ""}:${t}`));

describe("Endplatzierung", () => {
  it("Gruppen + Kreuz-K.-o. mit allen Plätzen: jeder Platz einzeln", () => {
    const r = playAll(setup("GROUPS_KO_CROSS", 16, { groups: 4, placement: "ALL" }));
    expect(r.complete).toBe(true);
    expect(r.blocks).toHaveLength(16);
    expect(r.blocks.every((b) => !b.shared && b.teams.length === 1)).toBe(true);
    expect(r.blocks[0].teams).toEqual(["T1"]);
    expect(r.blocks.map((b) => b.place)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });

  it("K.-o. ohne Platzierungsspiele: Verlierer teilen sich den Platz", () => {
    const r = playAll(setup("KNOCKOUT", 8, { groups: 0, placement: "NONE" }));
    expect(r.complete).toBe(true);
    expect(places(r)).toEqual(["1:T1", "2:T2", "3=:T3", "3=:T4", "5=:T5", "5=:T6", "5=:T7", "5=:T8"]);
  });

  it("Spiel um Platz 3: nur Viertelfinal-Verlierer geteilt", () => {
    const r = playAll(setup("KNOCKOUT", 8, { groups: 0, placement: "THIRD" }));
    expect(r.blocks.map((b) => [b.place, b.size])).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 4],
    ]);
  });

  it("Freilose erzeugen keine Lücken", () => {
    // 6 Teams im 8er-Baum: zwei Viertelfinals entfallen → zwei Verlierer auf Platz 5
    const r = playAll(setup("KNOCKOUT", 6, { groups: 0, placement: "NONE" }));
    expect(r.blocks.map((b) => [b.place, b.size])).toEqual([
      [1, 1],
      [2, 1],
      [3, 2],
      [5, 2],
    ]);
  });

  it("Platzierungsgruppen mit Platzangabe", () => {
    const r = playAll(setup("GROUPS_LAYERED", 12, { groups: 3, placement: "NONE" }));
    expect(r.complete).toBe(true);
    expect(r.blocks).toHaveLength(12);
    expect(r.blocks[0].teams).toEqual(["T1"]);
    expect(r.blocks.every((b) => !b.shared)).toBe(true);
  });

  it("Ausscheiden in der Gruppe ohne Platzangabe: geteilt nach Gruppenplatz", () => {
    // 3 Gruppen à 4, nur die Gruppensieger und -zweiten spielen K.-o. (eigene Phase)
    const base = setup("ROUND_ROBIN", 12, { groups: 0, placement: "NONE" });
    const groupDef = buildTemplate("GROUPS_LAYERED", 12, { groups: 3, placement: "NONE" })[0].def;
    const stages: StageRef[] = [
      { id: "g", order: 0, name: "Gruppen", def: groupDef },
      {
        id: "k",
        order: 1,
        name: "K.-o.",
        def: {
          type: "KNOCKOUT",
          pairing: "SEEDED",
          placement: "NONE",
          entrants: [0, 1, 2].flatMap((g) => [1, 2].map((rank) => ({ type: "GROUP_RANK" as const, stageId: "g", group: g, rank }))),
        },
      },
    ];
    const plans = new Map<string, StagePlan>(stages.map((s) => [s.id, buildStage(s.id, s.def)]));
    const r = playAll({ stages, plans, draw: base.draw });
    expect(r.complete).toBe(true);
    // 6 K.-o.-Teams belegen 1–6; Gruppendritte geteilt 7., Gruppenvierte geteilt 10.
    expect(r.blocks.map((b) => [b.place, b.size])).toEqual([
      [1, 1],
      [2, 1],
      [3, 2],
      [5, 2],
      [7, 3],
      [10, 3],
    ]);
  });

  it("wächst mit: entschiedene Plätze vor Turnierende", () => {
    const s = setup("KNOCKOUT", 4, { groups: 0, placement: "NONE" });
    const r = playAll(s, 1); // nur ein Halbfinale gespielt
    expect(r.complete).toBe(false);
    expect(r.blocks.find((b) => b.place === 3)).toMatchObject({ size: 2, open: 1 });
    expect(r.blocks.find((b) => b.place === 1)?.open).toBe(1);
  });
});
