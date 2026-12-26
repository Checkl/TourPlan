import { describe, expect, it } from "vitest";
import { newPin, pinOutdated, wrongPins } from "./pin";

describe("Bestätigungs-PIN", () => {
  it("hat die eingestellte Länge und behält führende Nullen", () => {
    expect(newPin(4, new Set(), () => 0)).toBe("0000");
    expect(newPin(6, new Set(), () => 7)).toBe("777777");
  });
  it("vermeidet vergebene PINs, bricht bei vollem Vorrat aber nicht ab", () => {
    const digits = [1, 1, 1, 2, 2, 2];
    expect(newPin(3, new Set(["111"]), () => digits.shift()!)).toBe("222");
    expect(newPin(3, new Set(["555"]), () => 5)).toBe("555");
  });
  it("erkennt fehlende PINs und eine geänderte Länge", () => {
    expect(pinOutdated(null, 4)).toBe(true);
    expect(pinOutdated("1234", 6)).toBe(true);
    expect(pinOutdated("1234", 4)).toBe(false);
  });
  it("nennt die Seiten mit falschem PIN", () => {
    const expected = { a: "0123", b: "4567" };
    expect(wrongPins({ a: "0123", b: "45 67" }, expected)).toEqual([]);
    expect(wrongPins({ a: "4567", b: "0123" }, expected)).toEqual(["a", "b"]);
    expect(wrongPins({ a: "123", b: "4567" }, expected)).toEqual(["a"]);
    expect(wrongPins({ a: "0123", b: "" }, expected)).toEqual(["b"]);
  });
});
