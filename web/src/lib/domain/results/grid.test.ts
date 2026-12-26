import { describe, expect, it } from "vitest";
import { resultGrid } from "./grid";

const courts = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `F${i + 1}` }));
const match = (slot: number | null, court: number | null, done = false) => ({ slot, courtId: court ? `F${court}` : null, time: slot === null ? null : `1${slot}:00`, day: "2027-05-01", done });
const ids = (rows: { lines: ({ courtId: string | null } | null)[][] }[]) => rows.map((r) => r.lines.map((l) => l.map((m) => m?.courtId ?? null)));

describe("Tabelle zum Eintragen", () => {
  it("bis 6 Felder: eine Zeile je Zeitfenster, Lücken bleiben leer", () => {
    const g = resultGrid([match(1, 2), match(0, 1), match(0, 6)], courts(6));
    expect(g.columns).toHaveLength(6);
    expect(g.rows.map((r) => r.time)).toEqual(["10:00", "11:00"]);
    expect(ids(g.rows)).toEqual([[["F1", null, null, null, null, "F6"]], [[null, "F2", null, null, null, null]]]);
  });
  it("ab 7 Feldern: zwei Zeilen je Zeitfenster", () => {
    const g = resultGrid(courts(7).map((_, i) => match(0, i + 1)), courts(7));
    expect(g.columns.map((c) => c.map((x) => x.id))).toEqual([["F1", "F5"], ["F2", "F6"], ["F3", "F7"], ["F4"]]);
    expect(ids(g.rows)).toEqual([[["F1", "F2", "F3", "F4"], ["F5", "F6", "F7", null]]]);
  });
  it("Filter: Zeilen ohne sichtbares Spiel fallen weg", () => {
    const g = resultGrid([match(0, 1, true), match(1, 1, true), match(1, 2)], courts(2), (m) => !m.done);
    expect(ids(g.rows)).toEqual([[[null, "F2"]]]);
  });
  it("Spiele ohne Zeit oder Feld stehen gesondert", () => {
    const g = resultGrid([match(null, null), match(0, 9)], courts(2));
    expect(g.rows).toEqual([]);
    expect(g.unplaced).toHaveLength(2);
    expect(resultGrid([match(0, 1)], []).unplaced).toHaveLength(1);
  });
});
