import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { allowRequest } = await import("./rateLimit");

describe("allowRequest", () => {
  it("lässt höchstens max Anfragen im Zeitfenster durch", () => {
    const t0 = 1_000_000;
    expect(allowRequest("a", 2, 1000, t0)).toBe(true);
    expect(allowRequest("a", 2, 1000, t0 + 10)).toBe(true);
    expect(allowRequest("a", 2, 1000, t0 + 20)).toBe(false);
    expect(allowRequest("b", 2, 1000, t0 + 20)).toBe(true); // anderer Schlüssel
  });

  it("gibt nach Ablauf des Zeitfensters wieder frei", () => {
    const t0 = 2_000_000;
    expect(allowRequest("c", 1, 1000, t0)).toBe(true);
    expect(allowRequest("c", 1, 1000, t0 + 500)).toBe(false);
    expect(allowRequest("c", 1, 1000, t0 + 1001)).toBe(true);
  });
});

describe("Fehlversuche", async () => {
  const { isLimited, recordHit, clearHits } = await import("./rateLimit");
  it("sperrt nach max Fehlversuchen und gibt nach clearHits wieder frei", () => {
    const t0 = 3_000_000;
    for (let i = 0; i < 3; i++) {
      expect(isLimited("login:x", 3, 1000, t0 + i)).toBe(false);
      recordHit("login:x", 1000, t0 + i);
    }
    expect(isLimited("login:x", 3, 1000, t0 + 10)).toBe(true);
    expect(isLimited("login:x", 3, 1000, t0 + 1100)).toBe(false); // Zeitfenster vorbei
    recordHit("login:x", 1000, t0 + 1200);
    clearHits("login:x");
    expect(isLimited("login:x", 1, 1000, t0 + 1201)).toBe(false);
  });
});
