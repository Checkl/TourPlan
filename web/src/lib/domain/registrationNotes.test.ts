import { describe, expect, it } from "vitest";
import { effectiveNotes } from "./registrationNotes";

describe("effectiveNotes", () => {
  it("übernimmt nur den Standard, auch wenn noch ein eigener Text gespeichert ist", () => {
    expect(effectiveNotes("DEFAULT", "Standard", "Eigen")).toBe("Standard");
    expect(effectiveNotes("DEFAULT", null, "Eigen")).toBeNull();
  });
  it("hängt den eigenen Text als neuen Absatz an", () => {
    expect(effectiveNotes("EXTEND", "Standard\n", " Eigen")).toBe("Standard\n\nEigen");
    expect(effectiveNotes("EXTEND", "Standard", null)).toBe("Standard");
    expect(effectiveNotes("EXTEND", null, "Eigen")).toBe("Eigen");
  });
  it("ersetzt den Standard; ein leerer eigener Text blendet den Hinweis aus", () => {
    expect(effectiveNotes("REPLACE", "Standard", "Eigen")).toBe("Eigen");
    expect(effectiveNotes("REPLACE", "Standard", "  ")).toBeNull();
  });
});
