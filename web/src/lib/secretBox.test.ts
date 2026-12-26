import { afterEach, describe, expect, it, vi } from "vitest";
import { seal, unseal } from "./secretBox";

const db = (pw: string, host = "db") => vi.stubEnv("DATABASE_URL", `postgresql://u:${pw}@${host}:5432/x`);
afterEach(() => vi.unstubAllEnvs());

describe("secretBox", () => {
  it("verschlüsselt und entschlüsselt, auch nach einem Umzug auf einen anderen Host", () => {
    db("eins");
    const s = seal("geheim ü");
    expect(s).not.toContain("geheim");
    expect(seal("geheim ü")).not.toBe(s);
    db("eins", "localhost");
    expect(unseal(s)).toBe("geheim ü");
  });
  it("liefert null bei anderem Datenbank-Passwort oder veränderten Daten", () => {
    db("eins");
    const s = seal("geheim");
    expect(unseal(s.slice(0, -2) + (s.endsWith("AA") ? "BB" : "AA"))).toBeNull();
    expect(unseal("kaputt")).toBeNull();
    db("zwei");
    expect(unseal(s)).toBeNull();
  });
});
