import type { Scoring, TieBreaker } from "@/lib/domain/settings";

/** Ein gewertetes Spiel zwischen zwei feststehenden Teams */
export type PlayedMatch = {
  teamA: string;
  teamB: string;
  winner: "A" | "B" | null;
  setsA: number;
  setsB: number;
  ballsA: number;
  ballsB: number;
};

export type StandingRow = {
  teamId: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  setsWon: number;
  setsLost: number;
  ballsWon: number;
  ballsLost: number;
};

export type Table = {
  rows: StandingRow[];
  /** Teams, die nach allen Kriterien gleich sind und nicht von der Leitung geordnet wurden */
  unresolvedTies: string[][];
  /** Teams, deren Reihenfolge die Leitung festgelegt hat */
  manualTies: string[][];
};

const quotient = (won: number, lost: number) => (lost === 0 ? (won === 0 ? 0 : Infinity) : won / lost);

function stats(teamIds: string[], matches: PlayedMatch[], scoring: Scoring): Map<string, StandingRow> {
  const rows = new Map<string, StandingRow>(
    teamIds.map((id) => [id, { teamId: id, rank: 0, played: 0, won: 0, drawn: 0, lost: 0, points: 0, setsWon: 0, setsLost: 0, ballsWon: 0, ballsLost: 0 }]),
  );
  for (const m of matches) {
    const a = rows.get(m.teamA);
    const b = rows.get(m.teamB);
    if (!a || !b) continue;
    for (const [row, own, opp, ownSets, oppSets, ownBalls, oppBalls] of [
      [a, "A", "B", m.setsA, m.setsB, m.ballsA, m.ballsB],
      [b, "B", "A", m.setsB, m.setsA, m.ballsB, m.ballsA],
    ] as const) {
      row.played++;
      row.setsWon += ownSets;
      row.setsLost += oppSets;
      row.ballsWon += ownBalls;
      row.ballsLost += oppBalls;
      if (m.winner === own) {
        row.won++;
        row.points += scoring.pointsWin;
      } else if (m.winner === opp) {
        row.lost++;
        row.points += scoring.pointsLoss;
      } else {
        row.drawn++;
        row.points += scoring.pointsDraw;
      }
    }
  }
  return rows;
}

function criterionValue(c: TieBreaker, r: StandingRow): number {
  switch (c) {
    case "MATCH_POINTS":
      return r.points;
    case "SETS_WON":
      return r.setsWon;
    case "SET_DIFF":
      return r.setsWon - r.setsLost;
    case "SET_QUOTIENT":
      return quotient(r.setsWon, r.setsLost);
    case "BALL_DIFF":
      return r.ballsWon - r.ballsLost;
    case "BALL_QUOTIENT":
      return quotient(r.ballsWon, r.ballsLost);
    case "BALLS_WON":
      return r.ballsWon;
    case "HEAD_TO_HEAD":
      return 0; // wird gesondert berechnet
  }
}

/** Teams nach einem Wert absteigend in Blöcke gleicher Werte teilen */
function partition(ids: string[], value: (id: string) => number): string[][] {
  const sorted = [...ids].sort((x, y) => value(y) - value(x));
  const out: string[][] = [];
  for (const id of sorted) {
    const last = out[out.length - 1];
    if (last && Math.abs(value(last[0]) - value(id)) < 1e-9) last.push(id);
    else if (last && value(last[0]) === value(id)) last.push(id); // Infinity
    else out.push([id]);
  }
  return out;
}

/**
 * Tabelle einer Gruppe.
 * fallbackOrder: Reihenfolge bei unaufgelöstem Gleichstand (Setzliste), manualOrder: Festlegung der Leitung.
 */
export function groupTable(
  teamIds: string[],
  matches: PlayedMatch[],
  scoring: Scoring,
  fallbackOrder: string[],
  manualOrder: string[] = [],
  /** Schweizer System: Teams, die spielfrei waren (je Runde einmal) – zählt wie ein Sieg, aber ohne Sätze und Bälle */
  byes: string[] = [],
): Table {
  const rows = stats(teamIds, matches, scoring);
  for (const id of byes) if (rows.has(id)) rows.get(id)!.points += scoring.pointsWin;
  const unresolvedTies: string[][] = [];
  const manualTies: string[][] = [];
  const idx = (list: string[], id: string) => {
    const i = list.indexOf(id);
    return i === -1 ? Infinity : i;
  };

  function order(ids: string[], criteria: TieBreaker[]): string[] {
    if (ids.length <= 1) return ids;
    if (criteria.length === 0) {
      if (ids.every((id) => manualOrder.includes(id))) {
        manualTies.push(ids);
        return [...ids].sort((a, b) => idx(manualOrder, a) - idx(manualOrder, b));
      }
      unresolvedTies.push(ids);
      return [...ids].sort((a, b) => idx(fallbackOrder, a) - idx(fallbackOrder, b));
    }
    const [c, ...rest] = criteria;
    let value: (id: string) => number;
    if (c === "HEAD_TO_HEAD") {
      // Mini-Tabelle nur aus den Spielen der punktgleichen Teams untereinander
      const set = new Set(ids);
      const mini = stats(ids, matches.filter((m) => set.has(m.teamA) && set.has(m.teamB)), scoring);
      value = (id) => mini.get(id)!.points;
    } else {
      value = (id) => criterionValue(c, rows.get(id)!);
    }
    return partition(ids, value).flatMap((block) => order(block, rest));
  }

  const criteria = scoring.tieBreakers.includes("MATCH_POINTS") ? scoring.tieBreakers : (["MATCH_POINTS", ...scoring.tieBreakers] as TieBreaker[]);
  const ordered = order(teamIds, criteria);
  return {
    rows: ordered.map((id, i) => ({ ...rows.get(id)!, rank: i + 1 })),
    unresolvedTies,
    manualTies,
  };
}

/**
 * Gesamtranking über mehrere Gruppen (auch unterschiedlich groß):
 * zuerst nach Gruppenplatz, dann nach Quotient pro Spiel (Punkte, Satzdifferenz, Balldifferenz, Bälle).
 */
export function stageTable(tables: Table[], fallbackOrder: string[], manualOrder: string[] = []): Table {
  const all = tables.flatMap((t) => t.rows);
  const unresolvedTies: string[][] = [];
  const manualTies: string[][] = [];
  const per = (r: StandingRow, v: number) => (r.played ? v / r.played : 0);
  const byId = new Map(all.map((r) => [r.teamId, r]));
  const criteria: ((r: StandingRow) => number)[] = [
    (r) => -r.rank,
    (r) => per(r, r.points),
    (r) => per(r, r.setsWon - r.setsLost),
    (r) => per(r, r.ballsWon - r.ballsLost),
    (r) => per(r, r.ballsWon),
  ];
  const idx = (list: string[], id: string) => (list.includes(id) ? list.indexOf(id) : Infinity);
  function order(ids: string[], level: number): string[] {
    if (ids.length <= 1) return ids;
    if (level >= criteria.length) {
      if (ids.every((id) => manualOrder.includes(id))) {
        manualTies.push(ids);
        return [...ids].sort((a, b) => idx(manualOrder, a) - idx(manualOrder, b));
      }
      unresolvedTies.push(ids);
      return [...ids].sort((a, b) => idx(fallbackOrder, a) - idx(fallbackOrder, b));
    }
    return partition(ids, (id) => criteria[level](byId.get(id)!)).flatMap((block) => order(block, level + 1));
  }
  const ordered = order(
    all.map((r) => r.teamId),
    0,
  );
  return { rows: ordered.map((id, i) => ({ ...byId.get(id)!, rank: i + 1 })), unresolvedTies, manualTies };
}
