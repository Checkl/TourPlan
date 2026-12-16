import { Fragment } from "react";
import { PrintHeader, PrintShell } from "@/components/print/PrintShell";
import { StandingsTable } from "@/components/StandingsTable";
import { bySlot, dayLabel, groupByDay, loadPrint } from "@/lib/print";
import { standingsView } from "@/lib/results";
import { formatDateTime } from "@/lib/format";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const P = t.print;
const C = P.columns;

/** Gesamtspielplan mit Ergebnissen, danach alle Tabellen */
export default async function FullSchedulePage({ params }: PageProps<"/print/t/[id]/spielplan">) {
  const { id } = await params;
  const { ctx, placed } = await loadPrint(id);
  const courtOrder = new Map(ctx.tr.courts.map((c, i) => [c.id, i]));
  const rows = bySlot(placed, courtOrder);
  const days = groupByDay(rows);
  const tables = standingsView(ctx).filter((s) => s.groups.length > 0 || s.ranking);

  return (
    <PrintShell title={P.schedule.title}>
      <PrintHeader tournament={ctx.tr.name} title={t.tournament.tabs.schedule} sub={P.schedule.printedAt(formatDateTime(new Date()))} />
      {rows.length === 0 && <p>{P.noSchedule}</p>}
      {rows.length > 0 && (
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-zinc-900 text-left">
              <th className="w-10 py-1 pr-2">{C.no}</th>
              <th className="w-12 py-1 pr-2">{C.time}</th>
              <th className="w-16 py-1 pr-2">{C.court}</th>
              <th className="py-1 pr-2">{C.match}</th>
              <th className="py-1 pr-2">{C.teamA}</th>
              <th className="py-1 pr-2">{C.teamB}</th>
              <th className="py-1 pr-2">{C.referee}</th>
              <th className="py-1">{C.result}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((g) => (
              <Fragment key={g.day ?? "-"}>
                {days.length > 1 && g.day && (
                  <tr>
                    <td colSpan={8} className="pt-3 pb-1 text-sm font-semibold">
                      {dayLabel(g.day)}
                    </td>
                  </tr>
                )}
                {g.rows.map((r, i) => (
                  <tr key={r.dbId} className={i > 0 && g.rows[i - 1].slot !== r.slot ? "avoid-break border-t border-zinc-400" : "avoid-break border-t border-zinc-200"}>
                    <td className="py-1 pr-2">{r.number}</td>
                    <td className="py-1 pr-2 font-display tabular-nums">{r.time}</td>
                    <td className="py-1 pr-2">{r.court}</td>
                    <td className="py-1 pr-2">{r.title}</td>
                    <td className={r.winner === "A" ? "py-1 pr-2 font-semibold" : "py-1 pr-2"}>{r.a}</td>
                    <td className={r.winner === "B" ? "py-1 pr-2 font-semibold" : "py-1 pr-2"}>{r.b}</td>
                    <td className="py-1 pr-2">{r.referee ?? ""}</td>
                    <td className="py-1 font-display tabular-nums whitespace-nowrap">{r.result}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}

      {tables.length > 0 && (
        <section className="mt-8 break-before-page">
          <PrintHeader tournament={ctx.tr.name} title={P.schedule.tables} />
          <div className="flex flex-col gap-6">
            {tables.map((st) => (
              <div key={st.id} className="flex flex-col gap-3">
                {tables.length > 1 && <h2 className="text-lg font-semibold">{st.name}</h2>}
                <div className="grid grid-cols-2 gap-4">
                  {[...st.groups, ...(st.ranking ? [st.ranking] : [])].map((tb) => (
                    <div key={tb.key} className="avoid-break">
                      <h3 className="mb-1 text-sm font-semibold">{tb.title}</h3>
                      <StandingsTable table={tb} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </PrintShell>
  );
}
