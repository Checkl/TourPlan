import { comparePriority, type SchedMatch } from "./model";

export type Placement = { matchId: string; slot: number; court: number; referee: string | null };

export type PlanOptions = {
  courts: number;
  minRestSlots: number;
  assignReferees: boolean;
};

/**
 * Plant alle Spiele in einem festen Zeitraster über die Felder.
 * - Ein Spiel beginnt frühestens, wenn alle Spiele, aus denen seine Teams kommen, fertig sind (plus Mindestpause).
 * - Bekannte Teams spielen nie doppelt im selben Zeitfenster und halten die Mindestpause ein.
 * - Gruppen bekommen feste Felder, wenn es mindestens so viele Felder wie Gruppen gibt; das Finale bevorzugt Feld 1.
 * - Freie Felder werden immer genutzt, wenn ein Spiel bereit ist.
 */
export function planSchedule(matches: SchedMatch[], opts: PlanOptions): { placements: Placement[]; unscheduled: string[] } {
  const courts = Math.max(1, opts.courts);
  const gap = 1 + opts.minRestSlots;
  const slotOf = new Map<string, number>();
  const lastPlayed = new Map<string, number>();
  const pending = [...matches].sort(comparePriority);
  const placements: Placement[] = [];

  const homeCourts = (m: SchedMatch): number[] => {
    if (m.placementWinner === 1) return [0];
    if (m.groupIndex === null || m.groupCount === 0 || m.groupCount > courts) return [];
    return Array.from({ length: courts }, (_, c) => c).filter((c) => c % m.groupCount === m.groupIndex);
  };

  const limit = matches.length * (gap + 1) + 10;
  for (let s = 0; pending.length > 0 && s < limit; s++) {
    const ready = pending.filter(
      (m) =>
        (m.placementWinner !== 1 || pending.length === 1) && // Finale als letztes Spiel
        m.deps.every((d) => slotOf.has(d) && slotOf.get(d)! <= s - gap) &&
        m.known.every((t) => !lastPlayed.has(t) || lastPlayed.get(t)! <= s - gap),
    );
    if (ready.length === 0) continue;

    const busy = new Set<string>();
    const chosen = new Map<number, SchedMatch>(); // Feld → Spiel
    const taken = new Set<string>();
    const fits = (m: SchedMatch) => !taken.has(m.id) && m.known.every((t) => !busy.has(t));
    const take = (c: number, m: SchedMatch) => {
      chosen.set(c, m);
      taken.add(m.id);
      m.known.forEach((t) => busy.add(t));
    };

    // 1. Spiele auf ihren festen Feldern
    for (let c = 0; c < courts; c++) {
      const m = ready.find((x) => fits(x) && homeCourts(x).includes(c));
      if (m) take(c, m);
    }
    // 2. übrige Felder mit dem nächsten bereiten Spiel füllen
    for (let c = 0; c < courts; c++) {
      if (chosen.has(c)) continue;
      // Spiele mit eigenem festen Feld nur nehmen, wenn ihr Feld schon belegt ist
      const m = ready.find((x) => fits(x) && (homeCourts(x).length === 0 || homeCourts(x).every((h) => chosen.has(h))));
      if (m) take(c, m);
    }

    for (const [c, m] of chosen) {
      slotOf.set(m.id, s);
      m.known.forEach((t) => lastPlayed.set(t, s));
      placements.push({ matchId: m.id, slot: s, court: c, referee: null });
      pending.splice(pending.indexOf(m), 1);
    }
  }

  if (opts.assignReferees) assignReferees(matches, placements);
  placements.sort((a, b) => a.slot - b.slot || a.court - b.court);
  return { placements, unscheduled: pending.map((m) => m.id) };
}

/**
 * Schiedsrichter: nur für Spiele, deren Teams feststehen. Kandidaten sind Teams, die im selben Zeitfenster
 * sicher nicht spielen. Bevorzugt: nicht direkt vor dem eigenen Spiel, aus derselben Gruppe bzw. Phase,
 * bisher seltener eingesetzt.
 */
export function assignReferees(
  matches: SchedMatch[],
  placements: Placement[],
  opts: { keepExisting?: boolean; skip?: Set<string> } = {},
) {
  const byId = new Map(matches.map((m) => [m.id, m]));
  // auch Teams, die nur möglich sind: im Schweizer System hat das spielfreie Team in Runde 1 noch kein festes Spiel
  const teams = [...new Set(matches.flatMap((m) => [...m.known, ...m.possible]))];
  const possibleAt = new Map<number, Set<string>>();
  const knownAt = new Map<number, Set<string>>();
  for (const p of placements) {
    const set = possibleAt.get(p.slot) ?? new Set<string>();
    byId.get(p.matchId)!.possible.forEach((t) => set.add(t));
    possibleAt.set(p.slot, set);
    const k = knownAt.get(p.slot) ?? new Set<string>();
    byId.get(p.matchId)!.known.forEach((t) => k.add(t));
    knownAt.set(p.slot, k);
  }
  const groupTeams = new Map<string, Set<string>>();
  const stageTeams = new Map<string, Set<string>>();
  for (const m of matches) {
    for (const t of m.known) {
      if (m.groupKey) groupTeams.set(m.groupKey, (groupTeams.get(m.groupKey) ?? new Set()).add(t));
      stageTeams.set(m.stageId, (stageTeams.get(m.stageId) ?? new Set()).add(t));
    }
  }

  const refCount = new Map<string, number>();
  const refAt = new Map<number, Set<string>>();
  const sorted = [...placements].sort((a, b) => a.slot - b.slot || a.court - b.court);
  if (opts.keepExisting) {
    for (const p of sorted) {
      if (!p.referee) continue;
      refCount.set(p.referee, (refCount.get(p.referee) ?? 0) + 1);
      refAt.set(p.slot, (refAt.get(p.slot) ?? new Set<string>()).add(p.referee));
    }
  }
  for (const p of sorted) {
    const m = byId.get(p.matchId);
    if (!m) continue;
    if (opts.keepExisting && p.referee) continue;
    if (opts.skip?.has(p.matchId)) continue;
    p.referee = null;
    if (m.known.length < 2) continue;
    const playing = possibleAt.get(p.slot) ?? new Set();
    const next = knownAt.get(p.slot + 1) ?? new Set();
    const maybeNext = possibleAt.get(p.slot + 1) ?? new Set();
    const prev = refAt.get(p.slot - 1) ?? new Set();
    const already = refAt.get(p.slot) ?? new Set<string>();
    let best: { team: string; score: number } | null = null;
    for (const t of teams) {
      if (playing.has(t) || already.has(t)) continue;
      const sameGroup = m.groupKey !== null && groupTeams.get(m.groupKey)?.has(t);
      const sameStage = stageTeams.get(m.stageId)?.has(t);
      const score =
        (next.has(t) ? 1000 : maybeNext.has(t) ? 40 : 0) + // direkt vor dem eigenen Spiel
        (sameGroup ? 0 : sameStage ? 30 : 60) +
        (refCount.get(t) ?? 0) * 25 +
        (prev.has(t) ? 10 : 0); // nicht zweimal hintereinander pfeifen
      if (!best || score < best.score) best = { team: t, score };
    }
    if (best) {
      p.referee = best.team;
      refCount.set(best.team, (refCount.get(best.team) ?? 0) + 1);
      refAt.set(p.slot, already.add(best.team));
    }
  }
}
