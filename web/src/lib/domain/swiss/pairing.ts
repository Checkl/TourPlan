import { maxMatching } from "./matching";

/** So viele Runden sind möglich, ohne dass sich eine Begegnung wiederholt (bzw. ein Team zweimal spielfrei hat) */
export const maxFreshRounds = (teams: number) => (teams % 2 === 0 ? teams - 1 : teams);

/** Übliche Rundenzahl: so viele, dass am Ende höchstens ein Team ohne Niederlage bleibt */
export const suggestedRounds = (teams: number) => Math.max(1, Math.min(Math.ceil(Math.log2(Math.max(2, teams))), maxFreshRounds(teams)));

/**
 * Runde 1: obere gegen untere Hälfte der Setzliste (bei 8 Teams 1–5, 2–6 …), bei ungerader Zahl ist das letzte Team spielfrei.
 * Gibt Paare von Positionen (0-basiert) zurück.
 */
export function firstRound(n: number): [number, number][] {
  const half = Math.floor(n / 2);
  return Array.from({ length: half }, (_, i) => [i, i + half]);
}

export type PairingInput = {
  /** Teams in Tabellenreihenfolge */
  order: string[];
  /** Begegnungen der bisherigen Runden */
  played: [string, string][];
  /** Teams, die schon spielfrei hatten */
  byes: string[];
  /** so viele Runden folgen nach dieser noch */
  roundsAfter: number;
};

// Obergrenze für die Vorausschau, damit die Berechnung auch bei vielen Teams kurz bleibt
const LOOKAHEAD_STEPS = 1500;

/**
 * Paarungen der nächsten Runde: Tabellennachbarn spielen gegeneinander, Wiederholungen nur, wenn es nicht anders geht
 * (dann so wenige wie möglich). Bei ungerader Teamzahl ist das am weitesten hinten stehende Team spielfrei, das es noch
 * nicht war. Es wird vorausgeschaut, damit auch die folgenden Runden ohne Wiederholung möglich bleiben.
 */
export function pairRound({ order, played, byes, roundsAfter }: PairingInput): [string, string][] {
  // „spielfrei“ ist ein gedachter Gegner am Tabellenende
  const n = order.length + (order.length % 2);
  const index = new Map(order.map((id, i) => [id, i]));
  const met = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const add = (a: number | undefined, b: number | undefined) => {
    if (a === undefined || b === undefined) return;
    met[a][b]++;
    met[b][a]++;
  };
  played.forEach(([a, b]) => add(index.get(a), index.get(b)));
  if (order.length % 2 === 1) byes.forEach((id) => add(index.get(id), n - 1));

  const budget = { steps: LOOKAHEAD_STEPS };
  let best: [number, number][] | null = null;
  const fresh = met.map((row) => row.map((x) => x === 0));
  fresh.forEach((row, i) => (row[i] = false));
  // Mehr Runden als Gegner: die Vorausschau reicht nur bis zu dem Punkt, an dem Wiederholungen unvermeidbar sind
  const degree = Math.min(...fresh.map((row) => row.filter(Boolean).length));
  const ahead = Math.min(roundsAfter, degree - 1);

  pairings(met, fresh, (pairs, repeats) => {
    best ??= pairs;
    if (repeats > 0 || ahead <= 0) return true;
    if (canContinue(without(fresh, pairs), ahead, budget)) {
      best = pairs;
      return true;
    }
    // Vorausschau aufgebraucht: bei der ersten (schönsten) Paarung bleiben
    return budget.steps <= 0;
  });
  return best!.filter(([, b]) => b < order.length).map(([a, b]) => [order[a], order[b]]);
}

/**
 * Alle Paarungen mit möglichst wenigen Wiederholungen, die „schönste“ zuerst: das beste Team bekommt den nächsten
 * Gegner in der Tabelle, dann das zweitbeste usw. accept beendet die Suche mit true.
 */
function pairings(met: number[][], fresh: boolean[][], accept: (pairs: [number, number][], repeats: number) => boolean, budget?: { steps: number }): boolean {
  const n = fresh.length;
  const minRepeats = (rest: number[]) => {
    const mate = maxMatching(rest.map((a) => rest.map((b) => fresh[a][b])));
    return mate.filter((m) => m === -1).length / 2;
  };
  const all = Array.from({ length: n }, (_, i) => i);
  const total = minRepeats(all);
  const go = (rest: number[], left: number, pairs: [number, number][]): boolean => {
    if (rest.length === 0) return accept(pairs, total);
    const [a, ...others] = rest;
    const options = others.map((b, pos) => ({ b, pos })).sort((x, y) => met[a][x.b] - met[a][y.b] || x.pos - y.pos);
    for (const { b } of options) {
      if (budget && budget.steps-- <= 0) return false;
      const cost = fresh[a][b] ? 0 : 1;
      if (cost > left) continue;
      const next = others.filter((x) => x !== b);
      if (minRepeats(next) > left - cost) continue;
      if (go(next, left - cost, [...pairs, [a, b]])) return true;
    }
    return false;
  };
  return go(all, total, []);
}

function without(fresh: boolean[][], pairs: [number, number][]): boolean[][] {
  const next = fresh.map((row) => [...row]);
  for (const [a, b] of pairs) next[a][b] = next[b][a] = false;
  return next;
}

/** Lassen sich noch so viele Runden ohne Wiederholung paaren? Gibt bei aufgebrauchtem Budget false zurück. */
function canContinue(fresh: boolean[][], rounds: number, budget: { steps: number }): boolean {
  if (rounds <= 0) return true;
  const n = fresh.length;
  const degree = Math.min(...fresh.map((row) => row.filter(Boolean).length));
  if (degree < rounds) return false;
  // Satz von Dirac: Solange jeder noch mindestens n/2 mögliche Gegner hat, geht es immer auf
  if (degree - (rounds - 1) >= n / 2) return true;
  const met = fresh.map((row) => row.map((ok) => (ok ? 0 : 1)));
  return pairings(met, fresh, (pairs, repeats) => repeats === 0 && canContinue(without(fresh, pairs), rounds - 1, budget), budget);
}
