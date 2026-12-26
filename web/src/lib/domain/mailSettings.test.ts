import { describe, expect, it } from "vitest";
import { keepsPassword, mailSettingsSchema } from "./mailSettings";

const ok = { host: "smtp.example.de", port: "587", user: "u", password: "", fromName: "Verein", fromAddress: " a@example.de " };

describe("mailSettingsSchema", () => {
  it("übernimmt gültige Angaben", () => {
    expect(mailSettingsSchema.parse(ok)).toMatchObject({ port: 587, fromAddress: "a@example.de" });
  });
  it.each([
    ["host", ""],
    ["host", "https://smtp.example.de"],
    ["port", "0"],
    ["port", "70000"],
    ["port", "abc"],
    ["fromAddress", "kein"],
    ["fromName", "A\r\nBcc: x@example.de"],
  ])("lehnt %s = %j ab", (k, v) => {
    expect(mailSettingsSchema.safeParse({ ...ok, [k]: v }).success).toBe(false);
  });
});

describe("keepsPassword", () => {
  const saved = { host: "smtp.example.de", port: 587, user: "u" };
  it("nur bei gleichem Server, Port und Benutzer", () => {
    expect(keepsPassword(saved, { host: "SMTP.example.de", port: 587, user: "u" })).toBe(true);
    expect(keepsPassword(saved, { host: "boese.example", port: 587, user: "u" })).toBe(false);
    expect(keepsPassword(saved, { host: "smtp.example.de", port: 25, user: "u" })).toBe(false);
    expect(keepsPassword(saved, { host: "smtp.example.de", port: 587, user: "x" })).toBe(false);
  });
});
