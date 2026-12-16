import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InlineLinkedText, LinkedText } from "./LinkedText";
import { plainLabel } from "@/lib/domain/registration";

const html = (text: string) => renderToStaticMarkup(createElement(LinkedText, { text }));
const inline = (text: string) => renderToStaticMarkup(createElement(InlineLinkedText, { text }));

describe("LinkedText", () => {
  it("macht aus [Text](URL) einen Link, der in neuem Tab öffnet", () => {
    const out = inline("Siehe [Datenschutz](https://example.de/ds).");
    expect(out).toContain('<a href="https://example.de/ds"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain(">Datenschutz</a>.");
  });

  it("verlinkt nackte Adressen ohne abschließende Satzzeichen", () => {
    const out = inline("Infos: https://example.de/info. Danke");
    expect(out).toContain('href="https://example.de/info"');
    expect(out).toContain("</a>. Danke");
  });

  it("erlaubt mailto ohne neuen Tab", () => {
    const out = inline("[Mail](mailto:info@example.de)");
    expect(out).toContain('href="mailto:info@example.de"');
    expect(out).not.toContain("_blank");
  });

  it("übernimmt kein HTML und keine javascript:-Links", () => {
    const out = html('<b>x</b> [klick](javascript:alert(1))');
    expect(out).not.toContain("<b>");
    expect(out).not.toContain("<a");
    expect(out).toContain("&lt;b&gt;");
  });

  it("trennt Absätze an Leerzeilen und behält Zeilenumbrüche", () => {
    const out = html("Zeile 1\nZeile 2\n\nAbsatz 2");
    expect(out.match(/<p/g)).toHaveLength(2);
    expect(out).toContain("<br/>");
  });
});

describe("plainLabel", () => {
  it("entfernt die Link-Syntax", () => {
    expect(plainLabel("Ich akzeptiere die [Bedingungen](https://x.de)")).toBe("Ich akzeptiere die Bedingungen");
  });
});
