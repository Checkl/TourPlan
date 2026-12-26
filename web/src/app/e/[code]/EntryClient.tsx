"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { ResultForm } from "@/components/ResultForm";
import type { MatchFormat } from "@/lib/domain/settings";
import type { MatchRow } from "@/lib/results";
import { t } from "@/i18n/de";
import { cancelStartAction, startMatchAction, submitCodeResultAction } from "./actions";
import { LiveCounter } from "./LiveCounter";
import { liveToResult, type LiveState } from "@/lib/domain/results/live";
import { maxSetCount, type SetInput } from "@/lib/domain/results/score";
import type { ReactNode } from "react";

const R = t.results;
const E = R.entry;
type Formats = Record<string, { format: MatchFormat; knockout: boolean }>;

export function EntryClient({
  code,
  current,
  liveState,
  upcoming,
  done,
  formats,
}: {
  code: string;
  current: MatchRow | null;
  liveState: LiveState | null;
  upcoming: MatchRow[];
  done: MatchRow[];
  formats: Formats;
}) {
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const form = (r: MatchRow, onDone: () => void, onCancel?: () => void) => (
    <ResultForm
      key={r.dbId}
      format={formats[r.stageId].format}
      knockout={formats[r.stageId].knockout}
      teamA={r.a}
      teamB={r.b}
      initial={r.sets}
      onSubmit={(sets, o) => submitCodeResultAction(code, r.dbId, sets, o.force, o.pins)}
      onDone={onDone}
      onCancel={onCancel}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      {saved && <Alert kind="success">{E.saved}</Alert>}


      {current && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-zinc-500 uppercase">{E.current}</h2>
          <Card className="flex flex-col gap-4 border-brand-500 p-4">
            <MatchHead r={current} />
            <CurrentMatch
              key={`${current.dbId}:${current.status}`}
              code={code}
              r={current}
              liveState={liveState}
              format={formats[current.stageId]}
              form={(initial, onCancel) => form({ ...current, sets: initial ?? current.sets }, () => setSaved(true), onCancel)}
            />
          </Card>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-zinc-500 uppercase">{E.upcoming}</h2>
          {upcoming.map((r) => (
            <Card key={r.dbId} className="p-4">
              <MatchHead r={r} />
            </Card>
          ))}
        </section>
      )}

      {done.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold text-zinc-500 uppercase">{E.done}</h2>
          {done.map((r) => (
            <Card key={r.dbId} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <MatchHead r={r} />
                <span className="font-display tabular-nums text-sm font-semibold">{r.result}</span>
              </div>
              {editing === r.dbId ? (
                form(
                  r,
                  () => {
                    setEditing(null);
                    setSaved(true);
                  },
                  () => setEditing(null),
                )
              ) : (
                <Button variant="secondary" className="w-fit" onClick={() => setEditing(r.dbId)}>
                  {R.edit}
                </Button>
              )}
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}

function CurrentMatch({
  code,
  r,
  liveState,
  format,
  form,
}: {
  code: string;
  r: MatchRow;
  liveState: LiveState | null;
  format: { format: MatchFormat; knockout: boolean };
  form: (initial: SetInput[] | null, onCancel?: () => void) => ReactNode;
}) {
  const L = t.live;
  const [finishing, setFinishing] = useState<SetInput[] | null>(null);
  const [onlyResult, setOnlyResult] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const res = await fn();
      if (res.error) setError(res.error);
    });

  if (r.status !== "LIVE") {
    return (
      <div className="flex flex-col gap-3">
        {error && <Alert>{error}</Alert>}
        <Button className="h-14 text-lg" disabled={pending} onClick={() => run(() => startMatchAction(code, r.dbId))}>
          {L.start}
        </Button>
        <p className="text-xs text-zinc-500">{L.startHint}</p>
        {onlyResult ? (
          form(null, () => setOnlyResult(false))
        ) : (
          <Button variant="ghost" className="w-fit" onClick={() => setOnlyResult(true)}>
            {L.onlyResult}
          </Button>
        )}
      </div>
    );
  }

  if (finishing) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm">{L.finishHint}</p>
        {form(finishing, () => setFinishing(null))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert>{error}</Alert>}
      <LiveCounter
        code={code}
        matchId={r.dbId}
        teamA={r.a}
        teamB={r.b}
        initial={liveState ?? { sets: [{ a: 0, b: 0 }], history: [], version: 0 }}
        maxSets={maxSetCount(format.format, format.knockout)}
        onFinish={(s) => setFinishing(liveToResult(s.sets))}
      />
      {confirmCancel ? (
        <span className="flex flex-wrap items-center gap-2 text-sm">
          {L.cancelConfirm}
          <Button variant="danger" disabled={pending} onClick={() => run(() => cancelStartAction(code, r.dbId))}>
            {t.common.yes}
          </Button>
          <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
            {t.common.no}
          </Button>
        </span>
      ) : (
        <Button variant="ghost" className="w-fit text-red-700 dark:text-red-400" onClick={() => setConfirmCancel(true)}>
          {L.cancelStart}
        </Button>
      )}
    </div>
  );
}

function MatchHead({ r }: { r: MatchRow }) {
  return (
    <div>
      <div className="text-xs text-zinc-500">
        {[r.number ? t.schedule.match(r.number) : null, r.time, r.court, r.title].filter(Boolean).join(" · ")}
      </div>
      <div className="font-medium">
        {r.a} <span className="text-zinc-400">{t.schedule.vs}</span> {r.b}
      </div>
      {r.referee && <div className="text-xs text-zinc-500">{R.referee(r.referee)}</div>}
    </div>
  );
}
