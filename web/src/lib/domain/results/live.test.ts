import { describe, expect, it } from "vitest";
import { applyLiveOp, liveSummary, liveToResult, newLiveState, type LiveOp } from "./live";

const run = (ops: LiveOp[], max = 3) => ops.reduce((s, op) => applyLiveOp(s, op, max), newLiveState());
const pts = (side: "a" | "b", n: number): LiveOp[] => Array.from({ length: n }, () => ({ type: "point", side, delta: 1 }));

describe("Live-Zählung", () => {
  it("zählt Punkte und beginnt neue Sätze", () => {
    const s = run([...pts("a", 21), ...pts("b", 15), { type: "nextSet" }, ...pts("b", 3)]);
    expect(s.sets).toEqual([
      { a: 21, b: 15 },
      { a: 0, b: 3 },
    ]);
    expect(liveSummary(s.sets)).toMatchObject({ wonA: 1, wonB: 0, current: { a: 0, b: 3 }, setNo: 2 });
    expect(s.version).toBe(40);
  });
  it("kein neuer Satz bei Gleichstand oder über der Höchstzahl", () => {
    expect(run([{ type: "nextSet" }]).sets).toHaveLength(1);
    const s = run([...pts("a", 2), { type: "nextSet" }, ...pts("a", 2), { type: "nextSet" }], 2);
    expect(s.sets).toHaveLength(2);
  });
  it("keine negativen Punkte, Rückgängig stellt den vorigen Stand her", () => {
    expect(run([{ type: "point", side: "a", delta: -1 }]).sets[0].a).toBe(0);
    const s = run([...pts("a", 2), { type: "nextSet" }, { type: "undo" }, { type: "undo" }]);
    expect(s.sets).toEqual([{ a: 1, b: 0 }]);
  });
  it("leerer laufender Satz fällt bei der Übernahme weg", () => {
    expect(liveToResult([{ a: 21, b: 10 }, { a: 0, b: 0 }])).toEqual([{ a: 21, b: 10 }]);
    expect(liveToResult([{ a: 0, b: 0 }])).toEqual([{ a: 0, b: 0 }]);
  });
});
