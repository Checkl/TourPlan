"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, Select, cx } from "@/components/ui";
import type { ScheduleConfig } from "@/lib/domain/schedule/times";
import { t } from "@/i18n/de";
import {
  clearScheduleAction,
  generateScheduleAction,
  moveMatchAction,
  saveScheduleSettingsAction,
  setPublishedAction,
  setRefereeAction,
  type ScheduleSettingsInput,
} from "./actions";

const S = t.schedule;

type Cell = {
  dbId: string;
  number: number | null;
  title: string;
  a: string;
  b: string;
  refereeId: string | null;
  refereeName: string | null;
  refereeOpen: boolean;
  issues: { severity: "error" | "warning"; message: string }[];
  locked: boolean;
};

export type ScheduleView = {
  rows: { slot: number; start: string | null; cells: (Cell | null)[] }[];
  courts: { id: string; name: string }[];
  teams: { id: string; name: string }[];
  hasStages: boolean;
  hasDays: boolean;
  placedCount: number;
  slotCount: number;
  end: string | null;
  overflow: boolean;
  unscheduled: number;
  issueCount: { error: number; warning: number };
  locked: boolean;
  published: boolean;
  slug: string;
  timed: boolean; // Zeitspiel: Zeitfenster = Spielzeit, Puffer = Pause zwischen den Spielen
  settings: ScheduleSettingsInput;
};

// Ortszeit "YYYY-MM-DDTHH:mm" anzeigen (ohne Zeitzonenumrechnung)
const clock = (local: string | null) => (local ? local.slice(11, 16) : "–");
const dayLabel = (local: string) =>
  new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(
    new Date(`${local}:00Z`),
  );

export function ScheduleClient({ tournamentId, view }: { tournamentId: string; view: ScheduleView }) {
  const [showSettings, setShowSettings] = useState(view.placedCount === 0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
    });

  if (!view.hasStages) return <Alert kind="info">{S.noStages}</Alert>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <GenerateButton
          exists={view.placedCount > 0}
          disabled={pending || view.locked || !view.hasDays}
          onConfirm={() => run(() => generateScheduleAction(tournamentId))}
        />
        <Button variant="secondary" onClick={() => setShowSettings((s) => !s)}>
          {S.settings}
        </Button>
        {view.placedCount > 0 && !view.locked && (
          <ConfirmButton label={S.clear} question={S.clearConfirm} disabled={pending} onConfirm={() => run(() => clearScheduleAction(tournamentId))} />
        )}
      </div>

      {view.placedCount > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">
            {view.published ? (
              <>
                {S.publishedHint}{" "}
                <Link href={`/t/${view.slug}/spielplan`} target="_blank" className="text-brand-700 hover:underline dark:text-brand-400">
                  {S.viewPublic} ↗
                </Link>
                {" · "}
                <Link href={`/t/${view.slug}/beamer`} target="_blank" className="text-brand-700 hover:underline dark:text-brand-400">
                  {t.live.beamer} ↗
                </Link>
              </>
            ) : (
              S.unpublishedHint
            )}
          </p>
          <Button
            variant={view.published ? "secondary" : "primary"}
            disabled={pending}
            onClick={() => run(() => setPublishedAction(tournamentId, !view.published))}
          >
            {view.published ? S.unpublish : S.publish}
          </Button>
        </Card>
      )}

      {error && <Alert>{error}</Alert>}
      {!view.hasDays && <Alert kind="info">{S.noDays}</Alert>}
      {view.locked && <Alert kind="info">{S.locked}</Alert>}
      {showSettings && <SettingsCard tournamentId={tournamentId} initial={view.settings} timed={view.timed} onSaved={() => setShowSettings(false)} />}

      {view.placedCount === 0 ? (
        <p className="text-sm text-zinc-500">{S.empty}</p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {S.summary(view.placedCount, view.slotCount, view.end ? `${view.end.slice(0, 10) !== view.rows[0]?.start?.slice(0, 10) ? `${dayLabel(view.end)} ` : ""}${clock(view.end)}` : "–")}
            </p>
            {view.overflow && <Alert kind="error">{S.overflow}</Alert>}
            {view.unscheduled > 0 && <Alert kind="info">{S.unscheduled(view.unscheduled)}</Alert>}
            <Alert kind={view.issueCount.error ? "error" : view.issueCount.warning ? "info" : "success"}>
              {view.issueCount.error || view.issueCount.warning
                ? S.issuesSummary(view.issueCount.error, view.issueCount.warning)
                : S.noIssues}
            </Alert>
          </div>
          <Grid tournamentId={tournamentId} view={view} />
        </>
      )}
    </div>
  );
}

function GenerateButton({ exists, disabled, onConfirm }: { exists: boolean; disabled: boolean; onConfirm: () => void }) {
  if (!exists)
    return (
      <Button disabled={disabled} onClick={onConfirm}>
        {S.generate}
      </Button>
    );
  return <ConfirmButton label={S.regenerate} question={S.regenerateConfirm} disabled={disabled} onConfirm={onConfirm} primary />;
}

function ConfirmButton({
  label,
  question,
  disabled,
  onConfirm,
  primary,
}: {
  label: string;
  question: string;
  disabled: boolean;
  onConfirm: () => void;
  primary?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <Button variant={primary ? "primary" : "ghost"} className={primary ? "" : "text-red-700 dark:text-red-400"} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      {question}
      <Button
        variant={primary ? "primary" : "danger"}
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {t.common.yes}
      </Button>
      <Button variant="ghost" onClick={() => setAsking(false)}>
        {t.common.no}
      </Button>
    </span>
  );
}

// ---------- Einstellungen ----------

function SettingsCard({
  tournamentId,
  initial,
  timed,
  onSaved,
}: {
  tournamentId: string;
  initial: ScheduleSettingsInput;
  timed: boolean;
  onSaved: () => void;
}) {
  const [s, setS] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const uid = useId();
  const setConfig = (config: ScheduleConfig) => setS({ ...s, config });
  const num = (v: string, min: number) => Math.max(min, Number(v) || 0);

  return (
    <Card className="flex flex-col gap-5">
      <h2 className="font-semibold">{S.settings}</h2>

      <Field label={S.courts}>
        <div className="flex flex-col gap-2">
          {s.courts.map((c, i) => (
            <div key={c.id ?? `new-${i}`} className="flex gap-2">
              <Input
                aria-label={S.courtName}
                value={c.name}
                onChange={(e) => setS({ ...s, courts: s.courts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
              />
              <Button variant="ghost" disabled={s.courts.length === 1} onClick={() => setS({ ...s, courts: s.courts.filter((_, j) => j !== i) })}>
                ✕
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() => setS({ ...s, courts: [...s.courts, { id: null, name: `Feld ${s.courts.length + 1}` }] })}
          >
            + {S.addCourt}
          </Button>
        </div>
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={timed ? S.timedSlotMinutes : S.slotMinutes} hint={timed ? S.timedSlotHint : S.slotMinutesHint} htmlFor={`${uid}-slot`}>
          <Input id={`${uid}-slot`} type="number" min={1} max={timed ? 180 : 240} value={s.slotMinutes} onChange={(e) => setS({ ...s, slotMinutes: num(e.target.value, 1) })} />
        </Field>
        <Field label={timed ? S.timedBreakMinutes : S.breakMinutes} hint={timed ? S.timedBreakHint : undefined} htmlFor={`${uid}-break`}>
          <Input id={`${uid}-break`} type="number" min={0} value={s.breakMinutes} onChange={(e) => setS({ ...s, breakMinutes: num(e.target.value, 0) })} />
        </Field>
        <Field label={S.minRestSlots} hint={S.minRestHint} htmlFor={`${uid}-rest`}>
          <Input id={`${uid}-rest`} type="number" min={0} max={10} value={s.minRestSlots} onChange={(e) => setS({ ...s, minRestSlots: num(e.target.value, 0) })} />
        </Field>
      </div>
      <Checkbox label={S.assignReferees} checked={s.assignReferees} onChange={(e) => setS({ ...s, assignReferees: e.target.checked })} />

      <Field label={S.days} hint={S.dayEndHint}>
        <div className="flex flex-col gap-2">
          {s.config.days.map((d, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <Input
                type="datetime-local"
                aria-label={S.dayStart}
                className="w-56"
                value={d.start}
                onChange={(e) => setConfig({ ...s.config, days: s.config.days.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)) })}
              />
              <span className="text-sm text-zinc-500">{S.dayEnd}</span>
              <Input
                type="time"
                aria-label={S.dayEnd}
                className="w-32"
                value={d.end ?? ""}
                onChange={(e) => setConfig({ ...s.config, days: s.config.days.map((x, j) => (j === i ? { ...x, end: e.target.value || null } : x)) })}
              />
              <Button variant="ghost" onClick={() => setConfig({ ...s.config, days: s.config.days.filter((_, j) => j !== i) })}>
                ✕
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() => {
              const last = s.config.days[s.config.days.length - 1];
              const next = last ? nextDay(last.start) : todayAt9();
              setConfig({ ...s.config, days: [...s.config.days, { start: next, end: last?.end ?? null }] });
            }}
          >
            + {S.addDay}
          </Button>
        </div>
      </Field>

      <Field label={S.pauses}>
        <div className="flex flex-col gap-2">
          {s.config.pauses.length === 0 && <p className="text-sm text-zinc-500">{S.noPauses}</p>}
          {s.config.pauses.map((p, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-zinc-500">{S.pauseStart}</span>
              <Input
                type="datetime-local"
                className="w-56"
                aria-label={S.pauseStart}
                value={p.start}
                onChange={(e) => setConfig({ ...s.config, pauses: s.config.pauses.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)) })}
              />
              <span className="text-sm text-zinc-500">{S.pauseEnd}</span>
              <Input
                type="datetime-local"
                className="w-56"
                aria-label={S.pauseEnd}
                value={p.end}
                onChange={(e) => setConfig({ ...s.config, pauses: s.config.pauses.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)) })}
              />
              <Button variant="ghost" onClick={() => setConfig({ ...s.config, pauses: s.config.pauses.filter((_, j) => j !== i) })}>
                ✕
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            className="w-fit"
            onClick={() => {
              const day = s.config.days[0]?.start.slice(0, 10);
              const pause = day ? { start: `${day}T12:00`, end: `${day}T13:00` } : { start: "", end: "" };
              setConfig({ ...s.config, pauses: [...s.config.pauses, pause] });
            }}
          >
            + {S.addPause}
          </Button>
        </div>
      </Field>

      {error && <Alert>{error}</Alert>}
      <Button
        className="w-fit"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await saveScheduleSettingsAction(tournamentId, s);
            if (res.error) setError(res.error);
            else onSaved();
          })
        }
      >
        {S.save}
      </Button>
    </Card>
  );
}

function todayAt9(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`;
}

function nextDay(local: string): string {
  const d = new Date(`${local}:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 16);
}

// ---------- Raster ----------

function Grid({ tournamentId, view }: { tournamentId: string; view: ScheduleView }) {
  const [selected, setSelected] = useState<Cell | null>(null);
  const [pending, start] = useTransition();

  const clickCell = (slot: number, court: number, cell: Cell | null) => {
    if (pending) return;
    if (!selected) {
      if (cell && !cell.locked) setSelected(cell);
      return;
    }
    if (cell?.dbId === selected.dbId) return setSelected(null);
    if (cell?.locked) return;
    const id = selected.dbId;
    setSelected(null);
    start(async () => void (await moveMatchAction(tournamentId, id, slot, court)));
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-zinc-500">{S.moveHint}</p>
      {selected && (
        <Card className="flex flex-col gap-3 border-brand-500 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              <strong>{S.selected}:</strong> {S.match(selected.number)} · {selected.title} · {selected.a} {S.vs} {selected.b}
            </span>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              {S.cancelSelection}
            </Button>
          </div>
          <Field label={S.changeReferee}>
            <Select
              className="max-w-sm"
              value={selected.refereeId ?? ""}
              disabled={pending}
              onChange={(e) => {
                const id = selected.dbId;
                const team = e.target.value || null;
                setSelected(null);
                start(async () => void (await setRefereeAction(tournamentId, id, team)));
              }}
            >
              <option value="">{S.refereeNone}</option>
              {view.teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  {tm.name}
                </option>
              ))}
            </Select>
          </Field>
        </Card>
      )}
      <div className="overflow-x-auto">
        <table className={cx("w-full border-collapse text-sm", pending && "opacity-60")}>
          <thead>
            <tr>
              <th className="w-20 border-b border-zinc-200 p-2 text-left text-xs font-semibold text-zinc-500 dark:border-zinc-800">{S.time}</th>
              {view.courts.map((c) => (
                <th key={c.id} className="min-w-48 border-b border-zinc-200 p-2 text-left text-xs font-semibold text-zinc-500 dark:border-zinc-800">
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.rows.map((row, i) => {
              // Datum zeigen, wenn ein neuer Spieltag beginnt
              const day = row.start?.slice(0, 10) ?? "";
              const showDay = i > 0 && day !== "" && day !== (view.rows[i - 1].start?.slice(0, 10) ?? "");
              return (
                <tr key={row.slot} className="align-top">
                  <td className="border-b border-zinc-100 p-2 text-xs text-zinc-500 dark:border-zinc-800">
                    {showDay && <div className="font-semibold">{dayLabel(row.start!)}</div>}
                    {clock(row.start)}
                  </td>
                  {row.cells.map((cell, court) => (
                    <td key={court} className="border-b border-zinc-100 p-1 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => clickCell(row.slot, court, cell)}
                        className={cx(
                          "flex min-h-16 w-full flex-col rounded-md border p-2 text-left",
                          !cell && "border-dashed border-zinc-200 dark:border-zinc-800",
                          cell && "border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900",
                          cell?.issues.some((i) => i.severity === "error") && "border-red-500 dark:border-red-500",
                          cell && !cell.issues.some((i) => i.severity === "error") && cell.issues.length > 0 && "border-amber-500 dark:border-amber-500",
                          selected && cell?.dbId === selected.dbId && "border-brand-500 ring-2 ring-brand-500/40 dark:border-brand-500",
                          selected && !cell && "hover:border-brand-500",
                        )}
                      >
                        {cell && (
                          <>
                            <span className="text-xs text-zinc-500">
                              {cell.number} · {cell.title}
                            </span>
                            <span>{cell.a}</span>
                            <span>{cell.b}</span>
                            <span className="mt-1 text-xs text-zinc-500">
                              {S.referee}: {cell.refereeName ?? (cell.refereeOpen ? S.refereeOpen : "–")}
                            </span>
                            {cell.issues.map((i, n) => (
                              <span key={n} className={cx("mt-1 text-xs", i.severity === "error" ? "text-red-700 dark:text-red-400" : "text-amber-700 dark:text-amber-400")}>
                                {i.message}
                              </span>
                            ))}
                          </>
                        )}
                      </button>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
