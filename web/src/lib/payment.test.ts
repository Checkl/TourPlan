import { describe, expect, it } from "vitest";
import { epcPayload, formatEuro, formatIban, isValidBic, isValidIban, parseEuro, onlineActive, paymentActive, paymentReference, transferActive } from "./payment";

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

  it("erkennt, ob Startgeld eingerichtet ist", () => {
    const base = { paymentMode: "TRANSFER" as const, entryFeeCents: 2000, paymentHolder: "Verein", paymentIban: "DE89370400440532013000", paymentBic: null, paymentNote: null };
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
