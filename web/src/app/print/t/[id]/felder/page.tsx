import { Fragment } from "react";
import { PrintHeader, PrintShell } from "@/components/print/PrintShell";
import { appOrigin, bySlot, dayLabel, groupByDay, loadPrint, qrSvg } from "@/lib/print";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const P = t.print;
const C = P.columns;

/** Spielplan je Feld zum Aushängen; ?feld=<id> für ein einzelnes Feld, ?ergebnisse=1 trägt vorhandene Ergebnisse ein */
export default async function CourtSheetsPage({ params, searchParams }: PageProps<"/print/t/[id]/felder">) {
  const { id } = await params;
  const sp = await searchParams;
  const { ctx, placed } = await loadPrint(id);
  const courtOrder = new Map(ctx.tr.courts.map((c, i) => [c.id, i]));
  const courts = ctx.tr.courts.filter((c) => !sp.feld || typeof sp.feld !== "string" || sp.feld === c.id);
  const withResults = sp.ergebnisse === "1";
  const codes = ctx.tr.resultEntryMode !== "ADMIN_ONLY" && ctx.tr.resultCodeType === "COURT";
  const origin = await appOrigin();
  const qrs = new Map(
    await Promise.all(courts.filter((c) => codes && c.accessCode).map(async (c) => [c.id, await qrSvg(`${origin}/e/${c.accessCode}`)] as const)),
  );

  return (
    <PrintShell title={P.courts.title}>
      {placed.length === 0 && <p>{P.noSchedule}</p>}
      {courts.map((c) => {
        const rows = bySlot(
          placed.filter((r) => r.courtId === c.id),
          courtOrder,
        );
        if (rows.length === 0) return null;
        const qr = qrs.get(c.id);
        return (
          <section key={c.id} className="page-break mb-10 print:mb-0">
            <PrintHeader
              tournament={ctx.tr.name}
              title={c.name}
              right={
                qr && (
                  <div className="flex items-center gap-3 text-right text-xs">
                    <div>
                      <div>{P.qr}</div>
                      <div className="font-mono">{`${origin.replace(/^https?:\/\//, "")}/e/${c.accessCode}`}</div>
                      <div className="font-mono font-semibold">{P.code(c.accessCode!)}</div>
                    </div>
                    <div className="size-24 shrink-0" dangerouslySetInnerHTML={{ __html: qr }} />
                  </div>
                )
              }
            />
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-900 text-left">
                  <th className="w-12 py-1 pr-2">{C.no}</th>
                  <th className="w-14 py-1 pr-2">{C.time}</th>
                  <th className="py-1 pr-2">{C.match}</th>
                  <th className="py-1 pr-2">{C.teamA}</th>
                  <th className="py-1 pr-2">{C.teamB}</th>
                  <th className="py-1 pr-2">{C.referee}</th>
                  <th className="w-32 py-1">{C.result}</th>
                </tr>
              </thead>
              <tbody>
                {groupByDay(rows).map((g) => (
                  <Fragment key={g.day ?? "-"}>
                    {g.day && (rows[0].day !== rows[rows.length - 1].day) && (
                      <tr>
                        <td colSpan={7} className="pt-3 pb-1 font-semibold">
                          {dayLabel(g.day)}
                        </td>
                      </tr>
                    )}
                    {g.rows.map((r) => (
                      <tr key={r.dbId} className="avoid-break border-b border-zinc-300 align-top">
                        <td className="py-2 pr-2">{r.number}</td>
                        <td className="py-2 pr-2 font-display tabular-nums">{r.time}</td>
                        <td className="py-2 pr-2 text-xs">{r.title}</td>
                        <td className="py-2 pr-2 font-medium">{r.a}</td>
                        <td className="py-2 pr-2 font-medium">{r.b}</td>
                        <td className="py-2 pr-2 text-xs">{r.referee ?? ""}</td>
                        <td className="py-2 font-display tabular-nums text-xs">{withResults && r.finished ? r.result : ""}</td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </PrintShell>
  );
}
