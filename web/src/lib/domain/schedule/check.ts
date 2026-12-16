import { t } from "@/i18n/de";
import type { SchedMatch } from "./model";
import type { Placement } from "./plan";

const C = t.schedule.conflicts;

export type ScheduleIssue = { matchId: string; severity: "error" | "warning"; message: string };

/**
 * Prüft einen (ggf. von Hand geänderten) Spielplan.
 * Fehler: Team doppelt im selben Zeitfenster, Spiel vor einem Spiel, von dem es abhängt,
 * Schiedsrichter spielt gleichzeitig. Warnungen: Mindestpause unterschritten, Schiri direkt vor eigenem Spiel.
 */
export function checkSchedule(
  matches: SchedMatch[],
  placements: Placement[],
  minRestSlots: number,
  teamName: (id: string) => string,
): ScheduleIssue[] {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const at = new Map(placements.map((p) => [p.matchId, p]));
  const issues: ScheduleIssue[] = [];
  const gap = 1 + minRestSlots;

  // Team-Einsätze in Zeitfenstern
  const playsAt = new Map<string, number[]>();
  const possibleAt = new Map<number, Set<string>>();
  const knownAt = new Map<number, Set<string>>();
  for (const p of placements) {
    const m = byId.get(p.matchId);
    if (!m) continue;
    for (const team of m.known) playsAt.set(team, [...(playsAt.get(team) ?? []), p.slot]);
    const k = knownAt.get(p.slot) ?? new Set<string>();
    m.known.forEach((x) => k.add(x));
    knownAt.set(p.slot, k);
    const set = possibleAt.get(p.slot) ?? new Set<string>();
    m.possible.forEach((x) => set.add(x));
    possibleAt.set(p.slot, set);
  }

  for (const p of placements) {
    const m = byId.get(p.matchId);
    if (!m) continue;
    for (const team of m.known) {
      const slots = playsAt.get(team)!;
      if (slots.filter((s) => s === p.slot).length > 1) {
        issues.push({ matchId: m.id, severity: "error", message: C.doubleBooked(teamName(team)) });
      } else if (slots.some((s) => s !== p.slot && Math.abs(s - p.slot) < gap)) {
        issues.push({ matchId: m.id, severity: "warning", message: C.rest(teamName(team)) });
      }
    }
    for (const d of m.deps) {
      const dp = at.get(d);
      if (!dp) issues.push({ matchId: m.id, severity: "error", message: C.depMissing });
      else if (dp.slot >= p.slot) issues.push({ matchId: m.id, severity: "error", message: C.depOrder });
      else if (dp.slot > p.slot - gap) issues.push({ matchId: m.id, severity: "warning", message: C.depRest });
    }
    if (p.referee) {
      if (possibleAt.get(p.slot)?.has(p.referee)) {
        issues.push({ matchId: m.id, severity: "error", message: C.refPlays(teamName(p.referee)) });
      } else if (knownAt.get(p.slot + 1)?.has(p.referee)) {
        issues.push({ matchId: m.id, severity: "warning", message: C.refBefore(teamName(p.referee)) });
      }
      const twice = placements.filter((x) => x.slot === p.slot && x.referee === p.referee).length > 1;
      if (twice) issues.push({ matchId: m.id, severity: "error", message: C.refTwice(teamName(p.referee)) });
    }
  }
  // gleiche Meldung pro Spiel nur einmal
  const seen = new Set<string>();
  return issues.filter((i) => {
    const k = `${i.matchId}|${i.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
