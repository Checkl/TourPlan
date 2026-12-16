import { PrintShell } from "@/components/print/PrintShell";
import { bySlot, dayLabel, loadPrint } from "@/lib/print";
import { maxSetCount } from "@/lib/domain/results/score";
import type { MatchFormat } from "@/lib/domain/settings";
import type { MatchRow } from "@/lib/results";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const S = t.print.sheets;
const C = t.print.columns;

/**
 * Spielberichtsbögen, zwei pro A4-Seite. Nur Spiele mit feststehenden Teams.
 * ?phase=<stageId>, ?feld=<courtId>, ?alle=1 schließt Spiele mit Ergebnis ein.
 */
export default async function ScoreSheetsPage({ params, searchParams }: PageProps<"/print/t/[id]/boegen">) {
  const { id } = await params;
  const sp = await searchParams;
  const { ctx, placed, formats } = await loadPrint(id);
  const courtOrder = new Map(ctx.tr.courts.map((c, i) => [c.id, i]));
  const rows = bySlot(
    placed.filter(
      (r) =>
        r.teamsKnown &&
        (sp.alle === "1" || !r.finished) &&
        (!sp.phase || typeof sp.phase !== "string" || sp.phase === r.stageId) &&
        (!sp.feld || typeof sp.feld !== "string" || sp.feld === r.courtId),
    ),
    courtOrder,
  );
  const multiDay = new Set(rows.map((r) => r.day)).size > 1;

  return (
    <PrintShell title={S.title}>
      {rows.length === 0 && <p>{S.none}</p>}
      <div className="flex flex-col gap-8 print:gap-0">
        {rows.map((r, i) => (
          <div key={r.dbId} className={i % 2 === 1 ? "page-break" : "border-b border-dashed border-zinc-400 pb-8 print:mb-[6mm] print:pb-[6mm]"}>
            <Sheet tournament={ctx.tr.name} r={r} format={formats[r.stageId]} day={multiDay ? dayLabel(r.day) : null} />
          </div>
        ))}
      </div>
    </PrintShell>
  );
}

function Sheet({ tournament, r, format, day }: { tournament: string; r: MatchRow; format: { format: MatchFormat; knockout: boolean }; day: string | null }) {
  const timed = format.format.type === "TIMED";
  const sets = maxSetCount(format.format, format.knockout);
  const cell = "border border-zinc-800 px-2 h-9";
  return (
    <div className="avoid-break flex h-[122mm] flex-col gap-3 text-sm">
      <div className="flex items-start justify-between border-b-2 border-zinc-900 pb-1">
        <div>
          <div className="text-xs text-zinc-600">{tournament}</div>
          <div className="text-lg font-bold">
            {S.sheet} · {C.no} {r.number}
          </div>
          <div className="text-xs">{r.title}</div>
        </div>
        <div className="text-right text-sm">
          <div className="font-semibold">{r.court}</div>
          <div className="font-mono">
            {day ? `${day}, ` : ""}
            {r.time}
          </div>
          {r.referee && (
            <div className="text-xs">
              {C.referee}: {r.referee}
            </div>
          )}
        </div>
      </div>

      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="w-20 border border-zinc-800 px-2 text-left">{timed ? "" : S.set}</th>
            <th className="border border-zinc-800 px-2 text-left text-base">{r.a}</th>
            <th className="border border-zinc-800 px-2 text-left text-base">{r.b}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: sets }, (_, i) => (
            <tr key={i}>
              <td className={cell}>{timed ? S.points : `${i + 1}.`}</td>
              <td className={cell} />
              <td className={cell} />
            </tr>
          ))}
          <tr>
            <td className={`${cell} text-xs`}>{timed ? "" : S.result}</td>
            <td className={cell} />
            <td className={cell} />
          </tr>
        </tbody>
      </table>
      {format.format.type === "TIMED" && <div className="text-xs">{S.timed(format.format.minutes)}</div>}

      <div className="flex items-end gap-2">
        <span className="font-semibold">{S.winner}:</span>
        <span className="flex-1 border-b border-zinc-800" />
      </div>

      <div className="mt-auto grid grid-cols-3 gap-6 pt-6 text-xs">
        {[S.signReferee, `${S.signA} ${r.a}`, `${S.signB} ${r.b}`].map((label) => (
          <div key={label} className="border-t border-zinc-800 pt-1">
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}
