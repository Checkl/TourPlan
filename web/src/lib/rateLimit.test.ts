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
