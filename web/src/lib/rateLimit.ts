import "server-only";

// Einfache Drosselung im Speicher (eine App-Instanz): je Schlüssel höchstens `max` Anfragen im Zeitfenster.
const hits = new Map<string, number[]>();

export function allowRequest(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  // gelegentlich aufräumen, damit die Map nicht wächst
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((ts) => now - ts < windowMs)) hits.delete(k);
  return true;
}
