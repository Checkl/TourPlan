"use client";

import { useRef, useState, useTransition } from "react";
import { Alert, Button, cx } from "@/components/ui";
import { applyLiveOp, liveSummary, type LiveOp, type LiveState } from "@/lib/domain/results/live";
import { t } from "@/i18n/de";
import { liveOpAction } from "./actions";

const L = t.live;

/**
 * Punkte live zählen. Jede Aktion wird sofort angezeigt und an den Server geschickt;
 * die Antwort mit der höchsten Versionsnummer gilt (der Server verarbeitet Aktionen der Reihe nach).
 */
export function LiveCounter({
  code,
  matchId,
  teamA,
  teamB,
  initial,
  maxSets,
  onFinish,
}: {
  code: string;
  matchId: string;
  teamA: string;
  teamB: string;
  initial: LiveState;
  maxSets: number;
  onFinish: (state: LiveState) => void;
}) {
  const [state, setState] = useState(initial);
  const latest = useRef(initial.version);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const { wonA, wonB, current, setNo } = liveSummary(state.sets);

  const act = (op: LiveOp) => {
    const optimistic = applyLiveOp(state, op, maxSets);
    if (optimistic === state) return;
    setState(optimistic);
    latest.current = optimistic.version;
    start(async () => {
      const res = await liveOpAction(code, matchId, op);
      if (res.error) setError(res.error);
      else if (res.state && res.state.version >= latest.current) {
        latest.current = res.state.version;
        setState(res.state);
      }
    });
  };

  const side = (s: "a" | "b", name: string, points: number, won: number) => (
    <div className="flex flex-1 flex-col items-center gap-3">
      <div className="text-center text-sm font-medium">{name}</div>
      <div className="text-xs text-zinc-500">
        {L.sets}: {won}
      </div>
      <div className="font-display tabular-nums text-7xl font-bold tabular-nums">{points}</div>
      <button
        type="button"
        aria-label={`+1 ${name}`}
        onClick={() => act({ type: "point", side: s, delta: 1 })}
        className="h-24 w-full rounded-xl bg-brand-500 text-4xl font-bold text-white dark:text-zinc-950 active:bg-brand-600"
      >
        +1
      </button>
      <button
        type="button"
        aria-label={`−1 ${name}`}
        onClick={() => act({ type: "point", side: s, delta: -1 })}
        className="h-10 w-full rounded-lg border border-zinc-300 text-lg dark:border-zinc-700"
      >
        −1
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">{L.setNo(setNo)}</span>
        {state.sets.length > 1 && (
          <span className="font-display tabular-nums text-zinc-500">
            {state.sets
              .slice(0, -1)
              .map((x) => `${x.a}:${x.b}`)
              .join(", ")}
          </span>
        )}
      </div>
      <div className="flex gap-4">
        {side("a", teamA, current.a, wonA)}
        {side("b", teamB, current.b, wonB)}
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="grid grid-cols-3 gap-2">
        <Button variant="secondary" disabled={state.history.length === 0} onClick={() => act({ type: "undo" })}>
          {L.undo}
        </Button>
        <Button
          variant="secondary"
          disabled={current.a === current.b || state.sets.length >= maxSets}
          onClick={() => act({ type: "nextSet" })}
        >
          {L.endSet}
        </Button>
        <Button className={cx(current.a === current.b && state.sets.length === 1 && "opacity-60")} onClick={() => onFinish(state)}>
          {L.finish}
        </Button>
      </div>
    </div>
  );
}
