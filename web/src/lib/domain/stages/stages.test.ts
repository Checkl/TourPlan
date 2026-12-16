import { describe, expect, it } from "vitest";
import { buildStage, roundRobinRounds, seededBracketOrder } from "./build";
import { analyzeStages, describeSource } from "./analyze";
import { availableTemplates, buildTemplate, groupSizes, resolveTemplateRefs, snakeGroups } from "./templates";
import type { Source, StageRef } from "./types";

const seeds = (n: number): Source[] => Array.from({ length: n }, (_, i) => ({ type: "SEED", rank: i + 1 }));

/** Vorlage in echte Phasen umwandeln (IDs s0, s1, …) */
function fromTemplate(...args: Parameters<typeof buildTemplate>): StageRef[] {
  const tpl = buildTemplate(...args);
  const ids = tpl.map((_, i) => `s${i}`);
  return tpl.map((s, i) => ({ id: ids[i], order: i, name: s.name, def: resolveTemplateRefs(s.def, ids) }));
}

describe("Jeder gegen jeden", () => {
  it.each([3, 4, 5, 6, 7, 8])("jedes Paar genau einmal bei %i Teams", (n) => {
    const pairs = roundRobinRounds(n).flat();
    expect(pairs).toHaveLength((n * (n - 1)) / 2);
    const keys = new Set(pairs.map(([a, b]) => [a, b].sort().join("-")));
    expect(keys.size).toBe(pairs.length);
  });
  it("niemand spielt zweimal in einer Runde", () => {
    for (const round of roundRobinRounds(6)) {
      const teams = round.flat();
      expect(new Set(teams).size).toBe(teams.length);
    }
  });
  it("Hin- und Rückrunde verdoppelt die Spiele", () => {
    const plan = buildStage("x", { type: "ROUND_ROBIN", legs: 2, groups: [{ name: "A", entrants: seeds(4) }] });
    expect(plan.matches).toHaveLength(12);
  });
});

describe("K.-o.", () => {
  it("Setzreihenfolge", () => {
    expect(seededBracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });
  it("8 Teams, alle Plätze: 12 Spiele, jede Platzierung genau einmal", () => {
    const plan = buildStage("k", { type: "KNOCKOUT", pairing: "SEEDED", placement: "ALL", entrants: seeds(8) });
    expect(plan.matches).toHaveLength(12);
    const places = plan.matches.flatMap((m) => [m.placementWinner, m.placementLoser]).filter(Boolean);
    expect(places.sort((a, b) => a! - b!)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(plan.matches.filter((m) => m.label === "Finale")).toHaveLength(1);
    expect(Math.max(...plan.matches.map((m) => m.round))).toBe(3);
  });
  it("8 Teams, nur Platz 3: 8 Spiele", () => {
    const plan = buildStage("k", { type: "KNOCKOUT", pairing: "SEEDED", placement: "THIRD", entrants: seeds(8) });
    expect(plan.matches).toHaveLength(8);
    expect(plan.matches.some((m) => m.label === "Spiel um Platz 3")).toBe(true);
  });
  it("8 Teams, ohne Platzierung: 7 Spiele", () => {
    const plan = buildStage("k", { type: "KNOCKOUT", pairing: "SEEDED", placement: "NONE", entrants: seeds(8) });
    expect(plan.matches).toHaveLength(7);
  });
  it("6 Teams mit Freilosen: Setzplatz 1 und 2 spielen erst im Halbfinale", () => {
    const plan = buildStage("k", { type: "KNOCKOUT", pairing: "SEEDED", placement: "ALL", entrants: seeds(6) });
    const first = plan.matches.filter((m) => m.round === 1);
    expect(first).toHaveLength(2);
    const seedOf = (slotKey: string) => {
      const s = plan.slots.find((x) => x.key === slotKey)!.source;
      return s.type === "SEED" ? s.rank : null;
    };
    const firstSeeds = first.flatMap((m) => [seedOf(m.slotA), seedOf(m.slotB)]);
    expect(firstSeeds).not.toContain(1);
    expect(firstSeeds).not.toContain(2);
    // Plätze 1–6 werden ausgespielt, 7–8 entfallen
    const places = plan.matches.flatMap((m) => [m.placementWinner, m.placementLoser]).filter(Boolean);
    expect(places.sort((a, b) => a! - b!)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("32 Teams, alle Plätze: 80 Spiele", () => {
    const plan = buildStage("k", { type: "KNOCKOUT", pairing: "SEEDED", placement: "ALL", entrants: seeds(32) });
    expect(plan.matches).toHaveLength(80); // 16 Spiele × 5 Runden
  });
});

describe("Gruppen", () => {
  it("Größen gleichmäßig verteilen", () => {
    expect(groupSizes(14, 4)).toEqual([4, 4, 3, 3]);
  });
  it("Zickzack-Verteilung der Setzplätze", () => {
    const g = snakeGroups(8, 4).map((x) => x.map((s) => (s.type === "SEED" ? s.rank : 0)));
    expect(g).toEqual([
      [1, 8],
      [2, 7],
      [3, 6],
      [4, 5],
    ]);
  });
});

describe("Vorlagen", () => {
  it("16 Teams, 4 Gruppen über Kreuz: zwei 8er-Bäume mit A1–B2 / C1–D2 / B1–A2 / D1–C2", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 16, { groups: 4, placement: "ALL" });
    expect(stages).toHaveLength(3);
    const { issues, plans } = analyzeStages(stages, 16);
    expect(issues).toEqual([]);
    const top = plans.get("s1")!;
    const first = top.matches.filter((m) => m.round === 1).map((m) => {
      const a = top.slots.find((s) => s.key === m.slotA)!.source;
      const b = top.slots.find((s) => s.key === m.slotB)!.source;
      return `${describeSource(a, stages)} – ${describeSource(b, stages)}`;
    });
    expect(first).toEqual(["1. Gruppe A – 2. Gruppe B", "1. Gruppe C – 2. Gruppe D", "1. Gruppe B – 2. Gruppe A", "1. Gruppe D – 2. Gruppe C"]);
    expect(stages[1].name).toBe("Plätze 1–8");
    expect(stages[2].name).toBe("Plätze 9–16");
    // Der untere Baum spielt um die Endplätze 9–16
    const bottom = plans.get("s2")!;
    expect(bottom.matches.map((m) => m.label)).toContain("Spiel um Platz 9");
    expect(bottom.matches.map((m) => m.label)).not.toContain("Finale");
    expect(bottom.matches.flatMap((m) => [m.placementWinner, m.placementLoser]).filter(Boolean).sort((a, b) => a! - b!)).toEqual([
      9, 10, 11, 12, 13, 14, 15, 16,
    ]);
  });
  it("12 Teams, 2 Sechsergruppen über Kreuz: drei 4er-Blöcke", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 12, { groups: 2, placement: "ALL" });
    expect(stages.map((s) => s.name)).toEqual(["Gruppenphase", "Plätze 1–4", "Plätze 5–8", "Plätze 9–12"]);
    expect(analyzeStages(stages, 12).issues).toEqual([]);
  });
  it("12 Teams, Dreiergruppen mit Kreuzspielen", () => {
    const stages = fromTemplate("TRIPLES_CROSS", 12, { groups: 4, placement: "ALL" });
    const { issues, plans } = analyzeStages(stages, 12);
    expect(issues).toEqual([]);
    expect(plans.get("s1")!.matches).toHaveLength(4); // Kreuzspiele
    expect(plans.get("s2")!.matches).toHaveLength(12); // 8er-Baum, alle Plätze
    expect(plans.get("s3")!.matches).toHaveLength(4); // 4er-Baum, alle Plätze
  });
  it("12 Teams, 3 Gruppen → Platzierungsgruppen", () => {
    const stages = fromTemplate("GROUPS_LAYERED", 12, { groups: 3, placement: "ALL" });
    expect(analyzeStages(stages, 12).issues).toEqual([]);
    const def = stages[1].def;
    expect(def.type === "ROUND_ROBIN" && def.groups.map((g) => g.name)).toEqual(["Plätze 1–3", "Plätze 4–6", "Plätze 7–9", "Plätze 10–12"]);
  });
  it("ungleiche Gruppen (18 Teams in 4 Gruppen) bleiben gültig", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 18, { groups: 4, placement: "ALL" });
    expect(analyzeStages(stages, 18).issues).toEqual([]);
  });
  it("Vorlagen bis 32 Teams sind gültig", () => {
    for (let n = 4; n <= 32; n++) {
      for (const tpl of availableTemplates(n)) {
        for (const groups of tpl.groupOptions.length ? tpl.groupOptions : [1]) {
          const stages = fromTemplate(tpl.id, n, { groups, placement: "ALL" });
          expect(analyzeStages(stages, n).issues, `${tpl.id} n=${n} g=${groups}`).toEqual([]);
        }
      }
    }
  });
});

describe("Prüfung", () => {
  it("erkennt doppelt verwendete Quellen und fehlende Teams", () => {
    const stages: StageRef[] = [
      { id: "a", order: 0, name: "A", def: { type: "ROUND_ROBIN", legs: 1, groups: [{ name: "A", entrants: seeds(3) }] } },
      {
        id: "b",
        order: 1,
        name: "B",
        def: {
          type: "PAIRINGS",
          pairs: [{ a: { type: "GROUP_RANK", stageId: "a", group: 0, rank: 1 }, b: { type: "GROUP_RANK", stageId: "a", group: 0, rank: 1 } }],
        },
      },
    ];
    const { issues } = analyzeStages(stages, 4);
    expect(issues.length).toBe(2);
  });
});
