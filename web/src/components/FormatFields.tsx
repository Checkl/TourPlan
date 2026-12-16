"use client";

import { Checkbox, Field, Input, Select, cx } from "@/components/ui";
import {
  TIE_BREAKERS,
  defaultMatchFormat,
  defaultScoring,
  type MatchFormat,
  type Scoring,
  type TieBreaker,
} from "@/lib/domain/settings";
import { t } from "@/i18n/de";

const w = t.wizard;

export type Discipline = "INDOOR" | "BEACH";
export type SetsFormat = Extract<MatchFormat, { type: "SETS" }>;

/** Bearbeitungszustand für Spielmodus und Wertung (Assistent und Einstellungen) */
export type FormatState = {
  formatType: "SETS" | "TIMED";
  sets: SetsFormat; // bleibt erhalten, auch wenn gerade Zeitspiel gewählt ist
  timedMinutes: number;
  timedBreakMinutes: number;
  scoring: Scoring;
};

export function initialFormatState(discipline: Discipline): FormatState {
  return {
    formatType: "SETS",
    sets: defaultMatchFormat(discipline) as SetsFormat,
    timedMinutes: 15,
    timedBreakMinutes: 5,
    scoring: defaultScoring,
  };
}

export function formatStateFrom(format: MatchFormat, scoring: Scoring, breakMinutes: number, discipline: Discipline): FormatState {
  const base = initialFormatState(discipline);
  return format.type === "SETS"
    ? { ...base, formatType: "SETS", sets: format, scoring }
    : { ...base, formatType: "TIMED", timedMinutes: format.minutes, timedBreakMinutes: breakMinutes, scoring };
}

export function toMatchFormat(s: FormatState): MatchFormat {
  return s.formatType === "SETS" ? s.sets : { type: "TIMED", minutes: s.timedMinutes };
}

/** Standard-Punktzahl an die Disziplin anpassen, solange sie nicht verändert wurde */
export function withDiscipline(s: FormatState, from: Discipline, to: Discipline): FormatState {
  const oldDefault = (defaultMatchFormat(from) as SetsFormat).pointsPerSet;
  if (s.sets.pointsPerSet !== oldDefault) return s;
  return { ...s, sets: { ...s.sets, pointsPerSet: (defaultMatchFormat(to) as SetsFormat).pointsPerSet } };
}

export function formatSummary(format: MatchFormat, breakMinutes: number): string {
  return format.type === "TIMED" ? `${w.formatTimed}, ${w.timedSummary(format.minutes, breakMinutes)}` : w.setsSummary(format);
}

/** Felder für Spielart, Satz-/Zeitregeln und Wertung */
export function FormatFields({ value, onChange }: { value: FormatState; onChange: (v: FormatState) => void }) {
  const { formatType, sets, scoring } = value;
  const set = (patch: Partial<FormatState>) => onChange({ ...value, ...patch });
  const setSets = (patch: Partial<SetsFormat>) => set({ sets: { ...sets, ...patch } });
  const setScoring = (patch: Partial<Scoring>) => set({ scoring: { ...scoring, ...patch } });
  const drawPossible = formatType === "TIMED" || (sets.mode === "FIXED" && sets.sets % 2 === 0);

  return (
    <>
      <Field label={w.formatType}>
        <Segmented
          value={formatType}
          onChange={(v) => set({ formatType: v })}
          options={[
            ["SETS", w.formatSets],
            ["TIMED", w.formatTimed],
          ]}
        />
      </Field>
      {formatType === "SETS" ? (
        <>
          <Field label={w.setsMode}>
            <Select value={sets.mode} onChange={(e) => setSets({ mode: e.target.value as SetsFormat["mode"] })}>
              <option value="FIXED">{w.setsModeFixed}</option>
              <option value="BEST_OF">{w.setsModeBestOf}</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={sets.mode === "FIXED" ? w.setsCount : w.setsCountBestOf}>
              <NumberInput value={sets.sets} min={1} max={7} onChange={(v) => setSets({ sets: v })} />
            </Field>
            <Field label={w.pointsPerSet}>
              <NumberInput value={sets.pointsPerSet} min={1} max={99} onChange={(v) => setSets({ pointsPerSet: v })} />
            </Field>
            <Field label={w.pointCap}>
              <OptionalNumberInput value={sets.pointCap} onChange={(v) => setSets({ pointCap: v })} />
            </Field>
          </div>
          <div className="flex flex-col gap-3">
            <Checkbox label={w.winByTwo} checked={sets.winByTwo} onChange={(e) => setSets({ winByTwo: e.target.checked })} />
            {sets.sets > 1 && (
              <div className="flex flex-wrap items-center gap-3">
                <Checkbox
                  label={w.decidingSet}
                  checked={sets.decidingSetPoints !== null}
                  onChange={(e) => setSets({ decidingSetPoints: e.target.checked ? 15 : null })}
                />
                {sets.decidingSetPoints !== null && (
                  <NumberInput
                    className="w-24"
                    value={sets.decidingSetPoints}
                    min={1}
                    max={99}
                    onChange={(v) => setSets({ decidingSetPoints: v })}
                  />
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={w.minutes}>
            <NumberInput className="w-32" value={value.timedMinutes} min={1} max={180} onChange={(v) => set({ timedMinutes: v })} />
          </Field>
          <Field label={w.timedBreak} hint={w.timedBreakHint}>
            <NumberInput
              className="w-32"
              value={value.timedBreakMinutes}
              min={0}
              max={120}
              onChange={(v) => set({ timedBreakMinutes: v })}
            />
          </Field>
        </div>
      )}

      <hr className="border-zinc-200 dark:border-zinc-800" />
      <h2 className="font-semibold">{w.scoring}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={w.pointsWin}>
          <NumberInput value={scoring.pointsWin} min={0} max={10} onChange={(v) => setScoring({ pointsWin: v })} />
        </Field>
        <Field label={w.pointsDraw} hint={drawPossible ? w.drawHint : undefined}>
          <NumberInput value={scoring.pointsDraw} min={0} max={10} onChange={(v) => setScoring({ pointsDraw: v })} />
        </Field>
        <Field label={w.pointsLoss}>
          <NumberInput value={scoring.pointsLoss} min={0} max={10} onChange={(v) => setScoring({ pointsLoss: v })} />
        </Field>
      </div>
      <Field label={w.tieBreakers}>
        <TieBreakerEditor value={scoring.tieBreakers} onChange={(tb) => setScoring({ tieBreakers: tb })} />
      </Field>
    </>
  );
}

// ---------- Bausteine ----------

const toInt = (v: string, fallback: number) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : fallback);

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: [T, string][];
}) {
  return (
    <div className="inline-flex w-fit rounded-full border border-zinc-300 bg-paper p-0.5 dark:border-zinc-700 dark:bg-zinc-900">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={cx(
            "rounded-full px-4 py-1.5 text-sm",
            v === value ? "bg-ink font-semibold text-zinc-50 dark:bg-zinc-100 dark:text-ink" : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function NumberInput({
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
        <Select className="w-fit" value="" onChange={(e) => e.target.value && onChange([...value, e.target.value as TieBreaker])}>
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
