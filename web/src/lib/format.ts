// Alle Zeiten werden in der Zeitzone des Veranstaltungsorts angezeigt
export const APP_TIMEZONE = process.env.NEXT_PUBLIC_TIMEZONE ?? "Europe/Berlin";

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: APP_TIMEZONE,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(d));
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return new Intl.DateTimeFormat("de-DE", { timeZone: APP_TIMEZONE, dateStyle: "medium" }).format(new Date(d));
}

/** URL-Kürzel aus einem Namen, z. B. "Beach Cup 2027" → "beach-cup-2027" */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
}
