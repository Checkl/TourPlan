"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Alert, Button, Card, Checkbox, Field, Select, buttonClass, cx } from "@/components/ui";
import { ResultForm } from "@/components/ResultForm";
import { LiveBadge } from "@/components/public/Live";
import { resultGrid } from "@/lib/domain/results/grid";
import { formatDate } from "@/lib/format";
import type { MatchFormat } from "@/lib/domain/settings";
import type { MatchRow } from "@/lib/results";
import { t } from "@/i18n/de";
import { PIN_MAX, PIN_MIN } from "@/lib/domain/results/pin";
import { regenerateCodesAction, regeneratePinsAction, saveCodeSettingsAction, saveResultAction } from "./actions";

const R = t.results;

type Formats = Record<string, { format: MatchFormat; knockout: boolean }>;
type CodeSettings = { mode: "ADMIN_ONLY" | "CODES"; type: "COURT" | "TEAM"; codes: { name: string; code: string | null }[]; confirmWithPin: boolean; pinLength: number };
type TeamPin = { id: string; name: string; pin: string | null };

export function ResultsClient({
  tournamentId,
  rows,
  courts,
  formats,
  codeSettings,
  pins,
}: {
  tournamentId: string;
  rows: MatchRow[];
  courts: { id: string; name: string }[];
  formats: Formats;
  codeSettings: CodeSettings;
  pins: TeamPin[];
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const [editing, setEditing] = useState<string | null>(null);
  const grid = resultGrid(rows, courts, FILTERS[filter]);
  const row = rows.find((r) => r.dbId === editing);
  const twoLines = grid.columns.some((c) => c.length > 1);
  const manyDays = new Set(rows.map((r) => r.day).filter(Boolean)).size > 1;

  return (
    <div className="flex flex-col gap-6">
      <CodesCard tournamentId={tournamentId} settings={codeSettings} pins={pins} />

      <div className="flex flex-wrap gap-1">
        {(Object.keys(FILTERS) as Filter[]).map((f) => (
          <Button key={f} variant={filter === f ? "primary" : "secondary"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {R.filter[f]} ({rows.filter(FILTERS[f]).length})
          </Button>
        ))}
      </div>

      {rows.length === 0 && <p className="text-sm text-zinc-500">{R.noMatches}</p>}
      {rows.length > 0 && !rows.some(FILTERS[filter]) && <p className="text-sm text-zinc-500">{R.filterEmpty[filter]}</p>}

      {grid.rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-separate border-spacing-1 text-sm" style={{ minWidth: `${4 + grid.columns.length * 10}rem` }}>
            <thead>
              <tr className="text-left text-xs text-zinc-500">
                <th className={cx(timeCell, "font-semibold")}>{t.schedule.time}</th>
                {grid.columns.map((c) => (
                  <th key={c[0].id} className="px-2 py-1 font-semibold">
                    {c.map((x) => x.name).join(" / ")}
                  </th>
                ))}
              </tr>
            </thead>
            {grid.rows.map((g, i) => (
              <tbody key={g.slot}>
                {manyDays && g.day && g.day !== grid.rows[i - 1]?.day && (
                  <tr>
                    <th colSpan={grid.columns.length + 1} className="px-2 pt-4 pb-1 text-left font-semibold">
                      <span className="sticky left-2">{formatDate(g.day)}</span>
                    </th>
                  </tr>
                )}
                {g.lines.map((line, l) => (
                  <tr key={l}>
                    {l === 0 && (
                      <th rowSpan={g.lines.length} className={cx(timeCell, "pt-3 align-top font-display font-semibold tabular-nums")}>
                        {g.time ?? "–"}
                      </th>
                    )}
                    {line.map((m, c) => (
                      <td key={c} className="h-px p-0 align-top">
                        {m && <MatchCell m={m} showCourt={twoLines} onOpen={() => setEditing(m.dbId)} />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}

      {grid.unplaced.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">{R.unscheduled}</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {grid.unplaced.map((m) => (
              <MatchCell key={m.dbId} m={m} showCourt onOpen={() => setEditing(m.dbId)} />
            ))}
          </div>
        </section>
      )}

      {row && <EntryDialog key={row.dbId} tournamentId={tournamentId} row={row} formats={formats} onClose={() => setEditing(null)} />}
    </div>
  );
}

type Filter = "open" | "finished" | "all";
const FILTERS: Record<Filter, (r: MatchRow) => boolean> = { open: (r) => !r.finished, finished: (r) => r.finished, all: () => true };

// Die Uhrzeit bleibt beim seitlichen Scrollen stehen
const timeCell = "sticky left-0 z-10 w-14 bg-zinc-50 px-1 py-1 text-left outline-4 outline-zinc-50 dark:bg-zinc-950 dark:outline-zinc-950";

/** Ein Spiel in der Tabelle; Antippen öffnet die Eingabe */
function MatchCell({ m, showCourt, onOpen }: { m: MatchRow; showCourt: boolean; onOpen: () => void }) {
  const side = (name: string, s: "A" | "B") => (
    <span className="flex items-baseline justify-between gap-2">
      <span className={cx("min-w-0 break-words", m.winner === s && "font-semibold", !(s === "A" ? m.teamA : m.teamB) && "text-zinc-500")}>{name}</span>
      {m.score && <span className="font-display font-semibold tabular-nums">{m.score[s === "A" ? 0 : 1]}</span>}
    </span>
  );
  return (
    <button
      type="button"
      disabled={!m.teamsKnown}
      onClick={onOpen}
      className={cx(
        "flex h-full w-full flex-col gap-1 rounded-lg border p-2 text-left transition-colors",
        !m.teamsKnown && "border-dashed border-zinc-300 dark:border-zinc-700",
        m.teamsKnown && "hover:border-brand-500",
        m.teamsKnown && (m.finished ? "border-zinc-200 dark:border-zinc-800" : "border-zinc-300 bg-paper dark:border-zinc-700 dark:bg-zinc-900"),
      )}
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
        {[showCourt && m.court, m.number && t.schedule.match(m.number), m.title].filter(Boolean).join(" · ")}
        {m.status === "LIVE" && <LiveBadge />}
      </span>
      {side(m.a, "A")}
      {side(m.b, "B")}
      {m.setDetail && <span className="font-display text-xs text-zinc-500 tabular-nums">{m.setDetail}</span>}
      {m.referee && !m.finished && <span className="text-xs text-zinc-500">{R.referee(m.referee)}</span>}
      {m.teamsKnown && <span className="mt-auto pt-1 text-xs font-semibold text-brand-700 dark:text-brand-400">{m.finished ? R.edit : R.enter}</span>}
    </button>
  );
}

/** Eingabe als Dialog, damit die Tabelle beim Eintragen stehen bleibt */
function EntryDialog({ tournamentId, row, formats, onClose }: { tournamentId: string; row: MatchRow; formats: Formats; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    // gleich lostippen können
    el?.querySelector("input")?.focus();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="entry-title"
      onCancel={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-zinc-200 bg-paper p-5 text-inherit backdrop:bg-black/50 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs text-zinc-500">{[row.number ? t.schedule.match(row.number) : R.unscheduled, row.time, row.court, row.title].filter(Boolean).join(" · ")}</p>
          <h2 id="entry-title" className="font-semibold">
            {row.a} <span className="font-normal text-zinc-400">{t.schedule.vs}</span> {row.b}
          </h2>
          {row.referee && <p className="text-xs text-zinc-500">{R.referee(row.referee)}</p>}
          {row.finished && row.enteredBy && <p className="text-xs text-zinc-500">{R.enteredBy(row.enteredBy, row.enteredAt ?? "")}</p>}
        </div>
        <ResultForm
          format={formats[row.stageId].format}
          knockout={formats[row.stageId].knockout}
          teamA={row.a}
          teamB={row.b}
          initial={row.sets}
          onSubmit={(sets, o) => saveResultAction(tournamentId, row.dbId, sets, o.force, o.confirmCascade)}
          onDone={onClose}
          onCancel={onClose}
        />
        {row.finished && <ClearResult tournamentId={tournamentId} matchId={row.dbId} onDone={onClose} />}
      </div>
    </dialog>
  );
}

function ClearResult({ tournamentId, matchId, onDone }: { tournamentId: string; matchId: string; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [affected, setAffected] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (confirmCascade: boolean) =>
    start(async () => {
      const res = await saveResultAction(tournamentId, matchId, null, true, confirmCascade);
      if (res.error) setError(res.error);
      else if (res.affected) setAffected(res.affected);
      else onDone();
    });
  if (!asking)
    return (
      <Button variant="ghost" className="w-fit text-red-700 dark:text-red-400" onClick={() => setAsking(true)}>
        {R.clear}
      </Button>
    );
  return (
    <div className="flex flex-col gap-2">
      {error && <Alert>{error}</Alert>}
      {affected && (
        <Alert>
          <p className="font-medium">{R.cascadeTitle}</p>
          <ul className="list-disc pl-5">
            {affected.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Alert>
      )}
      <span className="flex flex-wrap items-center gap-2 text-sm">
        {!affected && R.clearConfirm}
        <Button variant="danger" disabled={pending} onClick={() => run(Boolean(affected))}>
          {affected ? R.cascadeConfirm : t.common.yes}
        </Button>
        <Button variant="ghost" onClick={() => setAsking(false)}>
          {t.common.no}
        </Button>
      </span>
    </div>
  );
}

function CodesCard({ tournamentId, settings, pins }: { tournamentId: string; settings: CodeSettings; pins: TeamPin[] }) {
  const C = R.codes;
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(settings.mode);
  const [type, setType] = useState(settings.type);
  const [withPin, setWithPin] = useState(settings.confirmWithPin);
  const [pinLength, setPinLength] = useState(settings.pinLength);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <Card className="flex flex-col gap-4 p-4">
      <button type="button" className="flex items-center justify-between text-left" onClick={() => setOpen(!open)}>
        <span className="font-semibold">{C.title}</span>
        <span className="text-sm text-zinc-500">
          {settings.mode === "CODES" ? C.typeOption[settings.type] : C.modeOption.ADMIN_ONLY} {open ? "▲" : "▼"}
        </span>
      </button>
      {open && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={C.mode}>
              <Select value={mode} onChange={(e) => setMode(e.target.value as CodeSettings["mode"])}>
                <option value="ADMIN_ONLY">{C.modeOption.ADMIN_ONLY}</option>
                <option value="CODES">{C.modeOption.CODES}</option>
              </Select>
            </Field>
            {mode === "CODES" && (
              <Field label={C.type}>
                <Select value={type} onChange={(e) => setType(e.target.value as CodeSettings["type"])}>
                  <option value="COURT">{C.typeOption.COURT}</option>
                  <option value="TEAM">{C.typeOption.TEAM}</option>
                </Select>
              </Field>
            )}
          </div>
          {mode === "CODES" && (
            <div className="flex flex-col gap-3">
              <Checkbox label={R.pins.enable} checked={withPin} onChange={(e) => setWithPin(e.target.checked)} />
              <p className="text-xs text-zinc-500">{R.pins.enableHint}</p>
              {withPin && (
                <Field label={R.pins.length} hint={settings.confirmWithPin && pinLength !== settings.pinLength ? R.pins.lengthChange : undefined}>
                  <Select className="max-w-40" value={pinLength} onChange={(e) => setPinLength(Number(e.target.value))}>
                    {Array.from({ length: PIN_MAX - PIN_MIN + 1 }, (_, i) => PIN_MIN + i).map((n) => (
                      <option key={n} value={n}>
                        {R.pins.digits(n)}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
          )}
          {error && <Alert>{error}</Alert>}
          <Button
            className="w-fit"
            disabled={pending || (mode === settings.mode && type === settings.type && withPin === settings.confirmWithPin && pinLength === settings.pinLength)}
            onClick={() =>
              start(async () => {
                const res = await saveCodeSettingsAction(tournamentId, mode, type, withPin, pinLength);
                setError(res.error ?? null);
              })
            }
          >
            {C.save}
          </Button>
          {settings.mode === "CODES" ? (
            <>
              <p className="text-xs text-zinc-500">{settings.confirmWithPin ? C.hintPin : C.hint}</p>
              <table className="w-full max-w-xl text-sm">
                <tbody>
                  {settings.codes.map((c) => (
                    <tr key={c.name} className="border-b border-zinc-100 dark:border-zinc-800">
                      <td className="py-1.5 pr-3">{c.name}</td>
                      <td className="py-1.5 pr-3 font-mono">{c.code ?? "–"}</td>
                      <td className="py-1.5 text-right">
                        {c.code && (
                          <span className="flex justify-end gap-2">
                            <Link href={`/e/${c.code}`} target="_blank" className="text-brand-700 hover:underline dark:text-brand-400">
                              {C.link} ↗
                            </Link>
                            <button
                              type="button"
                              className="text-brand-700 hover:underline dark:text-brand-400"
                              onClick={() => {
                                void navigator.clipboard?.writeText(`${window.location.origin}/e/${c.code}`);
                                setCopied(c.code);
                              }}
                            >
                              {copied === c.code ? C.copied : C.copy}
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ConfirmButton label={C.regenerate} question={C.regenerateConfirm} action={() => regenerateCodesAction(tournamentId)} />
              {settings.confirmWithPin && (
                <div className="flex flex-col gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                  <h3 className="font-semibold">{R.pins.title}</h3>
                  <p className="text-xs text-zinc-500">{R.pins.hint}</p>
                  {pins.length === 0 ? (
                    <p className="text-sm text-zinc-500">{R.pins.none}</p>
                  ) : (
                    <table className="w-full max-w-md text-sm">
                      <tbody>
                        {pins.map((x) => (
                          <tr key={x.id} className="border-b border-zinc-100 dark:border-zinc-800">
                            <td className="py-1.5 pr-3">{x.name}</td>
                            <td className="py-1.5 text-right font-mono tracking-widest">{x.pin ?? "–"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={`/print/t/${tournamentId}/pins`} target="_blank" className={buttonClass("secondary")}>
                      {R.pins.print} ↗
                    </a>
                    <ConfirmButton label={R.pins.regenerate} question={R.pins.regenerateConfirm} action={() => regeneratePinsAction(tournamentId)} />
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-zinc-500">{C.disabled}</p>
          )}
        </>
      )}
    </Card>
  );
}

/** Knopf mit Rückfrage */
function ConfirmButton({ label, question, action }: { label: string; question: string; action: () => Promise<unknown> }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (!asking)
    return (
      <Button variant="secondary" className="w-fit" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      {question}
      <Button
        variant="danger"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await action();
            setAsking(false);
          })
        }
      >
        {t.common.yes}
      </Button>
      <Button variant="ghost" onClick={() => setAsking(false)}>
        {t.common.no}
      </Button>
    </span>
  );
}
