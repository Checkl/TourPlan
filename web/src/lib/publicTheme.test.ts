import { describe, expect, it } from "vitest";
import { accentReadable, contrast, isHex, textOnPrimary, themeStyle } from "./publicTheme";

describe("publicTheme", () => {
  it("erkennt gültige Farbwerte", () => {
    expect(isHex("#12a89d")).toBe(true);
    expect(isHex("12a89d")).toBe(false);
    expect(isHex("#fff")).toBe(false);
  });

  it("berechnet Kontraste nach WCAG", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 0);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it("wählt dunkle Schrift auf hellen Hauptfarben", () => {
    expect(textOnPrimary("#7b3fe4")).toBe("light");
    expect(textOnPrimary("#10302e")).toBe("light");
    expect(textOnPrimary("#ffe066")).toBe("dark");
    expect(textOnPrimary("#f8f9fa")).toBe("dark");
  });

  it("lässt nur helle Akzentfarben zu", () => {
    expect(accentReadable("#ffd23f")).toBe(true);
    expect(accentReadable("#ff6b4a")).toBe(true);
    expect(accentReadable("#1f6fd1")).toBe(false);
  });

  it("setzt Variablen nur für abweichende Farben", () => {
    expect(themeStyle(null, null)).toBeUndefined();
    expect(themeStyle("#12a89d", "#ffd23f")).toBeUndefined();
    const s = themeStyle("#7b3fe4", "#ff6b4a") as Record<string, string>;
    expect(s["--color-brand-500"]).toBe("#7b3fe4");
    expect(s["--color-sun"]).toBe("#ff6b4a");
    expect(s["--color-brand-700"]).toContain("color-mix");
  });
});
