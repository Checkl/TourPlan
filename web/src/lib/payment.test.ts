import { describe, expect, it } from "vitest";
import { epcPayload, formatEuro, formatIban, isValidBic, isValidIban, parseEuro, onlineActive, paymentActive, paymentReference, parseAccount, resolveAccount, transferActive } from "./payment";

describe("payment", () => {
  it("prüft IBANs mit Prüfsumme", () => {
    expect(isValidIban("DE89 3704 0044 0532 0130 00")).toBe(true);
    expect(isValidIban("de89370400440532013000")).toBe(true);
    expect(isValidIban("DE89 3704 0044 0532 0130 01")).toBe(false);
    expect(isValidIban("AT61 1904 3002 3457 3201")).toBe(true);
    expect(isValidIban("Hallo")).toBe(false);
  });

  it("formatiert IBAN und Betrag", () => {
    expect(formatIban("de89370400440532013000")).toBe("DE89 3704 0044 0532 0130 00");
    expect(formatEuro(2050).replace(/\s/g, " ")).toBe("20,50 €");
  });

  it("liest Beträge", () => {
    expect(parseEuro("20")).toBe(2000);
    expect(parseEuro("20,5 €")).toBe(2050);
    expect(parseEuro("12.99")).toBe(1299);
    expect(parseEuro("")).toBeNull();
    expect(parseEuro("zwanzig")).toBeNaN();
  });

  it("prüft BICs", () => {
    expect(isValidBic("COBADEFFXXX")).toBe(true);
    expect(isValidBic("COBADEFF")).toBe(true);
    expect(isValidBic("COBA")).toBe(false);
  });

  it("baut einen SEPA-tauglichen Verwendungszweck", () => {
    expect(paymentReference("beach-cup-2027", "Die Bäggerbienen & Co!")).toBe("BEACH-CUP-2027 Die Baeggerbienen Co");
    expect(paymentReference("x", "a".repeat(200))).toHaveLength(140);
  });

  it("baut den GiroCode-Inhalt", () => {
    expect(epcPayload({ holder: "SV Müller e.V.", iban: "de89 3704 0044 0532 0130 00", cents: 2000, reference: "BC Team" })).toBe(
      "BCD\n002\n1\nSCT\n\nSV Mueller e.V.\nDE89370400440532013000\nEUR20.00\n\n\nBC Team",
    );
  });

  it("setzt die zentrale oder die eigene Bankverbindung ein", () => {
    const own = { paymentHolder: "Eigen", paymentIban: "DE89370400440532013000", paymentBic: "COBADEFFXXX" };
    const central = { paymentHolder: "Verein", paymentIban: "DE02120300000000202051", paymentBic: null };
    expect(resolveAccount({ ...own, paymentOwnAccount: true }, central)).toMatchObject(own);
    // auch die BIC darf nicht vom eigenen Konto übrig bleiben
    expect(resolveAccount({ ...own, paymentOwnAccount: false }, central)).toMatchObject(central);
    expect(resolveAccount({ ...own, paymentOwnAccount: false }, null)).toMatchObject({ paymentHolder: null, paymentIban: null, paymentBic: null });
  });

  it("prüft eingegebene Bankverbindungen", () => {
    const ok = { holder: " Verein ", iban: "de89 3704 0044 0532 0130 00", bic: "" };
    expect(parseAccount(ok, true)).toEqual({ account: { paymentHolder: "Verein", paymentIban: "DE89370400440532013000", paymentBic: null } });
    expect(parseAccount({ ...ok, holder: "" }, true)).toEqual({ error: "holder" });
    expect(parseAccount({ ...ok, iban: "DE00" }, false)).toEqual({ error: "iban" });
    expect(parseAccount({ ...ok, bic: "x" }, true)).toEqual({ error: "bic" });
    expect(parseAccount({ holder: "", iban: "", bic: "" }, false)).toMatchObject({ account: { paymentIban: null } });
  });

  it("erkennt, ob Startgeld eingerichtet ist", () => {
    const base = { accountResolved: true as const, paymentMode: "TRANSFER" as const, entryFeeCents: 2000, paymentHolder: "Verein", paymentIban: "DE89370400440532013000", paymentBic: null, paymentNote: null };
    expect(paymentActive(base)).toBe(true);
    expect(paymentActive({ ...base, entryFeeCents: 0 })).toBe(false);
    expect(paymentActive({ ...base, paymentIban: null })).toBe(false);
    const online = { ...base, paymentMode: "ONLINE" as const, paymentHolder: null, paymentIban: null };
    expect(paymentActive(online)).toBe(true);
    expect(onlineActive(online)).toBe(true);
    expect(transferActive({ ...base, paymentMode: "ONLINE" })).toBe(false);
    expect(onlineActive({ ...online, entryFeeCents: null })).toBe(false);
  });
});
