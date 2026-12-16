import type { ReactNode } from "react";

// [Text](https://…) bzw. [Text](mailto:…) oder nackte http(s)-Adressen
const TOKEN = /\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?"'])/g;

const linkClass = "font-medium text-brand-700 underline underline-offset-2 hover:no-underline dark:text-brand-400";

function renderLine(line: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const index = m.index ?? 0;
    if (index > last) out.push(line.slice(last, index));
    const href = m[2] ?? m[3];
    const label = m[1] ?? m[3];
    const external = !href.startsWith("mailto:");
    out.push(
      <a
        key={`${keyBase}-${index}`}
        href={href}
        className={linkClass}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {label}
      </a>,
    );
    last = index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

/** Inline-Text mit Links (ohne Absätze), z. B. für Beschriftungen von Checkboxen */
export function InlineLinkedText({ text }: { text: string }) {
  return <>{renderLine(text, "l")}</>;
}

/**
 * Freitext mit Links: Leerzeilen trennen Absätze, einfache Zeilenumbrüche bleiben erhalten.
 * Es wird nie HTML übernommen – nur Text und geprüfte Links.
 */
export function LinkedText({ text, className }: { text: string; className?: string }) {
  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <div className={className}>
      {paragraphs.map((p, i) => (
        <p key={i} className={i > 0 ? "mt-2" : undefined}>
          {p.split("\n").map((line, j) => (
            <span key={j}>
              {j > 0 && <br />}
              {renderLine(line, `${i}-${j}`)}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}
