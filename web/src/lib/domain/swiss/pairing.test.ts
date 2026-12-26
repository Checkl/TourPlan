import { describe, expect, it } from "vitest";
import { maxMatching } from "./matching";
import { firstRound, maxFreshRounds, pairRound, suggestedRounds } from "./pairing";

/** reproduzierbarer Zufall */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** Turnier mit zufälligen Ergebnissen durchspielen; zählt Wiederholungen und doppelte Freirunden */
function simulate(n: number, rounds: number, random: () => number) {
  const teams = Array.from({ length: n }, (_, i) => `T${i + 1}`);
  const points = new Map(teams.map((x) => [x, 0]));
  const played: [string, string][] = [];
  const byes: string[] = [];
  const seen = new Map<string, number>();
  for (let r = 1; r <= rounds; r++) {
    const order = [...teams].sort((a, b) => points.get(b)! - points.get(a)!);
    const pairs = r === 1 ? firstRound(n).map(([a, b]) => [teams[a], teams[b]] as [string, string]) : pairRound({ order, played, byes, roundsAfter: rounds - r });
    expect(pairs).toHaveLength(Math.floor(n / 2));
    expect(new Set(pairs.flat()).size).toBe(pairs.length * 2);
    for (const [a, b] of pairs) {
      const k = [a, b].sort().join("-");
      seen.set(k, (seen.get(k) ?? 0) + 1);
      const winner = random() < 0.5 ? a : b;
      points.set(winner, points.get(winner)! + 2);
    }
    played.push(...pairs);
    const free = teams.find((x) => !pairs.flat().includes(x));
    if (free) {
      byes.push(free);
      points.set(free, points.get(free)! + 2);
    }
  }
  return { repeats: [...seen.values()].reduce((s, x) => s + x - 1, 0), most: Math.max(...seen.values()), doubleByes: byes.length - new Set(byes).size };
}

describe("maxMatching", () => {
  it("findet immer die größte Paarung (Vergleich mit vollständiger Suche)", () => {
    const random = rng(7);
    const brute = (adj: boolean[][], free: number[]): number => {
      if (free.length < 2) return 0;
      const [a, ...rest] = free;
      return Math.max(brute(adj, rest), ...rest.filter((b) => adj[a][b]).map((b) => 1 + brute(adj, rest.filter((x) => x !== b))));
    };
    for (let i = 0; i < 400; i++) {
      const n = 3 + Math.floor(random() * 6);
      const density = 0.2 + random() * 0.5;
      const adj = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) adj[a][b] = adj[b][a] = random() < density;
      const mate = maxMatching(adj);
      mate.forEach((m, x) => m !== -1 && expect(mate[m] === x && adj[x][m]).toBe(true));
      expect(mate.filter((m) => m !== -1).length / 2).toBe(brute(adj, Array.from({ length: n }, (_, x) => x)));
    }
  });
});

describe("Schweizer System: Paarungen", () => {
  it("Runde 1: obere gegen untere Hälfte, bei ungerader Zahl ist das letzte Team spielfrei", () => {
    expect(firstRound(8)).toEqual([[0, 4], [1, 5], [2, 6], [3, 7]]);
    expect(firstRound(5)).toEqual([[0, 2], [1, 3]]);
  });
  it("Tabellennachbarn spielen gegeneinander, wenn sie es noch nicht getan haben", () => {
    const order = ["A", "B", "C", "D", "E", "F"];
    expect(pairRound({ order, played: [], byes: [], roundsAfter: 0 })).toEqual([["A", "B"], ["C", "D"], ["E", "F"]]);
    expect(pairRound({ order, played: [["A", "B"]], byes: [], roundsAfter: 0 })).toEqual([["A", "C"], ["B", "D"], ["E", "F"]]);
  });
  it("vorne wird umgepaart, wenn sonst hinten eine Wiederholung nötig wäre", () => {
    // C und D haben schon gespielt: A–B würde C–D erzwingen
    expect(pairRound({ order: ["A", "B", "C", "D"], played: [["C", "D"]], byes: [], roundsAfter: 0 })).toEqual([["A", "C"], ["B", "D"]]);
  });
  it("spielfrei ist das letzte Team, das noch nicht spielfrei war", () => {
    const order = ["A", "B", "C", "D", "E"];
    expect(pairRound({ order, played: [], byes: [], roundsAfter: 0 }).flat()).not.toContain("E");
    expect(pairRound({ order, played: [], byes: ["E"], roundsAfter: 0 }).flat()).not.toContain("D");
  });
  it("Wiederholungen nur, wenn unvermeidbar, dann so wenige wie möglich", () => {
    // D hat schon gegen alle gespielt
    const played: [string, string][] = [["A", "D"], ["B", "D"], ["C", "D"]];
    const pairs = pairRound({ order: ["A", "B", "C", "D"], played, byes: [], roundsAfter: 0 });
    expect(pairs).toEqual([["A", "B"], ["C", "D"]]);
  });
  it("keine Wiederholung und keine zweite Freirunde, solange es rechnerisch möglich ist", () => {
    const random = rng(42);
    for (let n = 4; n <= 10; n++) {
      for (let rounds = 1; rounds <= maxFreshRounds(n); rounds++) {
        for (let i = 0; i < 6; i++) {
          const r = simulate(n, rounds, random);
          expect({ n, rounds, ...r }).toMatchObject({ repeats: 0, doubleByes: 0 });
        }
      }
    }
  });
  it("auch bei vielen Teams mit üblicher Rundenzahl", () => {
    const random = rng(3);
    for (const [n, rounds] of [[16, 8], [23, 9], [32, 8], [64, 7]]) expect(simulate(n, rounds, random)).toMatchObject({ repeats: 0, doubleByes: 0 });
  });
  it("mehr Runden als Gegner: Wiederholungen verteilen sich gleichmäßig", () => {
    const r = simulate(4, 6, rng(1));
    expect(r).toMatchObject({ repeats: 6, most: 2 });
  });
  it("Rundenzahlen", () => {
    expect([4, 8, 9, 16, 3, 2].map(suggestedRounds)).toEqual([2, 3, 4, 4, 2, 1]);
    expect([4, 5, 16].map(maxFreshRounds)).toEqual([3, 5, 15]);
  });
});
