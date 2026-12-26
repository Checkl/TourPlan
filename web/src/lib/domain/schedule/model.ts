import { buildStage } from "@/lib/domain/stages/build";
import { sourceKey, tableGroups } from "@/lib/domain/stages/analyze";
import type { Source, StagePlan, StageRef, SwissSource } from "@/lib/domain/stages/types";

/** Ein Spiel aus Sicht der Zeitplanung */
export type SchedMatch = {
  id: string; // `${stageId}:${key}`
  stageId: string;
  stageOrder: number;
  key: string;
  groupKey: string | null; // `${stageId}:${groupIndex}`
  groupIndex: number | null;
  groupCount: number; // Anzahl Gruppen der Phase (0 bei K.-o./Einzelspielen)
  round: number;
  indexInRound: number;
  placementWinner: number | null;
  /** Spiele, die vorher fertig sein müssen (weil eines der Teams daraus hervorgeht) */
  deps: string[];
  /** Teams, die feststehen (aus der Auslosung) */
  known: string[];
  /** Teams, die in diesem Spiel spielen könnten */
  possible: string[];
  /** Rangfolge: Spiele mit kleinerer Tiefe kommen zuerst dran */
  depth: number;
};

export const matchId = (stageId: string, key: string) => `${stageId}:${key}`;

/**
 * Baut aus der Phasenkette und der Auslosung die Spiele für die Zeitplanung.
 * drawOrder[i] = Team mit Setzplatz i+1.
 */
export function buildScheduleModel(
  stages: StageRef[],
  drawOrder: string[],
  opts: {
    minRestSlots?: number;
    plans?: Map<string, StagePlan>;
    /** bereits feststehende Teams: `${stageId}:${slotKey}` → Team */
    resolvedSlots?: Map<string, string | null>;
  } = {},
): SchedMatch[] {
  const plans = opts.plans;
  const sorted = [...stages].sort((a, b) => a.order - b.order);
  const planOf = new Map(sorted.map((s) => [s.id, plans?.get(s.id) ?? buildStage(s.id, s.def)]));
  const byId = new Map<string, SchedMatch>();
  const out: SchedMatch[] = [];

  // Spiele je Gruppe bzw. Phase für GROUP_RANK/STAGE_RANK-Abhängigkeiten
  const matchesOfGroup = (stageId: string, g: number) =>
    planOf.get(stageId)?.matches.filter((m) => m.groupIndex === g).map((m) => matchId(stageId, m.key)) ?? [];
  const matchesOfStage = (stageId: string) => planOf.get(stageId)?.matches.map((m) => matchId(stageId, m.key)) ?? [];

  const possibleMemo = new Map<string, string[]>();
  function slotPossible(stageId: string, slotKey: string): string[] {
    const fixed = opts.resolvedSlots?.get(`${stageId}:${slotKey}`);
    if (fixed) return [fixed];
    const slot = planOf.get(stageId)?.slots.find((s) => s.key === slotKey);
    return slot ? possibleOf(slot.source) : [];
  }
  function possibleOf(src: Source | SwissSource): string[] {
    const k = sourceKey(src);
    const cached = possibleMemo.get(k);
    if (cached) return cached;
    let res: string[] = [];
    if (src.type === "SEED") {
      res = drawOrder[src.rank - 1] ? [drawOrder[src.rank - 1]] : [];
    } else if (src.type === "GROUP_RANK" || src.type === "STAGE_RANK") {
      const plan = planOf.get(src.stageId);
      const slots = plan?.slots.filter((s) => src.type === "STAGE_RANK" || s.groupIndex === src.group) ?? [];
      res = [...new Set(slots.flatMap((s) => slotPossible(src.stageId, s.key)))];
    } else if (src.type === "SWISS_PAIRING") {
      // bis die Runde gepaart ist, kann es jedes Team der Phase sein
      const slots = planOf.get(src.stageId)?.slots.filter((s) => s.groupIndex === 0) ?? [];
      res = [...new Set(slots.flatMap((s) => slotPossible(src.stageId, s.key)))];
    } else {
      const m = planOf.get(src.stageId)?.matches.find((x) => x.key === src.matchKey);
      if (m) res = [...new Set([...slotPossible(src.stageId, m.slotA), ...slotPossible(src.stageId, m.slotB)])];
    }
    possibleMemo.set(k, res);
    return res;
  }
  function depsOf(src: Source | SwissSource): string[] {
    switch (src.type) {
      case "SEED":
        return [];
      case "GROUP_RANK":
        return matchesOfGroup(src.stageId, src.group);
      case "STAGE_RANK":
        return matchesOfStage(src.stageId);
      case "SWISS_PAIRING":
        return planOf.get(src.stageId)!.matches.filter((m) => m.round === src.round - 1).map((m) => matchId(src.stageId, m.key));
      default:
        return [matchId(src.stageId, src.matchKey)];
    }
  }

  for (const st of sorted) {
    const plan = planOf.get(st.id)!;
    const groupCount = tableGroups(st.def).length;
    const counter = new Map<string, number>();
    const ordered = [...plan.matches].sort((a, b) => a.round - b.round);
    // Reihenfolge innerhalb einer Gruppe (Position 0, 1, 2 …)
    const seqPos = new Map<string, number>();
    const perRound = new Map<number, number>();
    if (st.def.type === "ROUND_ROBIN") {
      st.def.groups.forEach((_, g) => {
        const gm = ordered.filter((m) => m.groupIndex === g);
        perRound.set(g, Math.max(1, gm.filter((m) => m.round === 1).length));
        groupSequence(gm, opts.minRestSlots ?? 0).forEach((m, i) => seqPos.set(m.key, i));
      });
    }
    for (const m of ordered) {
      const slotA = plan.slots.find((s) => s.key === m.slotA)!;
      const slotB = plan.slots.find((s) => s.key === m.slotB)!;
      const deps = [...new Set([...depsOf(slotA.source), ...depsOf(slotB.source)])];
      const known = [slotA, slotB].flatMap((s) => {
        const fixed = opts.resolvedSlots?.get(`${st.id}:${s.key}`);
        if (fixed) return [fixed];
        return s.source.type === "SEED" ? possibleOf(s.source) : [];
      });
      const base = deps.length ? Math.max(...deps.map((d) => byId.get(d)?.depth ?? 0)) + 1 : 0;
      const roundKey = `${m.groupIndex}:${m.round}`;
      const indexInRound = counter.get(roundKey) ?? 0;
      counter.set(roundKey, indexInRound + 1);
      const sm: SchedMatch = {
        id: matchId(st.id, m.key),
        stageId: st.id,
        stageOrder: st.order,
        key: m.key,
        groupKey: m.groupIndex === null ? null : `${st.id}:${m.groupIndex}`,
        groupIndex: m.groupIndex,
        groupCount,
        round: m.round,
        indexInRound,
        placementWinner: m.placementWinner,
        deps,
        known,
        possible: [...new Set([...slotPossible(st.id, m.slotA), ...slotPossible(st.id, m.slotB)])],
        // Gruppenspiele: in der Reihenfolge der Gruppe; K.-o. und Schweizer System: über die Abhängigkeiten
        depth: st.def.type === "ROUND_ROBIN" ? base + seqPos.get(m.key)! / perRound.get(m.groupIndex!)! : base,
      };
      byId.set(sm.id, sm);
      out.push(sm);
    }
  }
  return out;
}

type PlanMatch = StagePlan["matches"][number];

/**
 * Spielreihenfolge innerhalb einer Gruppe.
 * Mit Mindestpause: klassisch Runde für Runde (niemand spielt direkt hintereinander).
 * Ohne Mindestpause: so, dass nach jedem Spiel möglichst ein freies Team der Gruppe pfeifen kann,
 * ohne direkt danach selbst zu spielen; niemand spielt dreimal hintereinander.
 */
export function groupSequence(matches: PlanMatch[], minRestSlots: number): PlanMatch[] {
  if (minRestSlots > 0 || matches.length <= 2) return matches;
  const teamsOf = (m: PlanMatch) => [m.slotA, m.slotB];
  const all = [...new Set(matches.flatMap(teamsOf))];
  const remaining = [...matches];
  const seq: PlanMatch[] = [remaining.shift()!];
  const backToBack = new Map<string, number>();
  while (remaining.length) {
    const prev = seq[seq.length - 1];
    const prev2 = seq[seq.length - 2];
    const idle = all.filter((x) => !teamsOf(prev).includes(x));
    const minRound = Math.min(...remaining.map((m) => m.round));
    let best = 0;
    let bestCost = Infinity;
    remaining.forEach((m, i) => {
      const teams = teamsOf(m);
      const repeat = teams.filter((x) => teamsOf(prev).includes(x));
      const cost =
        (prev2 && repeat.some((x) => teamsOf(prev2).includes(x)) ? 100 : 0) + // dreimal hintereinander
        (idle.length > 0 && idle.every((x) => teams.includes(x)) ? 10 : 0) + // kein Schiri frei
        repeat.reduce((sum, x) => sum + 3 * (backToBack.get(x) ?? 0), 0) + // Doppelspiele fair verteilen
        (m.round - minRound) * 2; // Runden nicht zu weit vorziehen
      if (cost < bestCost) {
        bestCost = cost;
        best = i;
      }
    });
    const next = remaining.splice(best, 1)[0];
    teamsOf(next)
      .filter((x) => teamsOf(prev).includes(x))
      .forEach((x) => backToBack.set(x, (backToBack.get(x) ?? 0) + 1));
    seq.push(next);
  }
  return seq;
}

/** Reihenfolge, in der Spiele eingeplant werden: Tiefe, dann wichtige Platzierungsspiele (Finale) zuletzt */
export function comparePriority(a: SchedMatch, b: SchedMatch): number {
  const pw = (m: SchedMatch) => (m.placementWinner === null ? -Infinity : -m.placementWinner);
  return (
    a.depth - b.depth ||
    pw(a) - pw(b) ||
    a.indexInRound - b.indexInRound ||
    a.stageOrder - b.stageOrder ||
    (a.groupIndex ?? 0) - (b.groupIndex ?? 0) ||
    a.round - b.round
  );
}
