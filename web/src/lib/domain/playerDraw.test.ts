import { describe, expect, it } from "vitest";
import { GENDERS, LEVELS, drawTeams, shortName, teamSizes, type DrawPlayer, type Gender, type PlayerLevel } from "./playerDraw";

/** wiederholbarer Zufall (mulberry32) */
function seeded(seed: number) {
  let s = seed;
  return (max: number) => {
    s = (s + 0x6d2b79f5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * max);
  };
}

const group = (n: number, gender: Gender, level: PlayerLevel | null): Omit<DrawPlayer, "id">[] => Array.from({ length: n }, () => ({ gender, level }));
const people = (...groups: Omit<DrawPlayer, "id">[][]): DrawPlayer[] => groups.flat().map((p, i) => ({ ...p, id: `p${i}` }));

/** Anzahl je Team */
function counts(teams: string[][], players: DrawPlayer[], test: (p: DrawPlayer) => boolean) {
  const byId = new Map(players.map((p) => [p.id, p]));
  return teams.map((team) => team.filter((id) => test(byId.get(id)!)).length);
}
const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

describe("Teamgrößen", () => {
  it("geht glatt auf", () => {
    for (const mode of ["BIGGER", "SMALLER", "BENCH"] as const) expect(teamSizes(16, 4, mode)).toEqual({ sizes: [4, 4, 4, 4], bench: 0 });
  });
  it("verteilt Übrige je nach Einstellung", () => {
    expect(teamSizes(18, 4, "BIGGER")).toEqual({ sizes: [5, 5, 4, 4], bench: 0 });
    expect(teamSizes(18, 4, "SMALLER")).toEqual({ sizes: [4, 4, 4, 3, 3], bench: 0 });
    expect(teamSizes(18, 4, "BENCH")).toEqual({ sizes: [4, 4, 4, 4], bench: 2 });
  });
  it("braucht mindestens zwei Teams", () => {
    expect(teamSizes(7, 4, "BIGGER")).toBeNull();
    expect(teamSizes(7, 4, "SMALLER")).toEqual({ sizes: [4, 3], bench: 0 });
    expect(teamSizes(0, 4, "SMALLER")).toBeNull();
  });
});

describe("Auslosung", () => {
  it("gibt jedem Team zwei Damen und zwei Fortgeschrittene, wenn es aufgeht", () => {
    // Fortgeschrittene ungleich auf die Geschlechter verteilt
    const players = people(group(3, "FEMALE", "ADVANCED"), group(13, "FEMALE", "BEGINNER"), group(13, "MALE", "ADVANCED"), group(3, "MALE", "BEGINNER"));
    for (let seed = 0; seed < 20; seed++) {
      const { teams } = drawTeams(players, 4, "BIGGER", seeded(seed))!;
      expect(counts(teams, players, (p) => p.gender === "FEMALE")).toEqual(Array(8).fill(2));
      expect(counts(teams, players, (p) => p.level === "ADVANCED")).toEqual(Array(8).fill(2));
    }
  });

  it("weicht bei beliebigen Zusammensetzungen höchstens um eine Person ab", () => {
    for (let seed = 0; seed < 60; seed++) {
      const rnd = seeded(1000 + seed);
      const size = 2 + rnd(5);
      const n = size * (3 + rnd(12));
      const players: DrawPlayer[] = Array.from({ length: n }, (_, i) => ({
        id: `p${i}`,
        gender: GENDERS[rnd(10) === 0 ? 2 : rnd(2)],
        level: rnd(6) === 0 ? null : LEVELS[rnd(3)],
      }));
      const { teams } = drawTeams(players, size, "BIGGER", rnd)!;
      for (const g of GENDERS) expect(spread(counts(teams, players, (p) => p.gender === g)), `Geschlecht ${g}, Lauf ${seed}`).toBeLessThanOrEqual(1);
      for (const l of LEVELS) expect(spread(counts(teams, players, (p) => p.level === l)), `Niveau ${l}, Lauf ${seed}`).toBeLessThanOrEqual(1);
    }
  });

  it("verteilt alle genau einmal und hält die Teamgrößen ein", () => {
    const players = people(group(9, "FEMALE", null), group(9, "MALE", null));
    const { teams, bench } = drawTeams(players, 4, "BIGGER", seeded(1))!;
    expect(teams.map((x) => x.length).sort()).toEqual([4, 4, 5, 5]);
    expect(bench).toEqual([]);
    expect(teams.flat().sort()).toEqual(players.map((p) => p.id).sort());
  });

  it("lässt bei BENCH die zuletzt Angemeldeten ohne Team", () => {
    const players = people(group(10, "FEMALE", null));
    const { teams, bench } = drawTeams(players, 4, "BENCH", seeded(1))!;
    expect(bench).toEqual(["p8", "p9"]);
    expect(teams.flat()).toHaveLength(8);
  });

  it("funktioniert ohne Niveaus und lost jedes Mal anders", () => {
    const players = people(group(8, "FEMALE", null), group(8, "MALE", null));
    const key = (seed: number) => drawTeams(players, 4, "BIGGER", seeded(seed))!.teams.map((x) => [...x].sort().join()).sort().join("|");
    const results = new Set(Array.from({ length: 10 }, (_, i) => key(i)));
    expect(results.size).toBeGreaterThan(8);
    expect(counts(drawTeams(players, 4, "BIGGER", seeded(3))!.teams, players, (p) => p.gender === "FEMALE")).toEqual([2, 2, 2, 2]);
  });

  it("bleibt bei vielen Anmeldungen schnell", () => {
    const rnd = seeded(5);
    const players: DrawPlayer[] = Array.from({ length: 500 }, (_, i) => ({ id: `p${i}`, gender: GENDERS[rnd(2)], level: LEVELS[rnd(3)] }));
    const start = performance.now();
    expect(drawTeams(players, 6, "BIGGER", rnd)!.teams).toHaveLength(83);
    expect(performance.now() - start).toBeLessThan(4000);
  });
});

it("kürzt Namen für öffentliche Listen", () => {
  expect(shortName("Mia Muster-Kolb")).toBe("Mia M.");
  expect(shortName(" Anna  Lena Özil ")).toBe("Anna Ö.");
  expect(shortName("Cher")).toBe("Cher");
});
