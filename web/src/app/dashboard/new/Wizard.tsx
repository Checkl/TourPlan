"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, Select, cx } from "@/components/ui";
import {
  TIE_BREAKERS,
  defaultMatchFormat,
  defaultScoring,
  type CreateTournamentInput,
  type Scoring,
  type TieBreaker,
} from "@/lib/domain/settings";
import { t } from "@/i18n/de";
import { createTournamentAction } from "./actions";

type Discipline = "INDOOR" | "BEACH";
type SetsFormat = Extract<ReturnType<typeof defaultMatchFormat>, { type: "SETS" }>;
type EntryMode = CreateTournamentInput["resultEntryMode"];

const w = t.wizard;

/** Leere Zeitangabe → null; umgerechnet wird auf dem Server (Ortszeit des Turniers) */
const orNull = (local: string) => local || null;
const toInt = (v: string, fallback: number) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : fallback);

export function Wizard() {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Schritt 1
  const [name, setName] = useState("");
  const [discipline, setDiscipline] = useState<Discipline>("INDOOR");
  const [startsAt, setStartsAt] = useState("");
  const [location, setLocation] = useState("");
  // Schritt 2
  const [formatType, setFormatType] = useState<"SETS" | "TIMED">("SETS");
  const [sets, setSets] = useState<SetsFormat>(defaultMatchFormat("INDOOR") as SetsFormat);
  const [timedMinutes, setTimedMinutes] = useState(15);
  const [timedBreakMinutes, setTimedBreakMinutes] = useState(5);
  const [scoring, setScoring] = useState<Scoring>(defaultScoring);
  // Schritt 3
  const [courts, setCourts] = useState<string[]>(["Feld 1", "Feld 2"]);
  const [matchSlotMinutes, setMatchSlotMinutes] = useState(20);
  const [breakMinutes, setBreakMinutes] = useState(0);
  const [minRestSlots, setMinRestSlots] = useState(0);
  const [assignReferees, setAssignReferees] = useState(true);
  // Schritt 4
  const [resultEntryMode, setResultEntryMode] = useState<EntryMode>("ADMIN_ONLY");
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [maxTeams, setMaxTeams] = useState("");
  const [waitlistEnabled, setWaitlistEnabled] = useState(true);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [showTeamList, setShowTeamList] = useState(true);

  function changeDiscipline(d: Discipline) {
    // Standard-Punktzahl mitziehen, solange sie nicht angepasst wurde
    const oldDefault = (defaultMatchFormat(discipline) as SetsFormat).pointsPerSet;
    if (sets.pointsPerSet === oldDefault) {
      setSets({ ...sets, pointsPerSet: (defaultMatchFormat(d) as SetsFormat).pointsPerSet });
    }
    setDiscipline(d);
  }

  function setCourtCount(n: number) {
    const count = Math.max(1, Math.min(50, n));
    setCourts((prev) =>
      Array.from({ length: count }, (_, i) => prev[i] ?? `Feld ${i + 1}`),
    );
  }

  const input: CreateTournamentInput = {
    name: name.trim(),
    discipline,
    startsAt: orNull(startsAt),
    location: location.trim() || null,
    matchFormat: formatType === "SETS" ? sets : { type: "TIMED", minutes: timedMinutes },
    scoring,
    courts: courts.map((c, i) => c.trim() || `Feld ${i + 1}`),
    // Bei Zeitspielen ist das Zeitfenster genau die Spielzeit, die Pause folgt danach
    matchSlotMinutes: formatType === "TIMED" ? timedMinutes : matchSlotMinutes,
    breakMinutes: formatType === "TIMED" ? timedBreakMinutes : breakMinutes,
    minRestSlots,
    assignReferees,
    resultEntryMode,
    registrationEnabled,
    registrationOpensAt: registrationEnabled ? orNull(opensAt) : null,
    registrationClosesAt: registrationEnabled ? orNull(closesAt) : null,
    maxTeams: registrationEnabled && maxTeams ? toInt(maxTeams, 0) || null : null,
    waitlistEnabled,
    registrationNeedsApproval: needsApproval,
    showTeamList,
  };

  function next() {
    setError(null);
    if (step === 0 && input.name.length < 2) return setError(w.errors.name);
    setStep((s) => s + 1);
  }

  function submit() {
    setError(null);
    start(async () => {
      const res = await createTournamentAction(input);
      if (res?.error) setError(res.error);
    });
  }

  const drawPossible =
    formatType === "TIMED" || (sets.mode === "FIXED" && sets.sets % 2 === 0);

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap gap-2 text-xs">
        {w.steps.map((label, i) => (
          <li
            key={label}
            className={cx(
              "rounded-full px-3 py-1",
              i === step
                ? "bg-sky-700 text-white"
                : i < step
                  ? "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200"
                  : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
            )}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      <Card className="flex flex-col gap-5">
        {error && <Alert>{error}</Alert>}

        {step === 0 && (
          <>
            <Field label={w.name} htmlFor="name">
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </Field>
            <Field label={w.discipline}>
              <Segmented
                value={discipline}
                onChange={changeDiscipline}
                options={[
                  ["INDOOR", t.tournament.discipline.INDOOR],
                  ["BEACH", t.tournament.discipline.BEACH],
                ]}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`${w.date} / ${w.startTime}`} htmlFor="startsAt">
                <Input id="startsAt" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              </Field>
              <Field label={w.location} htmlFor="location">
                <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} />
              </Field>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <Field label={w.formatType}>
              <Segmented
                value={formatType}
                onChange={setFormatType}
                options={[
                  ["SETS", w.formatSets],
                  ["TIMED", w.formatTimed],
                ]}
              />
            </Field>
            {formatType === "SETS" ? (
              <>
                <Field label={w.setsMode}>
                  <Select value={sets.mode} onChange={(e) => setSets({ ...sets, mode: e.target.value as SetsFormat["mode"] })}>
                    <option value="FIXED">{w.setsModeFixed}</option>
                    <option value="BEST_OF">{w.setsModeBestOf}</option>
                  </Select>
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={sets.mode === "FIXED" ? w.setsCount : w.setsCountBestOf}>
                    <NumberInput value={sets.sets} min={1} max={7} onChange={(v) => setSets({ ...sets, sets: v })} />
                  </Field>
                  <Field label={w.pointsPerSet}>
                    <NumberInput value={sets.pointsPerSet} min={1} max={99} onChange={(v) => setSets({ ...sets, pointsPerSet: v })} />
                  </Field>
                  <Field label={w.pointCap}>
                    <OptionalNumberInput value={sets.pointCap} onChange={(v) => setSets({ ...sets, pointCap: v })} />
                  </Field>
                </div>
                <div className="flex flex-col gap-3">
                  <Checkbox
                    label={w.winByTwo}
                    checked={sets.winByTwo}
                    onChange={(e) => setSets({ ...sets, winByTwo: e.target.checked })}
                  />
                  {sets.sets > 1 && (
                    <div className="flex flex-wrap items-center gap-3">
                      <Checkbox
                        label={w.decidingSet}
                        checked={sets.decidingSetPoints !== null}
                        onChange={(e) => setSets({ ...sets, decidingSetPoints: e.target.checked ? 15 : null })}
                      />
                      {sets.decidingSetPoints !== null && (
                        <NumberInput
                          className="w-24"
                          value={sets.decidingSetPoints}
                          min={1}
                          max={99}
                          onChange={(v) => setSets({ ...sets, decidingSetPoints: v })}
                        />
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={w.minutes}>
                  <NumberInput className="w-32" value={timedMinutes} min={1} max={180} onChange={setTimedMinutes} />
                </Field>
                <Field label={w.timedBreak} hint={w.timedBreakHint}>
                  <NumberInput className="w-32" value={timedBreakMinutes} min={0} max={120} onChange={setTimedBreakMinutes} />
                </Field>
              </div>
            )}

            <hr className="border-zinc-200 dark:border-zinc-800" />
            <h2 className="font-semibold">{w.scoring}</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={w.pointsWin}>
                <NumberInput value={scoring.pointsWin} min={0} max={10} onChange={(v) => setScoring({ ...scoring, pointsWin: v })} />
              </Field>
              <Field label={w.pointsDraw} hint={drawPossible ? w.drawHint : undefined}>
                <NumberInput value={scoring.pointsDraw} min={0} max={10} onChange={(v) => setScoring({ ...scoring, pointsDraw: v })} />
              </Field>
              <Field label={w.pointsLoss}>
                <NumberInput value={scoring.pointsLoss} min={0} max={10} onChange={(v) => setScoring({ ...scoring, pointsLoss: v })} />
              </Field>
            </div>
            <Field label={w.tieBreakers}>
              <TieBreakerEditor value={scoring.tieBreakers} onChange={(tb) => setScoring({ ...scoring, tieBreakers: tb })} />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <Field label={w.courtCount}>
              <NumberInput className="w-32" value={courts.length} min={1} max={50} onChange={setCourtCount} />
            </Field>
            <Field label={w.courtNames}>
              <div className="grid gap-2 sm:grid-cols-3">
                {courts.map((c, i) => (
                  <Input
                    key={i}
                    value={c}
                    onChange={(e) => setCourts(courts.map((x, j) => (j === i ? e.target.value : x)))}
                  />
                ))}
              </div>
            </Field>
            {formatType === "TIMED" && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{w.timedRhythm(timedMinutes, timedBreakMinutes)}</p>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              {formatType === "SETS" && (
                <>
                  <Field label={w.matchSlotMinutes}>
                    <NumberInput value={matchSlotMinutes} min={1} max={240} onChange={setMatchSlotMinutes} />
                  </Field>
                  <Field label={w.breakMinutes}>
                    <NumberInput value={breakMinutes} min={0} max={120} onChange={setBreakMinutes} />
                  </Field>
                </>
              )}
              <Field label={w.minRestSlots}>
                <NumberInput value={minRestSlots} min={0} max={10} onChange={setMinRestSlots} />
              </Field>
            </div>
            <Checkbox label={w.assignReferees} checked={assignReferees} onChange={(e) => setAssignReferees(e.target.checked)} />
          </>
        )}

        {step === 3 && (
          <>
            <Field label={w.resultEntry}>
              <div className="flex flex-col gap-2">
                {(["ADMIN_ONLY", "CODES", "LIVE"] as const).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="resultEntryMode"
                      className="accent-sky-700"
                      checked={resultEntryMode === m}
                      onChange={() => setResultEntryMode(m)}
                    />
                    {w.resultEntryMode[m]}
                  </label>
                ))}
              </div>
            </Field>
            <hr className="border-zinc-200 dark:border-zinc-800" />
            <h2 className="font-semibold">{w.registration}</h2>
            <Checkbox
              label={w.registrationEnabled}
              checked={registrationEnabled}
              onChange={(e) => setRegistrationEnabled(e.target.checked)}
            />
            {registrationEnabled && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={w.registrationOpensAt}>
                    <Input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
                  </Field>
                  <Field label={w.registrationClosesAt}>
                    <Input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
                  </Field>
                </div>
                <Field label={w.maxTeams}>
                  <Input className="w-32" type="number" min={2} value={maxTeams} onChange={(e) => setMaxTeams(e.target.value)} />
                </Field>
                <Checkbox
                  label={w.waitlistEnabled}
                  checked={waitlistEnabled}
                  onChange={(e) => setWaitlistEnabled(e.target.checked)}
                />
                <Checkbox
                  label={w.needsApproval}
                  checked={needsApproval}
                  onChange={(e) => setNeedsApproval(e.target.checked)}
                />
                <Checkbox label={w.showTeamList} checked={showTeamList} onChange={(e) => setShowTeamList(e.target.checked)} />
                <p className="text-xs text-zinc-500">{w.extraFieldsLater}</p>
              </>
            )}
          </>
        )}

        {step === 4 && <Summary input={input} />}

        <div className="flex justify-between gap-2 pt-2">
          <Button variant="secondary" type="button" disabled={step === 0 || pending} onClick={() => setStep((s) => s - 1)}>
            {t.common.back}
          </Button>
          {step < w.steps.length - 1 ? (
            <Button type="button" onClick={next}>
              {t.common.next}
            </Button>
          ) : (
            <Button type="button" disabled={pending} onClick={submit}>
              {w.create}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

// ---------- Hilfskomponenten ----------

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
}) {
  return (
    <div className="inline-flex w-fit rounded-md border border-zinc-300 p-0.5 dark:border-zinc-700">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={cx(
            "rounded px-4 py-1.5 text-sm",
            v === value ? "bg-sky-700 text-white" : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function NumberInput({
  value,
  onChange,
  min,
  max,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  className?: string;
}) {
  return (
    <Input
      type="number"
      className={className}
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Math.max(min, Math.min(max, toInt(e.target.value, min))))}
    />
  );
}

function OptionalNumberInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <Input
      type="number"
      min={1}
      max={99}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value === "" ? null : Math.max(1, Math.min(99, toInt(e.target.value, 1))))}
    />
  );
}

function TieBreakerEditor({ value, onChange }: { value: TieBreaker[]; onChange: (v: TieBreaker[]) => void }) {
  const remaining = TIE_BREAKERS.filter((tb) => !value.includes(tb));
  const move = (i: number, dir: -1 | 1) => {
    const next = [...value];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-1">
        {value.map((tb, i) => (
          <li
            key={tb}
            className="flex items-center justify-between rounded-md border border-zinc-200 px-3 py-1.5 text-sm dark:border-zinc-800"
          >
            <span>
              {i + 1}. {w.tieBreaker[tb]}
            </span>
            <span className="flex gap-1">
              <IconButton label="↑" disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton label="↓" disabled={i === value.length - 1} onClick={() => move(i, 1)} />
              <IconButton label="✕" disabled={value.length === 1} onClick={() => onChange(value.filter((x) => x !== tb))} />
            </span>
          </li>
        ))}
      </ol>
      {remaining.length > 0 && (
        <Select
          className="w-fit"
          value=""
          onChange={(e) => e.target.value && onChange([...value, e.target.value as TieBreaker])}
        >
          <option value="">+ {w.tieBreakerAdd}</option>
          {remaining.map((tb) => (
            <option key={tb} value={tb}>
              {w.tieBreaker[tb]}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}

function IconButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded px-2 py-0.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-zinc-800"
    >
      {label}
    </button>
  );
}

function Summary({ input }: { input: CreateTournamentInput }) {
  const fmt = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : w.notSet;
  const mf = input.matchFormat;
  const format = mf.type === "TIMED" ? `${w.formatTimed}, ${w.minutesShort(mf.minutes)}` : w.setsSummary(mf);
  const rows: [string, ReactNode][] = [
    [w.name, input.name],
    [w.discipline, t.tournament.discipline[input.discipline]],
    [`${w.date} / ${w.startTime}`, fmt(input.startsAt)],
    [w.location, input.location ?? t.common.none],
    [w.formatType, format],
    [
      w.scoring,
      `${input.scoring.pointsWin}/${input.scoring.pointsDraw}/${input.scoring.pointsLoss} · ` +
        input.scoring.tieBreakers.map((tb) => w.tieBreaker[tb]).join(" → "),
    ],
    [w.courts, input.courts.join(", ")],
    mf.type === "TIMED"
      ? [w.timing, w.timedSummary(input.matchSlotMinutes, input.breakMinutes)]
      : [w.matchSlotMinutes, w.slotSummary(input.matchSlotMinutes, input.breakMinutes)],
    [w.assignReferees, input.assignReferees ? t.common.yes : t.common.no],
    [w.resultEntry, w.resultEntryMode[input.resultEntryMode]],
    [
      w.registration,
      input.registrationEnabled
        ? w.registrationSummary(
            fmt(input.registrationOpensAt),
            fmt(input.registrationClosesAt),
            input.maxTeams,
            input.waitlistEnabled,
          )
        : t.common.no,
    ],
  ];
  return (
    <div className="flex flex-col gap-3">
      <h2 className="font-semibold">{w.summary}</h2>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-zinc-500">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-zinc-500">{w.later}</p>
    </div>
  );
}
