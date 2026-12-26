import type { ReactNode } from "react";
import { PrintShell } from "@/components/print/PrintShell";
import { requireTournamentAccess } from "@/lib/auth/access";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { appOrigin, bySlot, loadPrint, qrSvg, shortDay, type PrintData } from "@/lib/print";
import { ensureEntryAccess, loadPins, type MatchRow } from "@/lib/results";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const S = t.print.teamSheets;
/** So viele Zeilen passen auf ein halbes Blatt (mit bzw. ohne Hinweistext) */
const MAX_ROWS = { note: 10, plain: 14 };

type Qr = { svg: string; url: string };

/**
 * Infoblatt je Team, zwei pro A4-Seite: Spiele, Schiri-Einsätze, QR-Codes, PIN und Hinweise.
 * Ohne Spielplan rückt der QR-Code zur Turnierseite an dessen Stelle.
 * ?team=<id> für ein einzelnes Team, ?hinweis=… überschreibt den gespeicherten Hinweistext.
 */
export default async function TeamSheetsPage({ params, searchParams }: PageProps<"/print/t/[id]/teams">) {
  const { id } = await params;
  const sp = await searchParams;
  await requireTournamentAccess(id);
  await ensureEntryAccess(id);
  const [data, info, drawn, origin] = await Promise.all([
    loadPrint(id),
    db.tournament.findUniqueOrThrow({ where: { id }, select: { status: true, schedulePublished: true, organizerEmail: true, breakMinutes: true, teamSheetNote: true } }),
    db.team.findMany({ where: { tournamentId: id, players: { some: {} } }, select: { id: true, players: { orderBy: { name: "asc" }, select: { name: true } } } }),
    appOrigin(),
  ]);
  const members = new Map(drawn.map((x) => [x.id, x.players.map((y) => y.name).join(", ")]));
  const { ctx, placed } = data;
  const codes = ctx.tr.resultEntryMode === "CODES";
  const pins = new Map(codes && ctx.tr.confirmWithPin ? (await loadPins(id)).map((x) => [x.id, x.pin]) : []);
  const qr = async (path: string): Promise<Qr> => ({ svg: await qrSvg(origin + path), url: origin.replace(/^https?:\/\//, "") + path });
  const site = await qr(`/t/${ctx.tr.slug}`);
  const teamCodes = codes && ctx.tr.resultCodeType === "TEAM";
  const note = (typeof sp.hinweis === "string" ? sp.hinweis : (info.teamSheetNote ?? "")).trim();
  const courtOrder = new Map(ctx.tr.courts.map((c, i) => [c.id, i]));
  const teams = ctx.tr.teams.filter((x) => !sp.team || typeof sp.team !== "string" || sp.team === x.id);
  const sheets = await Promise.all(
    teams.map(async (team) => ({
      team,
      rows: bySlot(
        placed.filter((r) => r.teamA === team.id || r.teamB === team.id || r.refereeId === team.id),
        courtOrder,
      ),
      entry: teamCodes && team.accessCode ? await qr(`/e/${team.accessCode}`) : null,
    })),
  );
  const hasPlan = placed.length > 0;
  const multiDay = new Set(placed.map((r) => r.day)).size > 1;
  const moreLater = placed.some((r) => !r.teamsKnown);
  const warning = info.status === "DRAFT" ? S.draft : !info.schedulePublished ? S.unpublished : null;

  return (
    <PrintShell title={S.title}>
      {warning && <p className="no-print mb-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">{warning}</p>}
      {sheets.length === 0 && <p>{S.none}</p>}
      <div className="flex flex-col gap-8 print:gap-0">
        {sheets.map(({ team, rows, entry }, i) => (
          <div
            key={team.id}
            className={i % 2 === 1 ? (i < sheets.length - 1 ? "page-break" : "") : "border-b border-dashed border-zinc-400 pb-8 print:mb-[6mm] print:pb-[6mm]"}
          >
            <section className="avoid-break flex h-[126mm] flex-col gap-3 overflow-hidden text-sm">
              <header className="flex items-end justify-between gap-4 border-b-2 border-zinc-900 pb-1">
                <div className="min-w-0">
                  <div className="truncate text-xs text-zinc-600">{ctx.tr.name}</div>
                  <h2 className="truncate text-2xl font-bold">{team.name}</h2>
                  {members.get(team.id) && <div className="line-clamp-2 text-xs">{members.get(team.id)}</div>}
                </div>
                <div className="max-w-[45%] shrink-0 text-right text-xs">
                  {data.meta.startsAt && <div className="font-semibold">{formatDateTime(data.meta.startsAt)}</div>}
                  {data.meta.location && <div>{data.meta.location}</div>}
                </div>
              </header>

              <div className="flex min-h-0 flex-1 gap-[8mm]">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  {hasPlan ? (
                    <>
                      <h3 className="font-semibold">{S.schedule}</h3>
                      <Schedule rows={rows} teamId={team.id} max={note ? MAX_ROWS.note : MAX_ROWS.plain} multiDay={multiDay} />
                      {moreLater && <p className="text-xs text-zinc-600">{S.moreLater}</p>}
                    </>
                  ) : (
                    <QrBlock qr={site} title={S.siteNoPlan} size="size-[36mm]">
                      {S.siteNoPlanHint}
                    </QrBlock>
                  )}
                  {note && (
                    <div className={`border-t border-zinc-300 pt-1.5 ${hasPlan ? "mt-auto" : "mt-2"}`}>
                      <h3 className="text-xs font-semibold">{S.note}</h3>
                      <p className={`text-xs whitespace-pre-line ${hasPlan ? "line-clamp-5" : "line-clamp-[9]"}`}>{note}</p>
                    </div>
                  )}
                  {!hasPlan && <NoteLines />}
                </div>
                {(hasPlan || entry || codes) && (
                  // Turnierseite und Schiri-Code stehen an entgegengesetzten Enden, damit niemand den falschen scannt
                  <div className="flex w-[60mm] shrink-0 flex-col justify-between gap-3">
                    {hasPlan && (
                      <QrBlock qr={site} title={S.site}>
                        {S.siteHint}
                      </QrBlock>
                    )}
                    {pins.get(team.id) && (
                      <div className="rounded border border-zinc-800 px-2 py-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold">{S.pin}</span>
                          <span className="font-mono text-xl font-bold tracking-widest">{pins.get(team.id)}</span>
                        </div>
                        <p className="text-[8pt] leading-tight text-zinc-600">{t.print.pins.explain}</p>
                      </div>
                    )}
                    {entry && (
                      <div className="mt-auto rounded border border-zinc-800 p-2">
                        <QrBlock qr={entry} title={S.entry}>
                          {S.entryHint}
                        </QrBlock>
                      </div>
                    )}
                    {codes && !teamCodes && <p className="mb-auto text-[8pt] leading-tight">{S.courtCode}</p>}
                  </div>
                )}
              </div>

              <footer className="border-t border-zinc-300 pt-1 text-[8pt] text-zinc-600">
                {[S.mode(modeText(data, rows, team.id, info.breakMinutes)), info.organizerEmail && S.contact(info.organizerEmail)].filter(Boolean).join(" · ")}
              </footer>
            </section>
          </div>
        ))}
      </div>
    </PrintShell>
  );
}

function Schedule({ rows, teamId, max, multiDay }: { rows: MatchRow[]; teamId: string; max: number; multiDay: boolean }) {
  if (rows.length === 0) return <p className="text-xs text-zinc-600">{S.noMatches}</p>;
  const shown = rows.length > max ? rows.slice(0, max - 1) : rows;
  return (
    <>
      <table className="w-full table-fixed border-collapse text-xs">
        <tbody>
          {shown.map((r) => {
            const referee = r.teamA !== teamId && r.teamB !== teamId;
            return (
              <tr key={r.dbId} className="border-b border-zinc-300">
                <td className={`${multiDay ? "w-[23mm]" : "w-[11mm]"} py-0.5 font-semibold tabular-nums`}>{[multiDay ? shortDay(r.day) : null, r.time].filter(Boolean).join(" ")}</td>
                <td className="w-[17mm] truncate py-0.5 pr-1">{r.court}</td>
                <td className={`truncate py-0.5 ${referee ? "text-zinc-600 italic" : "font-medium"}`}>
                  {referee ? S.referee(r.a, r.b) : S.versus(r.teamA === teamId ? r.b : r.a)}
                </td>
                <td className="w-[20mm] truncate py-0.5 pl-1 text-right text-zinc-600">{r.title}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {shown.length < rows.length && <p className="text-xs font-medium">{S.moreRows(rows.length - shown.length)}</p>}
    </>
  );
}

/** QR-Code mit Titel, Erklärung und Adresse daneben */
function QrBlock({ qr, title, size = "size-[26mm]", children }: { qr: Qr; title: string; size?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 gap-[3mm]">
      <div className={`${size} shrink-0`} dangerouslySetInnerHTML={{ __html: qr.svg }} />
      <div className="flex min-w-0 flex-col gap-1">
        <div className="text-sm leading-tight font-semibold">{title}</div>
        <p className="text-[8pt] leading-tight text-zinc-600">{children}</p>
        <div className="font-mono text-[7pt] leading-tight break-all">{qr.url}</div>
      </div>
    </div>
  );
}

/** Linien zum Mitschreiben, füllen den freien Platz ohne Spielplan */
function NoteLines() {
  return (
    <div className="mt-2 flex min-h-0 flex-1 flex-col">
      <h3 className="text-xs font-semibold">{S.ownNotes}</h3>
      <div className="min-h-0 flex-1 overflow-hidden">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="h-[7mm] border-b border-zinc-300" />
        ))}
      </div>
    </div>
  );
}

/** Spielmodus der eigenen Spiele; je Phase, wenn sie sich unterscheiden */
function modeText({ ctx }: PrintData, rows: MatchRow[], teamId: string, breakMinutes: number): string {
  const own = new Set(rows.filter((r) => r.teamA === teamId || r.teamB === teamId).map((r) => r.stageId));
  // ohne eingeplante Spiele: Modus aller Phasen
  const stages = ctx.stages.filter((s) => own.size === 0 || own.has(s.id));
  const w = t.wizard;
  const parts = stages.map((s) => {
    const f = ctx.formats.get(s.id)!;
    return { name: s.name, text: f.type === "TIMED" ? `${w.formatTimed}, ${w.timedSummary(f.minutes, breakMinutes)}` : w.setsSummary(f) };
  });
  if (new Set(parts.map((p) => p.text)).size <= 1) return parts[0]?.text ?? "";
  return parts.map((p) => `${p.name}: ${p.text}`).join("; ");
}
