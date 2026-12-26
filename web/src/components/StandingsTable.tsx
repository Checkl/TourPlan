import { cx } from "@/components/ui";
import type { TableView } from "@/lib/results";
import { t } from "@/i18n/de";

const S = t.standings;

/** Tabelle einer Gruppe bzw. Gesamtranking; markiert Gleichstände und optional ein hervorgehobenes Team */
export function StandingsTable({ table, highlight }: { table: TableView; highlight?: string | null }) {
  const tied = new Set([...table.unresolved.flat(), ...table.manual.flat()]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="py-1 pr-2 font-medium">{S.rank}</th>
            <th className="py-1 pr-2 font-medium">{S.team}</th>
            <th className="py-1 pr-2 text-right font-medium">{S.played}</th>
            <th className="py-1 pr-2 text-right font-medium">{S.won}</th>
            <th className="py-1 pr-2 text-right font-medium">{S.drawn}</th>
            <th className="py-1 pr-2 text-right font-medium">{S.lost}</th>
            <th className="py-1 pr-2 text-right font-medium">{S.points}</th>
            <th className="py-1 pr-2 text-right font-medium">{S.sets}</th>
            <th className="py-1 text-right font-medium">{S.balls}</th>
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr
              key={r.teamId}
              className={cx(
                "border-t border-zinc-100 dark:border-zinc-800",
                tied.has(r.teamId) && r.played > 0 && "bg-amber-50 dark:bg-amber-950/40",
                highlight === r.teamId && "bg-brand-100 font-semibold dark:bg-brand-950",
              )}
            >
              <td className="py-1.5 pr-2">{r.rank}.</td>
              <td className="py-1.5 pr-2">{r.name}</td>
              <td className="py-1.5 pr-2 text-right">{r.played}</td>
              <td className="py-1.5 pr-2 text-right">{r.won}</td>
              <td className="py-1.5 pr-2 text-right">{r.drawn}</td>
              <td className="py-1.5 pr-2 text-right">{r.lost}</td>
              <td className="py-1.5 pr-2 text-right font-semibold">{r.points}</td>
              <td className="py-1.5 pr-2 text-right whitespace-nowrap">
                {r.setsWon}:{r.setsLost}
              </td>
              <td className="py-1.5 text-right whitespace-nowrap">
                {r.ballsWon}:{r.ballsLost}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {table.byes.length > 0 && <p className="mt-2 text-xs text-zinc-500">{S.byes(table.byes.map((b) => S.bye(b.round, b.name)).join(", "))}</p>}
    </div>
  );
}
