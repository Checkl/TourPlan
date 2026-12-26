"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { formatResult, initialSetCount, maxSetCount, type SetInput } from "@/lib/domain/results/score";
import type { MatchFormat } from "@/lib/domain/settings";
import { t } from "@/i18n/de";

const R = t.results;

export type SubmitResult = { ok?: true; error?: string; warnings?: string[]; affected?: string[]; needPins?: number };
type Pins = { a: string; b: string };
type SubmitOptions = { force: boolean; confirmCascade: boolean; pins?: Pins };

/**
 * Satzweise Eingabe eines Ergebnisses. Ungewöhnliche Ergebnisse und betroffene Folgespiele
 * werden angezeigt und müssen ausdrücklich bestätigt werden. Verlangt der Server PINs, bestätigen
 * danach beide Teams den Endstand.
 */
export function ResultForm({
  format,
  knockout,
  teamA,
  teamB,
  initial,
  onSubmit,
  onDone,
  onCancel,
}: {
  format: MatchFormat;
  knockout: boolean;
  teamA: string;
  teamB: string;
  initial: SetInput[];
  onSubmit: (sets: SetInput[], opts: SubmitOptions) => Promise<SubmitResult>;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const start0 = initial.length ? initial : Array.from({ length: initialSetCount(format) }, () => ({ a: NaN, b: NaN }));
  const [rows, setRows] = useState(start0.map((s) => ({ a: Number.isNaN(s.a) ? "" : String(s.a), b: Number.isNaN(s.b) ? "" : String(s.b) })));
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[] | null>(null);
  const [affected, setAffected] = useState<string[] | null>(null);
  const [force, setForce] = useState(false);
  // Länge der PINs, sobald der Endstand bestätigt werden muss
  const [pinLength, setPinLength] = useState<number | null>(null);
  const [pins, setPins] = useState<Pins>({ a: "", b: "" });
  const [pending, start] = useTransition();
  const max = maxSetCount(format, knockout);

  const update = (i: number, side: "a" | "b", v: string) => {
    setRows(rows.map((r, j) => (j === i ? { ...r, [side]: v.replace(/\D/g, "").slice(0, 3) } : r)));
    setWarnings(null);
    setAffected(null);
    setForce(false);
  };

  // leere Zeilen am Ende ignorieren (z. B. nicht gespielter Entscheidungssatz)
  const sets = rows
    .filter((r) => r.a !== "" || r.b !== "")
    .map((r) => ({ a: r.a === "" ? NaN : Number(r.a), b: r.b === "" ? NaN : Number(r.b) }));

  function submit(opts: SubmitOptions) {
    if (sets.some((s) => Number.isNaN(s.a) || Number.isNaN(s.b))) return setError(R.validation.invalidNumber);
    setError(null);
    start(async () => {
      const res = await onSubmit(sets, opts);
      if (res.error) {
        setError(res.error);
        setWarnings(null);
        setAffected(null);
      } else if (res.needPins) {
        setForce(opts.force);
        setPinLength(res.needPins);
      } else if (res.warnings) {
        setWarnings(res.warnings);
      } else if (res.affected) {
        setForce(opts.force);
        setAffected(res.affected);
      } else onDone();
    });
  }

  if (pinLength !== null) {
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit({ force, confirmCascade: false, pins });
        }}
      >
        <div>
          <p className="font-medium">{R.pins.confirmTitle}</p>
          <p className="text-sm text-zinc-500">{R.pins.confirmHint}</p>
        </div>
        <p className="text-center">
          <span className="block text-sm">
            {teamA} <span className="text-zinc-400">{t.schedule.vs}</span> {teamB}
          </span>
          <span className="font-display text-2xl font-bold tabular-nums">{formatResult(format, sets)}</span>
        </p>
        <div className="grid grid-cols-2 gap-3">
          {(["a", "b"] as const).map((s) => (
            <Field key={s} label={R.pins.pinOf(s === "a" ? teamA : teamB)} htmlFor={`pin-${s}`}>
              <Input
                id={`pin-${s}`}
                inputMode="numeric"
                autoComplete="off"
                className="h-12 text-center text-xl tracking-widest [-webkit-text-security:disc]"
                maxLength={pinLength}
                value={pins[s]}
                onChange={(e) => {
                  setPins({ ...pins, [s]: e.target.value.replace(/\D/g, "") });
                  setError(null);
                }}
              />
            </Field>
          ))}
        </div>
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending || pins.a.length !== pinLength || pins.b.length !== pinLength}>
            {R.pins.confirm}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setPinLength(null);
              setPins({ a: "", b: "" });
              setError(null);
              setWarnings(null);
            }}
          >
            {R.pins.back}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <table className="w-full max-w-md text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="w-20 py-1 font-normal" />
            <th className="py-1 font-medium">{teamA}</th>
            <th className="py-1 font-medium">{teamB}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="py-1 pr-2 text-xs text-zinc-500">{format.type === "TIMED" ? R.points : R.set(i + 1)}</td>
              <td className="py-1 pr-2">
                <Input
                  inputMode="numeric"
                  aria-label={`${format.type === "TIMED" ? R.points : R.set(i + 1)} ${teamA}`}
                  className="w-20 text-center text-base"
                  value={r.a}
                  onChange={(e) => update(i, "a", e.target.value)}
                />
              </td>
              <td className="py-1">
                <Input
                  inputMode="numeric"
                  aria-label={`${format.type === "TIMED" ? R.points : R.set(i + 1)} ${teamB}`}
                  className="w-20 text-center text-base"
                  value={r.b}
                  onChange={(e) => update(i, "b", e.target.value)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {format.type === "SETS" && (
        <div className="flex gap-2">
          {rows.length < max && (
            <Button type="button" variant="ghost" onClick={() => setRows([...rows, { a: "", b: "" }])}>
              + {R.addSet}
            </Button>
          )}
          {rows.length > 1 && (
            <Button type="button" variant="ghost" onClick={() => setRows(rows.slice(0, -1))}>
              − {R.removeSet}
            </Button>
          )}
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      {warnings && (
        <Alert kind="info">
          <p className="font-medium">{R.warningsTitle}</p>
          <ul className="list-disc pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}
      {affected && (
        <Alert kind="error">
          <p className="font-medium">{R.cascadeTitle}</p>
          <ul className="list-disc pl-5">
            {affected.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2">
        {affected ? (
          <Button variant="danger" disabled={pending} onClick={() => submit({ force, confirmCascade: true })}>
            {R.cascadeConfirm}
          </Button>
        ) : warnings ? (
          <Button disabled={pending} onClick={() => submit({ force: true, confirmCascade: false })}>
            {R.saveAnyway}
          </Button>
        ) : (
          <Button disabled={pending} onClick={() => submit({ force: false, confirmCascade: false })}>
            {R.save}
          </Button>
        )}
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            {R.cancel}
          </Button>
        )}
      </div>
    </div>
  );
}
