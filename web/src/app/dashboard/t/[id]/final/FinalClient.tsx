"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Input } from "@/components/ui";
import { FinalTable } from "@/components/FinalTable";
import type { FinalView } from "@/lib/results";
import { t } from "@/i18n/de";
import { setFinalOverrideAction } from "../results/actions";

const F = t.final;

export function FinalClient({
  tournamentId,
  view,
  teams,
  hasStages,
}: {
  tournamentId: string;
  view: FinalView;
  teams: { id: string; name: string }[];
  hasStages: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (places: Record<string, number | null> | null, after?: () => void) =>
    start(async () => {
      setError(null);
      const res = await setFinalOverrideAction(tournamentId, places);
      if (res.error) setError(res.error);
      else after?.();
    });

  if (!hasStages) return <p className="text-sm text-zinc-500">{F.empty}</p>;

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{view.complete ? F.complete : F.provisional}</h2>
          {!editing && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              {F.edit}
            </Button>
          )}
        </div>
        {view.manual && (
          <Alert kind="info">
            <p>{F.manual}</p>
            {view.differs && <p>{F.differs}</p>}
            <Button variant="secondary" className="mt-2" disabled={pending} onClick={() => run(null)}>
              {F.useComputed}
            </Button>
          </Alert>
        )}
        {error && <Alert>{error}</Alert>}
        {editing ? (
          <Editor view={view} teams={teams} pending={pending} onCancel={() => setEditing(false)} onSave={(p) => run(p, () => setEditing(false))} />
        ) : (
          <FinalTable rows={view.rows} />
        )}
      </Card>
      {view.manual && view.differs && (
        <Card className="flex flex-col gap-3 p-4">
          <h3 className="text-sm font-semibold text-zinc-500">{F.computedTitle}</h3>
          <FinalTable rows={view.computed} />
        </Card>
      )}
    </div>
  );
}

function Editor({
  view,
  teams,
  pending,
  onSave,
  onCancel,
}: {
  view: FinalView;
  teams: { id: string; name: string }[];
  pending: boolean;
  onSave: (places: Record<string, number | null>) => void;
  onCancel: () => void;
}) {
  // Startwerte: aktuelle Anzeige; Teams ohne Platz bleiben leer
  const current = new Map(view.rows.filter((r) => r.teamId).map((r) => [r.teamId!, r.place]));
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(teams.map((x) => [x.id, current.get(x.id)?.toString() ?? ""])),
  );
  const order = [...teams].sort((a, b) => (Number(values[a.id]) || Infinity) - (Number(values[b.id]) || Infinity) || a.name.localeCompare(b.name, "de"));
  // Reihenfolge nur beim Öffnen sortieren, damit Zeilen beim Tippen nicht springen
  const [rows] = useState(order);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-zinc-500">{F.editHint}</p>
      <ul className="flex max-w-md flex-col gap-1">
        {rows.map((x) => (
          <li key={x.id} className="flex items-center gap-3">
            <Input
              inputMode="numeric"
              aria-label={`${F.place} ${x.name}`}
              className="w-16 text-center"
              value={values[x.id]}
              onChange={(e) => setValues({ ...values, [x.id]: e.target.value.replace(/\D/g, "").slice(0, 3) })}
            />
            <span className="text-sm">{x.name}</span>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button
          disabled={pending}
          onClick={() => onSave(Object.fromEntries(teams.map((x) => [x.id, values[x.id] ? Math.max(1, Number(values[x.id])) : null])))}
        >
          {F.save}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          {F.cancel}
        </Button>
      </div>
    </div>
  );
}
