import { cx } from "@/components/ui";
import type { FinalRow } from "@/lib/results";
import { t } from "@/i18n/de";

const F = t.final;

/** Endplatzierung; geteilte Plätze tragen dieselbe Nummer, offene Plätze erscheinen als „noch offen“ */
export function FinalTable({ rows, highlight }: { rows: FinalRow[]; highlight?: string | null }) {
  return (
    <table className="w-full max-w-lg text-sm">
      <thead>
        <tr className="text-left text-xs text-zinc-500">
          <th className="w-16 py-1 pr-2 font-medium">{F.place}</th>
          <th className="py-1 font-medium">{F.team}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const first = i === 0 || rows[i - 1].place !== r.place;
          return (
            <tr
              key={r.teamId ?? `open-${i}`}
              className={cx(
                first && "border-t border-zinc-100 dark:border-zinc-800",
                r.teamId && r.teamId === highlight && "bg-brand-100 font-semibold dark:bg-brand-950",
              )}
            >
              <td className={cx("py-1.5 pr-2 align-top", r.place !== null && r.place <= 3 && "font-semibold")}>{r.place === null ? "–" : first ? `${r.place}.` : ""}</td>
              <td className="py-1.5">
                {r.teamId ? r.name : <span className="text-zinc-500 italic">{F.open}</span>}
                {first && r.shared && r.teamId && <span className="ml-2 text-xs text-zinc-500">({F.shared})</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
