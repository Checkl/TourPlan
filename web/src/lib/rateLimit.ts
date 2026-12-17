import "server-only";

// Einfache Drosselung im Speicher (eine App-Instanz): je Schlüssel höchstens `max` Ereignisse im Zeitfenster.
const hits = new Map<string, number[]>();

function recent(key: string, windowMs: number, now: number): number[] {
  const list = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (list.length) hits.set(key, list);
  else hits.delete(key);
  return list;
}

function cleanup(windowMs: number, now: number) {
  // gelegentlich aufräumen, damit die Map nicht wächst
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((ts) => now - ts < windowMs)) hits.delete(k);
}

/** Schon `max` Ereignisse im Zeitfenster? (zählt selbst nicht mit) */
export function isLimited(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  return recent(key, windowMs, now).length >= max;
}

/** Ereignis mitzählen, z. B. einen fehlgeschlagenen Login */
export function recordHit(key: string, windowMs: number, now = Date.now()) {
  hits.set(key, [...recent(key, windowMs, now), now]);
  cleanup(windowMs, now);
}

/** Zähler zurücksetzen, z. B. nach erfolgreichem Login */
export function clearHits(key: string) {
  hits.delete(key);
}

/** Prüfen und mitzählen in einem Schritt (für Anfragen, die immer zählen) */
export function allowRequest(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  if (isLimited(key, max, windowMs, now)) return false;
  recordHit(key, windowMs, now);
  return true;
}

/** IP der Anfrage (hinter dem Reverse Proxy aus X-Forwarded-For) */
export function clientIp(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
