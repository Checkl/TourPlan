"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { initialSetCount, maxSetCount, type SetInput } from "@/lib/domain/results/score";
import type { MatchFormat } from "@/lib/domain/settings";
import { t } from "@/i18n/de";

const R = t.results;

export type SubmitResult = { ok?: true; error?: string; warnings?: string[]; affected?: string[] };

/**
 * Satzweise Eingabe eines Ergebnisses. Ungewöhnliche Ergebnisse und betroffene Folgespiele
 * werden angezeigt und müssen ausdrücklich bestätigt werden.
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
  onSubmit: (sets: SetInput[], opts: { force: boolean; confirmCascade: boolean }) => Promise<SubmitResult>;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const start0 = initial.length ? initial : Array.from({ length: initialSetCount(format) }, () => ({ a: NaN, b: NaN }));
  const [rows, setRows] = useState(start0.map((s) => ({ a: Number.isNaN(s.a) ? "" : String(s.a), b: Number.isNaN(s.b) ? "" : String(s.b) })));
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[] | null>(null);
  const [affected, setAffected] = useState<string[] | null>(null);
  const [force, setForce] = useState(false);
  const [pending, start] = useTransition();
  const max = maxSetCount(format, knockout);

  const update = (i: number, side: "a" | "b", v: string) => {
    setRows(rows.map((r, j) => (j === i ? { ...r, [side]: v.replace(/\D/g, "").slice(0, 3) } : r)));
    setWarnings(null);
    setAffected(null);
    setForce(false);
  };

  function submit(opts: { force: boolean; confirmCascade: boolean }) {
    // leere Zeilen am Ende ignorieren (z. B. nicht gespielter Entscheidungssatz)
    const filled = rows.filter((r) => r.a !== "" || r.b !== "");
    const sets = filled.map((r) => ({ a: r.a === "" ? NaN : Number(r.a), b: r.b === "" ? NaN : Number(r.b) }));
    if (sets.some((s) => Number.isNaN(s.a) || Number.isNaN(s.b))) return setError(R.validation.invalidNumber);
    setError(null);
    start(async () => {
      const res = await onSubmit(sets, opts);
      if (res.error) {
        setError(res.error);
        setWarnings(null);
        setAffected(null);
      } else if (res.warnings) {
        setWarnings(res.warnings);
      } else if (res.affected) {
        setForce(opts.force);
        setAffected(res.affected);
      } else onDone();
    });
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
