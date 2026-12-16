import { z } from "zod";
import { localDateTime } from "@/lib/domain/settings";

// Alle Zeiten hier sind Ortszeiten des Turniers ("YYYY-MM-DDTHH:mm"). Gerechnet wird in Minuten,
// unabhängig von Zeitzonen; umgerechnet wird erst beim Speichern.

const clock = z.string().regex(/^\d{2}:\d{2}$/);

export const scheduleConfigSchema = z.object({
  // Spieltage: Beginn und optionales Ende (Uhrzeit am selben Tag)
  days: z.array(z.object({ start: localDateTime, end: clock.nullable() })).max(14).default([]),
  // Feste Pausen, in denen auf keinem Feld gespielt wird
  pauses: z.array(z.object({ start: localDateTime, end: localDateTime })).max(20).default([]),
});
export type ScheduleConfig = z.infer<typeof scheduleConfigSchema>;

export function parseScheduleConfig(raw: unknown): ScheduleConfig {
  const r = scheduleConfigSchema.safeParse(raw ?? {});
  return r.success ? r.data : { days: [], pauses: [] };
}

/** "YYYY-MM-DDTHH:mm" → Minuten seit 1970 (als wäre es UTC) */
export function toMinutes(local: string): number {
  const [d, time] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return Date.UTC(y, m - 1, day, h, min) / 60000;
}

export function fromMinutes(minutes: number): string {
  return new Date(minutes * 60000).toISOString().slice(0, 16);
}

export type TimeSettings = { slotMinutes: number; breakMinutes: number; config: ScheduleConfig };

/**
 * Startzeiten der ersten `count` Zeitfenster.
 * Zeitfenster überspringen Pausen; reicht ein Tag nicht, geht es am nächsten Spieltag weiter.
 * `overflow`: der Plan reicht über das Ende des letzten Spieltags hinaus.
 */
export function slotStarts(count: number, s: TimeSettings): { starts: string[]; overflow: boolean } {
  const days = [...s.config.days].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  if (days.length === 0 || count === 0) return { starts: [], overflow: false };
  const pauses = s.config.pauses.map((p) => ({ from: toMinutes(p.start), to: toMinutes(p.end) })).filter((p) => p.to > p.from);
  const dayEnd = (i: number) => {
    const d = days[i];
    return d.end ? toMinutes(`${d.start.slice(0, 10)}T${d.end}`) : Infinity;
  };

  const starts: string[] = [];
  let overflow = false;
  let day = 0;
  let t = toMinutes(days[0].start);
  let guard = 0;
  while (starts.length < count && guard++ < 100_000) {
    const end = t + s.slotMinutes;
    const pause = pauses.find((p) => t < p.to && end > p.from);
    if (pause) {
      t = pause.to;
      continue;
    }
    if (end > dayEnd(day)) {
      if (day + 1 < days.length) {
        day++;
        t = Math.max(t, toMinutes(days[day].start));
        continue;
      }
      overflow = true;
    }
    starts.push(fromMinutes(t));
    t = end + s.breakMinutes;
  }
  return { starts, overflow };
}
