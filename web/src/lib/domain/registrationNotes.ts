// Hinweise vor dem Absenden: appweiter Standard (Verwaltung) und eigener Text je Turnier

export const NOTES_MODES = ["DEFAULT", "EXTEND", "REPLACE"] as const;
export type NotesMode = (typeof NOTES_MODES)[number];

export const NOTES_MAX = 4000;

/** Text, der im Anmeldeformular erscheint (null = kein Hinweis). Der eigene Text steht beim Ergänzen unter dem Standard. */
export function effectiveNotes(mode: NotesMode, standard: string | null, own: string | null): string | null {
  const parts = mode === "DEFAULT" ? [standard] : mode === "REPLACE" ? [own] : [standard, own];
  return parts.map((p) => p?.trim()).filter(Boolean).join("\n\n") || null;
}
