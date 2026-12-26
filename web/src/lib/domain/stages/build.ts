import { t } from "@/i18n/de";
import { firstRound } from "@/lib/domain/swiss/pairing";
import type { KnockoutDef, PairingsDef, PlannedMatch, PlannedSlot, RoundRobinDef, StageDef, StagePlan, SwissDef } from "./types";

const L = t.stages.labels;

/** Erzeugt Gruppen, Startplätze und Spiele einer Phase aus ihrer Definition */
export function buildStage(stageId: string, def: StageDef): StagePlan {
  switch (def.type) {
    case "ROUND_ROBIN":
      return buildRoundRobin(def);
    case "KNOCKOUT":
      return buildKnockout(stageId, def);
    case "PAIRINGS":
      return buildPairings(def);
    case "SWISS":
      return buildSwiss(stageId, def);
  }
}

// ---------- Jeder gegen jeden ----------

/**
 * Spielpaarungen nach dem Kreis-Verfahren: n-1 Runden (bei ungerader Zahl n Runden mit je einem spielfreien Team).
 * Gibt Paare von Positionen (0-basiert) je Runde zurück.
 */
export function roundRobinRounds(n: number): [number, number][][] {
  const ids = Array.from({ length: n }, (_, i) => i);
  if (n % 2 === 1) ids.push(-1); // spielfrei
  const m = ids.length;
  const rounds: [number, number][][] = [];
  let rot = ids.slice(1);
  for (let r = 0; r < m - 1; r++) {
    const circle = [ids[0], ...rot];
    const pairs: [number, number][] = [];
    for (let i = 0; i < m / 2; i++) {
      const a = circle[i];
      const b = circle[m - 1 - i];
      if (a === -1 || b === -1) continue;
      // Heim/Gast abwechseln, damit niemand immer "links" steht
      pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    rot = [rot[rot.length - 1], ...rot.slice(0, -1)];
  }
  return rounds;
}

function buildRoundRobin(def: RoundRobinDef): StagePlan {
  const groups = def.groups.map((g, index) => ({ index, name: g.name }));
  const slots: PlannedSlot[] = [];
  const matches: PlannedMatch[] = [];
  def.groups.forEach((g, gi) => {
    g.entrants.forEach((source, pos) => slots.push({ key: `G${gi + 1}-${pos + 1}`, groupIndex: gi, position: pos + 1, source }));
    const rounds = roundRobinRounds(g.entrants.length);
    const all = def.legs === 2 ? [...rounds, ...rounds.map((r) => r.map(([a, b]) => [b, a] as [number, number]))] : rounds;
    all.forEach((pairs, ri) =>
      pairs.forEach(([a, b], mi) =>
        matches.push({
          key: `G${gi + 1}-R${ri + 1}-${mi + 1}`,
          round: ri + 1,
          groupIndex: gi,
          slotA: `G${gi + 1}-${a + 1}`,
          slotB: `G${gi + 1}-${b + 1}`,
          label: null,
          placementWinner: null,
          placementLoser: null,
          winnerPlaces: null,
          loserPlaces: null,
        }),
      ),
    );
  });
  return { groups, slots, matches };
}

// ---------- Schweizer System ----------

/** Eine Tabelle mit allen Teams; Runde 1 nach Setzliste, die Teams der weiteren Runden stehen erst später fest */
function buildSwiss(stageId: string, def: SwissDef): StagePlan {
  const slots: PlannedSlot[] = def.entrants.map((source, i) => ({ key: `E${i + 1}`, groupIndex: 0, position: i + 1, source }));
  const matches: PlannedMatch[] = [];
  const add = (round: number, i: number, slotA: string, slotB: string) =>
    matches.push({
      key: `R${round}-${i + 1}`,
      round,
      groupIndex: 0,
      slotA,
      slotB,
      label: null,
      placementWinner: null,
      placementLoser: null,
      winnerPlaces: null,
      loserPlaces: null,
    });
  firstRound(def.entrants.length).forEach(([a, b], i) => add(1, i, `E${a + 1}`, `E${b + 1}`));
  for (let round = 2; round <= def.rounds; round++) {
    for (let i = 0; i < Math.floor(def.entrants.length / 2); i++) {
      const keys = (["A", "B"] as const).map((s, side) => {
        const key = `R${round}-${i + 1}-${s}`;
        // ohne Gruppe: zur Tabelle gehören nur die Startplätze
        slots.push({ key, groupIndex: null, position: slots.length + 1, source: { type: "SWISS_PAIRING", stageId, round, match: i, side: side as 0 | 1 } });
        return key;
      });
      add(round, i, keys[0], keys[1]);
    }
  }
  return { groups: [{ index: 0, name: L.swissTable }], slots, matches };
}

// ---------- Einzelspiele (z. B. Kreuzspiele) ----------

function buildPairings(def: PairingsDef): StagePlan {
  const slots: PlannedSlot[] = [];
  const matches: PlannedMatch[] = [];
  def.pairs.forEach((p, i) => {
    slots.push({ key: `S${i + 1}-A`, groupIndex: null, position: 2 * i + 1, source: p.a });
    slots.push({ key: `S${i + 1}-B`, groupIndex: null, position: 2 * i + 2, source: p.b });
    matches.push({
      key: `S${i + 1}`,
      round: 1,
      groupIndex: null,
      slotA: `S${i + 1}-A`,
      slotB: `S${i + 1}-B`,
      label: L.pairing(i + 1),
      placementWinner: null,
      placementLoser: null,
      winnerPlaces: null,
      loserPlaces: null,
    });
  });
  return { groups: [], slots, matches };
}

// ---------- K.-o. ----------

/** Setzreihenfolge im Baum: für 8 → 1,8,4,5,2,7,3,6 (Platz 1 und 2 treffen frühestens im Finale) */
export function seededBracketOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

export const nextPowerOfTwo = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

type Ref = { kind: "entrant"; slot: string } | { kind: "bye" } | { kind: "winner" | "loser"; match: string };

type RawMatch = { key: string; round: number; a: Ref; b: Ref; offset: number; size: number };

export function knockoutLabel(offset: number, size: number): string {
  if (offset === 0) return L.ko(size);
  return size === 2 ? L.placeMatch(offset + 1) : L.placementRange(offset + 1, offset + size);
}

function buildKnockout(stageId: string, def: KnockoutDef): StagePlan {
  const n = def.entrants.length;
  const size = def.pairing === "SEEDED" ? nextPowerOfTwo(n) : n;
  const slots: PlannedSlot[] = def.entrants.map((source, i) => ({
    key: `E${i + 1}`,
    groupIndex: null,
    position: i + 1,
    source,
  }));

  // Startaufstellung im Baum (mit Freilosen auffüllen)
  let initial: Ref[];
  if (def.pairing === "SEEDED") {
    initial = seededBracketOrder(size).map((seed) => (seed <= n ? { kind: "entrant", slot: `E${seed}` } : { kind: "bye" }));
  } else {
    initial = slots.map((s) => ({ kind: "entrant", slot: s.key }) as Ref);
    if (initial.length % 2 === 1) initial.push({ kind: "bye" });
  }

  // Rohe Spiele rekursiv erzeugen
  const raw: RawMatch[] = [];
  const play = (refs: Ref[], offset: number, round: number) => {
    if (refs.length < 2) return;
    const len = refs.length % 2 === 0 ? refs.length : refs.length + 1;
    const list = refs.length === len ? refs : [...refs, { kind: "bye" } as Ref];
    const winners: Ref[] = [];
    const losers: Ref[] = [];
    for (let i = 0; i < len / 2; i++) {
      const key = `P${offset + 1}-R${round}-${i + 1}`;
      raw.push({ key, round, a: list[2 * i], b: list[2 * i + 1], offset, size: len });
      winners.push({ kind: "winner", match: key });
      losers.push({ kind: "loser", match: key });
    }
    play(winners, offset, round + 1);
    if (def.placement === "ALL") play(losers, offset + len / 2, round + 1);
    else if (def.placement === "THIRD" && offset === 0 && len === 4) play(losers, 2, round + 1);
  };
  play(initial, 0, 1);

  // Freilose auflösen: Spiele mit Freilos entfallen, das andere Team rückt direkt weiter
  const resolvedWinner = new Map<string, Ref>();
  const resolvedLoser = new Map<string, Ref>();
  const resolve = (r: Ref): Ref => {
    if (r.kind === "winner" && resolvedWinner.has(r.match)) return resolvedWinner.get(r.match)!;
    if (r.kind === "loser" && resolvedLoser.has(r.match)) return resolvedLoser.get(r.match)!;
    return r;
  };
  const kept: RawMatch[] = [];
  for (const m of raw) {
    const a = resolve(m.a);
    const b = resolve(m.b);
    if (a.kind === "bye" || b.kind === "bye") {
      resolvedWinner.set(m.key, a.kind === "bye" ? b : a);
      resolvedLoser.set(m.key, { kind: "bye" });
      continue;
    }
    kept.push({ ...m, a, b });
  }

  // Runden neu durchnummerieren, damit keine leeren Runden entstehen
  const usedRounds = [...new Set(kept.map((m) => m.round))].sort((x, y) => x - y);
  const roundMap = new Map(usedRounds.map((r, i) => [r, i + 1]));

  const slotFor = (r: Ref, matchKey: string, side: "A" | "B"): string => {
    if (r.kind === "entrant") return r.slot;
    if (r.kind === "bye") throw new Error("Freilos sollte aufgelöst sein");
    const key = `${matchKey}-${side}`;
    slots.push({
      key,
      groupIndex: null,
      position: slots.length + 1,
      source: { type: r.kind === "winner" ? "MATCH_WINNER" : "MATCH_LOSER", stageId, matchKey: r.match },
    });
    return key;
  };

  // Bezeichnungen und Plätze beziehen sich auf die Endplätze des Turniers
  const base = (def.firstPlace ?? 1) - 1;
  const matches: PlannedMatch[] = kept.map((m) => ({
    key: m.key,
    round: roundMap.get(m.round)!,
    groupIndex: null,
    slotA: slotFor(m.a, m.key, "A"),
    slotB: slotFor(m.b, m.key, "B"),
    label: knockoutLabel(base + m.offset, m.size),
    placementWinner: m.size === 2 ? base + m.offset + 1 : null,
    placementLoser: m.size === 2 ? base + m.offset + 2 : null,
    winnerPlaces: m.size === 2 ? [base + m.offset + 1, base + m.offset + 1] : null,
    // Verlierer ohne weiteres Spiel teilen sich die untere Hälfte ihres Teilbaums
    loserPlaces: [base + m.offset + m.size / 2 + 1, base + m.offset + m.size],
  }));

  return { groups: [], slots, matches };
}
