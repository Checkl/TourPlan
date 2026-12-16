import { z } from "zod";

/** Live-Zählung eines Spiels: alle Sätze, der letzte ist der laufende */
export type LiveSet = { a: number; b: number };
export type LiveState = { sets: LiveSet[]; history: LiveSet[][]; version: number };
export type LiveOp = { type: "point"; side: "a" | "b"; delta: 1 | -1 } | { type: "nextSet" } | { type: "undo" };

const setSchema = z.object({ a: z.number().int().min(0).max(999), b: z.number().int().min(0).max(999) });
export const liveStateSchema = z.object({ sets: z.array(setSchema).min(1).max(9), history: z.array(z.array(setSchema)).max(200), version: z.number().int() });

export const newLiveState = (): LiveState => ({ sets: [{ a: 0, b: 0 }], history: [], version: 0 });

export function parseLive(raw: unknown): LiveState | null {
  const p = liveStateSchema.safeParse(raw);
  return p.success ? p.data : null;
}

const HISTORY = 200;

/** Eine Zähl-Aktion anwenden; ungültige Aktionen lassen den Stand unverändert */
export function applyLiveOp(state: LiveState, op: LiveOp, maxSets: number): LiveState {
  const sets = state.sets.map((s) => ({ ...s }));
  const cur = sets[sets.length - 1];
  if (op.type === "undo") {
    if (state.history.length === 0) return state;
    return { sets: state.history[state.history.length - 1], history: state.history.slice(0, -1), version: state.version + 1 };
  }
  if (op.type === "point") {
    const next = cur[op.side] + op.delta;
    if (next < 0 || next > 999) return state;
    cur[op.side] = next;
  } else {
    // neuer Satz nur, wenn der laufende entschieden ist und noch Sätze möglich sind
    if (cur.a === cur.b || sets.length >= maxSets) return state;
    sets.push({ a: 0, b: 0 });
  }
  return { sets, history: [...state.history, state.sets].slice(-HISTORY), version: state.version + 1 };
}

/** Sätze für die Ergebnis-Übernahme: ein noch leerer laufender Satz entfällt */
export const liveToResult = (sets: LiveSet[]): LiveSet[] => {
  const last = sets[sets.length - 1];
  return sets.length > 1 && last.a === 0 && last.b === 0 ? sets.slice(0, -1) : sets;
};

/** Gewonnene Sätze der abgeschlossenen Sätze und der laufende Satz */
export function liveSummary(sets: LiveSet[]): { wonA: number; wonB: number; current: LiveSet; setNo: number } {
  const done = sets.slice(0, -1);
  return {
    wonA: done.filter((s) => s.a > s.b).length,
    wonB: done.filter((s) => s.b > s.a).length,
    current: sets[sets.length - 1] ?? { a: 0, b: 0 },
    setNo: sets.length,
  };
}
