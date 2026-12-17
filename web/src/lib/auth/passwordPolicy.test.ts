import { describe, expect, it } from "vitest";
import { passwordProblem } from "./passwordPolicy";

describe("passwordProblem", () => {
  it("lehnt häufige und eintönige Passwörter ab", () => {
    expect(passwordProblem("Volleyball")).not.toBeNull();
    expect(passwordProblem("12345678")).not.toBeNull();
    expect(passwordProblem("aaaaaaaaaa")).not.toBeNull();
  });
  it("lehnt Passwörter mit E-Mail-Namen oder Namen ab", () => {
    expect(passwordProblem("mia.muster2027", { email: "mia.muster@example.de" })).not.toBeNull();
    expect(passwordProblem("Mia Muster", { name: "Mia Muster" })).not.toBeNull();
  });
  it("lässt ordentliche Passwörter durch", () => {
    expect(passwordProblem("Baggern-am-Strand-42", { email: "mia@example.de", name: "Mia" })).toBeNull();
  });
});
