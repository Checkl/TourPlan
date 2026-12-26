// Ergebnisse eintragen als Tabelle: Felder als Spalten, Zeitfenster als Zeilen

/** Bis zu so vielen Feldern passt ein Zeitfenster in eine Zeile, darüber wird es auf zwei verteilt */
export const MAX_COURTS_PER_ROW = 6;

type GridMatch = { slot: number | null; courtId: string | null; time: string | null; day: string | null };
export type GridRow<M> = { slot: number; time: string | null; day: string | null; lines: (M | null)[][] };
export type ResultGrid<C, M> = {
  /** Felder je Spalte (zwei, wenn ein Zeitfenster zwei Zeilen hat) */
  columns: C[][];
  rows: GridRow<M>[];
  /** Spiele ohne Zeit oder Feld */
  unplaced: M[];
};

/** Zeilen ohne sichtbares Spiel fallen weg, ein gefiltertes Spiel hinterlässt eine leere Zelle */
export function resultGrid<C extends { id: string }, M extends GridMatch>(matches: M[], courts: C[], visible: (m: M) => boolean = () => true): ResultGrid<C, M> {
  const perLine = courts.length > MAX_COURTS_PER_ROW ? Math.ceil(courts.length / 2) : Math.max(1, courts.length);
  const lines = Array.from({ length: Math.ceil(courts.length / perLine) }, (_, i) => courts.slice(i * perLine, (i + 1) * perLine));
  const columns = Array.from({ length: courts.length ? perLine : 0 }, (_, c) => lines.flatMap((l) => (l[c] ? [l[c]] : [])));

  const known = new Set(courts.map((c) => c.id));
  const isPlaced = (m: M) => m.slot !== null && m.courtId !== null && known.has(m.courtId);
  const shown = matches.filter(visible);
  const placed = shown.filter(isPlaced);
  const rows = [...new Set(placed.map((m) => m.slot!))]
    .sort((a, b) => a - b)
    .map((slot) => {
      const own = placed.filter((m) => m.slot === slot);
      const cells = lines
        .map((l) => Array.from({ length: perLine }, (_, c) => own.find((m) => m.courtId === l[c]?.id) ?? null))
        .filter((l) => l.some(Boolean));
      return { slot, time: own[0].time, day: own[0].day, lines: cells };
    });
  return { columns, rows, unplaced: shown.filter((m) => !isPlaced(m)) };
}
