import "server-only";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { loadResultsContext, matchRows, stageFormats, type MatchRow } from "@/lib/results";

/** Daten für alle Druckansichten (nur Turnierleitung) */
export async function loadPrint(tournamentId: string) {
  await requireTournamentAccess(tournamentId);
  const [ctx, meta] = await Promise.all([
    loadResultsContext(tournamentId),
    db.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      select: { startsAt: true, location: true, printOrganizer: true, printSigner: true, printLogoType: true, certOrientation: true, certBackgroundType: true },
    }),
  ]);
  const rows = matchRows(ctx);
  return {
    ctx,
    rows,
    placed: rows.filter((r) => r.courtId !== null && r.slot !== null),
    formats: stageFormats(ctx),
    meta: { ...meta, hasLogo: meta.printLogoType !== null, hasBackground: meta.certBackgroundType !== null },
  };
}

export type PrintData = Awaited<ReturnType<typeof loadPrint>>;

/** Spiele zeitlich sortiert (Zeitfenster, dann Feldreihenfolge) */
export function bySlot(rows: MatchRow[], courtOrder: Map<string, number>): MatchRow[] {
  return [...rows].sort((a, b) => (a.slot ?? 1e9) - (b.slot ?? 1e9) || (courtOrder.get(a.courtId ?? "") ?? 0) - (courtOrder.get(b.courtId ?? "") ?? 0));
}

/** Basisadresse der App für gedruckte Links (PUBLIC_URL hat Vorrang, sonst aus der Anfrage) */
export async function appOrigin(): Promise<string> {
  const env = process.env.PUBLIC_URL?.replace(/\/+$/, "");
  if (env) return env;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
}

/** "2027-06-12" → "12.06.2027" (Wochentag), für Tagesüberschriften */
export function dayLabel(day: string | null): string {
  if (!day) return "";
  return new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
}

/** "2027-06-12" → "Sa 12.06." */
export function shortDay(day: string | null): string {
  if (!day) return "";
  return new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(",", "");
}

/** Zeilen nach Tag gruppieren (Reihenfolge bleibt) */
export function groupByDay<T extends { day: string | null }>(rows: T[]): { day: string | null; rows: T[] }[] {
  const out: { day: string | null; rows: T[] }[] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    if (last && last.day === r.day) last.rows.push(r);
    else out.push({ day: r.day, rows: [r] });
  }
  return out;
}
