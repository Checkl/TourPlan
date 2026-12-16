// Umrechnung zwischen "YYYY-MM-DDTHH:mm" (Ortszeit des Turniers, wie <input type="datetime-local">)
// und echten Zeitpunkten – unabhängig von der Zeitzone des Servers.
import { APP_TIMEZONE } from "./format";

export const LOCAL_INPUT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function partsInZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute"), s: get("second") };
}

/** Abweichung der Zone von UTC zum Zeitpunkt date, in Millisekunden */
function zoneOffset(date: Date, timeZone: string) {
  const p = partsInZone(date, timeZone);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

export function localInputToDate(value: string, timeZone = APP_TIMEZONE): Date {
  if (!LOCAL_INPUT_RE.test(value)) throw new Error(`Ungültige Zeitangabe: ${value}`);
  const [datePart, timePart] = value.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [h, min] = timePart.split(":").map(Number);
  const asUtc = Date.UTC(y, m - 1, d, h, min);
  // zweimal korrigieren, damit Sommer-/Winterzeitwechsel stimmen
  let ts = asUtc - zoneOffset(new Date(asUtc), timeZone);
  ts = asUtc - zoneOffset(new Date(ts), timeZone);
  return new Date(ts);
}

export function dateToLocalInput(date: Date | null | undefined, timeZone = APP_TIMEZONE): string {
  if (!date) return "";
  const p = partsInZone(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}
