"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, cx } from "@/components/ui";
import { StandingsTable } from "@/components/StandingsTable";
import type { StageTablesView, TableView } from "@/lib/results";
import { t } from "@/i18n/de";
import { setTieOrderAction } from "../results/actions";

const S = t.standings;



export function StandingsClient({ tournamentId, stages }: { tournamentId: string; stages: StageTablesView[] }) {
  if (stages.length === 0) return <p className="text-sm text-zinc-500">{S.noGroups}</p>;
  return (
    <div className="flex flex-col gap-8">
      {stages.map((st) => (
        <section key={st.id} className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold">{st.name}</h2>
          <div className={cx("grid gap-4", st.groups.length > 1 && "lg:grid-cols-2")}>
            {st.groups.map((g) => (
              <TableCard key={g.key} tournamentId={tournamentId} table={g} />
            ))}
          </div>
          {st.ranking && <TableCard tournamentId={tournamentId} table={{ ...st.ranking, title: S.stageRanking(st.name) }} hint={S.stageRankingHint} />}
        </section>
      ))}
    </div>
  );
}

function TableCard({ tournamentId, table, hint }: { tournamentId: string; table: TableView; hint?: string }) {
  const showRanking = table.groupIndex === null;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-semibold">{table.title}</h3>
        <span className={cx("text-xs", table.complete ? "text-green-700 dark:text-green-400" : "text-zinc-500")}>
          {table.complete ? S.complete : S.provisional}
        </span>
      </div>
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
      <StandingsTable table={table} />
      {/* Gleichstand nur bei gespielten Spielen relevant */}
      {table.rows.some((r) => r.played > 0) &&
        [...table.unresolved.map((ids) => ({ ids, manual: false })), ...table.manual.map((ids) => ({ ids, manual: true }))].map(({ ids, manual }) => (
          <TieEditor
            key={ids.join()}
            tournamentId={tournamentId}
            stageId={table.stageId}
            groupIndex={showRanking ? null : table.groupIndex}
            teams={ids.map((id) => ({ id, name: table.rows.find((r) => r.teamId === id)?.name ?? "?" }))}
            manual={manual}
          />
        ))}
    </Card>
  );
}

function TieEditor({
  tournamentId,
  stageId,
  groupIndex,
  teams,
  manual,
}: {
  tournamentId: string;
  stageId: string;
  groupIndex: number | null;
  teams: { id: string; name: string }[];
  manual: boolean;
}) {
  const [order, setOrder] = useState(teams);
  const [error, setError] = useState<string | null>(null);
  const [affected, setAffected] = useState<string[] | null>(null);
  const [pending, start] = useTransition();
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setOrder(next);
  };
  const save = (ids: string[]) =>
    start(async () => {
      setError(null);
      setAffected(null);
      const res = await setTieOrderAction(tournamentId, stageId, groupIndex, teams.map((x) => x.id), ids);
      if (res.error) setError(res.error);
      if (res.affected) setAffected(res.affected);
    });

  return (
    <div className="flex flex-col gap-2 rounded-md border border-amber-300 p-3 dark:border-amber-800">
      <p className="text-xs">{manual ? S.tieSet : S.tie}</p>
      <ol className="flex flex-col gap-1 text-sm">
        {order.map((tm, i) => (
          <li key={tm.id} className="flex items-center gap-2">
            <span className="w-5 text-xs text-zinc-500">{i + 1}.</span>
            <span className="flex-1">{tm.name}</span>
            <Button variant="ghost" className="px-2 py-1" aria-label={S.moveUp} disabled={i === 0} onClick={() => move(i, -1)}>
              ↑
            </Button>
            <Button variant="ghost" className="px-2 py-1" aria-label={S.moveDown} disabled={i === order.length - 1} onClick={() => move(i, 1)}>
              ↓
            </Button>
          </li>
        ))}
      </ol>
      {error && <Alert>{error}</Alert>}
      {affected && (
        <Alert>
          <p className="font-medium">{S.tieBlocked}</p>
          <ul className="list-disc pl-5">
            {affected.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="flex gap-2">
        <Button variant="secondary" disabled={pending} onClick={() => save(order.map((x) => x.id))}>
          {S.saveOrder}
        </Button>
        {manual && (
          <Button variant="ghost" disabled={pending} onClick={() => save([])}>
            {S.resetOrder}
          </Button>
        )}
      </div>
    </div>
  );
}
