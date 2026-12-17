import { describe, expect, it } from "vitest";
import { DEFAULT_MAIL_TEXTS, compactMailTexts, fillPlaceholders, parseMailTexts, resolveMailText, toParagraphs } from "./teamMailTexts";

const vars = { name: "Mia", team: "Bienen", turnier: "Beach Cup", platz: "2", datum: "12.06.2027", ort: "Strand" };

describe("teamMailTexts", () => {
  it("ersetzt Platzhalter ohne Rücksicht auf Groß-/Kleinschreibung und lässt Unbekanntes stehen", () => {
    expect(fillPlaceholders("Hallo {name}, {TEAM} bei {Turnier} {foo}", vars)).toBe("Hallo Mia, Bienen bei Beach Cup {foo}");
  });

  it("nimmt den Standard, wenn nichts oder nur Leerzeichen gespeichert ist", () => {
    expect(resolveMailText({}, "confirmed")).toEqual(DEFAULT_MAIL_TEXTS.confirmed);
    expect(resolveMailText({ confirmed: { subject: "  ", body: "Eigener Text" } }, "confirmed")).toEqual({
      subject: DEFAULT_MAIL_TEXTS.confirmed.subject,
      body: "Eigener Text",
    });
  });

  it("speichert nur Abweichungen vom Standard", () => {
    const d = DEFAULT_MAIL_TEXTS;
    expect(compactMailTexts({ confirmed: { ...d.confirmed }, waitlist: { subject: d.waitlist.subject, body: "Neu" } })).toEqual({
      waitlist: { body: "Neu" },
    });
  });

  it("ignoriert ungültige gespeicherte Daten", () => {
    expect(parseMailTexts({ confirmed: { subject: 5 } })).toEqual({});
    expect(parseMailTexts(null)).toEqual({});
  });

  it("teilt den Text an Leerzeilen in Absätze", () => {
    expect(toParagraphs("Hallo,\r\n\r\nZeile 1\nZeile 2\n\n\n")).toEqual(["Hallo,", "Zeile 1\nZeile 2"]);
  });
});
