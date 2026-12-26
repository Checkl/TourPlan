"use client";

import { Card, cx } from "@/components/ui";
import { StandingsTable } from "@/components/StandingsTable";
import { TeamPicker, useMyTeam } from "@/components/public/MyTeam";
import type { StageTablesView, TableView } from "@/lib/results";
import { t } from "@/i18n/de";

const P = t.publicPage;
const S = t.standings;

export function TablesView({ slug, stages, teams }: { slug: string; stages: StageTablesView[]; teams: { id: string; name: string }[] }) {
  const [me, setMe] = useMyTeam(slug, teams);
  return (
    <div className="flex flex-col gap-8">
      <TeamPicker value={me} onChange={setMe} teams={teams} />
      {stages.map((st) => (
        <section key={st.id} className="flex flex-col gap-4">
          {stages.length > 1 && <h2 className="text-xl font-semibold">{st.name}</h2>}
          <div className={cx("grid gap-4", st.groups.length > 1 && "lg:grid-cols-2")}>
            {st.groups.map((g) => (
              <TableCard key={g.key} table={g} me={me} />
            ))}
          </div>
          {st.ranking && <TableCard table={{ ...st.ranking, title: P.stageRanking(st.name) }} me={me} />}
        </section>
      ))}
    </div>
  );
}

function TableCard({ table, me }: { table: TableView; me: string | null }) {
  const openTie = table.unresolved.length > 0 && table.rows.some((r) => r.played > 0);
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{table.title}</h3>
        <span className={cx("text-xs", table.complete ? "text-green-700 dark:text-green-400" : "text-zinc-500")}>
          {table.complete ? S.complete : S.provisional}
        </span>
      </div>
      <StandingsTable table={table} highlight={me} />
      {openTie && <p className="text-xs text-amber-700 dark:text-amber-400">{P.tieNote}</p>}
    </Card>
  );
}
