import { t } from "@/i18n/de";
import type { MatchFormat } from "@/lib/domain/settings";

const R = t.results.validation;

export type SetInput = { a: number; b: number };

export type Evaluation = {
  winner: "A" | "B" | null; // null = unentschieden
  setsA: number;
  setsB: number;
  ballsA: number;
  ballsB: number;
  /** Ergebnis kann so nicht gespeichert werden */
  errors: string[];
  /** Ergebnis ist ungewöhnlich (passt nicht zu den Regeln), darf aber gespeichert werden */
  warnings: string[];
};

/** Wie viele Satzzeilen das Eingabeformular anfangs zeigt */
export function initialSetCount(format: MatchFormat): number {
  if (format.type === "TIMED") return 1;
  return format.mode === "FIXED" ? format.sets : Math.floor(format.sets / 2) + 1;
}

/** Höchstzahl an Sätzen (für das Formular) */
export function maxSetCount(format: MatchFormat, knockout: boolean): number {
  if (format.type === "TIMED") return 1;
  return format.mode === "FIXED" && knockout ? format.sets + 1 : format.sets;
}

/**
 * Ergebnis eines Spiels prüfen und auswerten.
 * knockout: im K.-o. braucht jedes Spiel einen Sieger (bei festen Sätzen ggf. Entscheidungssatz).
 */
export function evaluateResult(format: MatchFormat, sets: SetInput[], knockout: boolean): Evaluation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const ballsA = sets.reduce((s, x) => s + x.a, 0);
  const ballsB = sets.reduce((s, x) => s + x.b, 0);
  const base = { ballsA, ballsB, errors, warnings };

  if (sets.length === 0) return { ...base, winner: null, setsA: 0, setsB: 0, errors: [R.empty] };
  if (sets.some((x) => !Number.isInteger(x.a) || !Number.isInteger(x.b) || x.a < 0 || x.b < 0 || x.a > 999 || x.b > 999)) {
    return { ...base, winner: null, setsA: 0, setsB: 0, errors: [R.invalidNumber] };
  }

  if (format.type === "TIMED") {
    if (sets.length !== 1) errors.push(R.timedOneScore);
    const [s] = sets;
    const winner = s.a > s.b ? "A" : s.b > s.a ? "B" : null;
    if (knockout && winner === null) errors.push(R.knockoutNeedsWinner);
    return { ...base, winner, setsA: winner === "A" ? 1 : 0, setsB: winner === "B" ? 1 : 0 };
  }

  sets.forEach((s, i) => {
    if (s.a === s.b) errors.push(R.setTied(i + 1));
  });
  let setsA = 0;
  let setsB = 0;
  const need = Math.floor(format.sets / 2) + 1;
  sets.forEach((s, i) => {
    if (format.mode === "BEST_OF" && (setsA >= need || setsB >= need)) errors.push(R.alreadyDecided(i + 1));
    if (s.a > s.b) setsA++;
    else if (s.b > s.a) setsB++;
  });

  if (format.mode === "FIXED") {
    const tiedAfterRegular =
      sets.length >= format.sets &&
      sets.slice(0, format.sets).filter((s) => s.a > s.b).length === sets.slice(0, format.sets).filter((s) => s.b > s.a).length;
    const expected = knockout && tiedAfterRegular ? format.sets + 1 : format.sets;
    if (sets.length < expected) errors.push(knockout && tiedAfterRegular ? R.decidingSetMissing : R.setsMissing(expected));
    if (sets.length > expected) errors.push(R.tooManySets(expected));
  } else if (setsA < need && setsB < need) {
    errors.push(R.noWinnerYet(need));
  }

  const winner = setsA > setsB ? "A" : setsB > setsA ? "B" : null;
  if (knockout && winner === null && errors.length === 0) errors.push(R.knockoutNeedsWinner);

  // Punkte je Satz gegen die Regeln prüfen (nur Hinweis)
  sets.forEach((s, i) => {
    if (s.a === s.b) return;
    // Entscheidungssatz: bei festen Sätzen der zusätzliche Satz im K.-o., bei "Best of" der letztmögliche Satz
    const deciding = format.mode === "FIXED" ? i === format.sets : i === format.sets - 1;
    const target = deciding && format.decidingSetPoints ? format.decidingSetPoints : format.pointsPerSet;
    const w = Math.max(s.a, s.b);
    const l = Math.min(s.a, s.b);
    const ok = format.winByTwo
      ? (w === target && w - l >= 2) || (w > target && w - l === 2) || (format.pointCap !== null && w === format.pointCap && w - l >= 1)
      : w === target;
    if (!ok) warnings.push(R.unusualSet(i + 1, `${s.a}:${s.b}`, target, format.winByTwo));
  });

  return { ...base, winner, setsA, setsB };
}

/** Kurzform eines Ergebnisses, z. B. "2:0 (21:15, 21:18)" bzw. "18:15" bei Zeitspielen */
export function formatResult(format: MatchFormat, sets: SetInput[]): string {
  if (sets.length === 0) return "";
  if (format.type === "TIMED") return `${sets[0].a}:${sets[0].b}`;
  const a = sets.filter((s) => s.a > s.b).length;
  const b = sets.filter((s) => s.b > s.a).length;
  return `${a}:${b} (${sets.map((s) => `${s.a}:${s.b}`).join(", ")})`;
}
