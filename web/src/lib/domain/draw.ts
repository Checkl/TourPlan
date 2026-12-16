/**
 * Auslosung: Teams mit Setzplatz in dessen Reihenfolge, alle anderen zufällig dahinter.
 * Ergebnis: Team-IDs, Index 0 = Setzplatz 1.
 */
export function drawOrder(teams: { id: string; seed: number | null }[], random: () => number = Math.random): string[] {
  const seeded = teams.filter((t) => t.seed !== null).sort((a, b) => a.seed! - b.seed!);
  const rest = teams.filter((t) => t.seed === null).map((t) => t.id);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [...seeded.map((t) => t.id), ...rest];
}

/**
 * Gespeicherte Auslosung mit den aktuell bestätigten Teams abgleichen:
 * abgemeldete Teams fallen heraus, neue Teams werden hinten angehängt.
 */
export function reconcileDraw(stored: string[], confirmedIds: string[]): { order: string[]; stale: boolean } {
  const set = new Set(confirmedIds);
  const kept = stored.filter((id) => set.has(id));
  const added = confirmedIds.filter((id) => !kept.includes(id));
  return { order: [...kept, ...added], stale: kept.length !== stored.length || added.length > 0 };
}
