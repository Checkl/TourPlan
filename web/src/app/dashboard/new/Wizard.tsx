"use client";

import { NumberInput } from "@/components/NumberInput";
import { useState, useTransition, type ReactNode } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, cx } from "@/components/ui";
import {
  FormatFields,
  Segmented,
  formatSummary,
  initialFormatState,
  toMatchFormat,
  withDiscipline,
  type Discipline,
  type FormatState,
} from "@/components/FormatFields";
import { TEAM_SIZE_MAX, TEAM_SIZE_MIN } from "@/lib/domain/playerDraw";
import { type CreateTournamentInput } from "@/lib/domain/settings";
import { t } from "@/i18n/de";
import { createTournamentAction } from "./actions";

type EntryMode = CreateTournamentInput["resultEntryMode"];
type Section = "basics" | "format" | "courts" | "entry" | "registration" | "summary";

const w = t.wizard;
const S = t.players.settings;
const FULL: Section[] = ["basics", "format", "courts", "entry", "summary"];
const LATER: Section[] = ["basics", "registration", "summary"];

/** Leere Zeitangabe → null; umgerechnet wird auf dem Server (Ortszeit des Turniers) */
const orNull = (local: string) => local || null;
const toInt = (v: string, fallback: number) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : fallback);

export function Wizard() {
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Ausschreibung: erst Anmeldung, Spielmodus usw. später
  const [setupLater, setSetupLater] = useState(true);

  // Grunddaten
  const [name, setName] = useState("");
  const [discipline, setDiscipline] = useState<Discipline>("INDOOR");
  const [startsAt, setStartsAt] = useState("");
  const [location, setLocation] = useState("");
  // Spielmodus & Wertung
  const [format, setFormat] = useState<FormatState>(() => initialFormatState("INDOOR"));
  // Felder & Zeitplan
  // Namen bleiben erhalten, auch wenn beim Tippen der Anzahl kurz weniger Felder gelten
  const [courtNames, setCourtNames] = useState<string[]>([]);
  const [courtCount, setCourtCount] = useState(2);
  const courts = Array.from({ length: courtCount }, (_, i) => courtNames[i] ?? `Feld ${i + 1}`);
  const [matchSlotMinutes, setMatchSlotMinutes] = useState(20);
  const [breakMinutes, setBreakMinutes] = useState(0);
  const [minRestSlots, setMinRestSlots] = useState(0);
  const [assignReferees, setAssignReferees] = useState(true);
  // Anmeldung & Ergebnisse
  const [resultEntryMode, setResultEntryMode] = useState<EntryMode>("ADMIN_ONLY");
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [registrationMode, setRegistrationMode] = useState<"TEAMS" | "PLAYERS">("TEAMS");
  const [teamSize, setTeamSize] = useState("4");
  const [maxPlayers, setMaxPlayers] = useState("");
  const [maxTeams, setMaxTeams] = useState("");
  const [waitlistEnabled, setWaitlistEnabled] = useState(true);
  const [needsApproval, setNeedsApproval] = useState(false);
  const [showTeamList, setShowTeamList] = useState(true);

  const sections = setupLater ? LATER : FULL;
  const labels = setupLater ? w.stepsLater : w.steps;
  const section = sections[step];
  const timed = !setupLater && format.formatType === "TIMED";
  const byPlayer = registrationMode === "PLAYERS";
  const registrationOn = setupLater || registrationEnabled;

  function changeDiscipline(d: Discipline) {
    setFormat(withDiscipline(format, discipline, d));
    setDiscipline(d);
  }

  function renameCourt(index: number, name: string) {
    setCourtNames((prev) => Array.from({ length: Math.max(prev.length, courtCount) }, (_, i) => (i === index ? name : (prev[i] ?? `Feld ${i + 1}`))));
  }

  // Bei einer Ausschreibung gelten für alles Übrige die Standardwerte
  const effective = setupLater ? initialFormatState(discipline) : format;
  const input: CreateTournamentInput = {
    name: name.trim(),
    discipline,
    startsAt: orNull(startsAt),
    location: location.trim() || null,
    matchFormat: toMatchFormat(effective),
    scoring: effective.scoring,
    courts: setupLater ? ["Feld 1", "Feld 2"] : courts.map((c, i) => c.trim() || `Feld ${i + 1}`),
    // Bei Zeitspielen ist das Zeitfenster genau die Spielzeit, die Pause folgt danach
    matchSlotMinutes: timed ? format.timedMinutes : setupLater ? 20 : matchSlotMinutes,
    breakMinutes: timed ? format.timedBreakMinutes : setupLater ? 0 : breakMinutes,
    minRestSlots: setupLater ? 0 : minRestSlots,
    assignReferees: setupLater ? true : assignReferees,
    resultEntryMode: setupLater ? "ADMIN_ONLY" : resultEntryMode,
    registrationEnabled: registrationOn,
    registrationOpensAt: registrationOn ? orNull(opensAt) : null,
    registrationClosesAt: registrationOn ? orNull(closesAt) : null,
    registrationMode: registrationOn ? registrationMode : "TEAMS",
    teamSize: registrationOn && byPlayer ? toInt(teamSize, 0) : 4,
    maxPlayers: registrationOn && byPlayer && maxPlayers ? toInt(maxPlayers, 0) || null : null,
    maxTeams: registrationOn && !byPlayer && maxTeams ? toInt(maxTeams, 0) || null : null,
    waitlistEnabled,
    registrationNeedsApproval: needsApproval,
    showTeamList,
  };

  function next() {
    setError(null);
    if (section === "basics" && input.name.length < 2) return setError(w.errors.name);
    setStep((s) => s + 1);
  }

  function submit() {
    setError(null);
    start(async () => {
      const res = await createTournamentAction(input);
      if (res?.error) setError(res.error);
    });
  }

  const registrationFields = (
    <>
      <Field label={S.mode} hint={byPlayer ? S.hint : undefined}>
        <Segmented
          value={registrationMode}
          onChange={setRegistrationMode}
          options={[
            ["TEAMS", S.modes.TEAMS],
            ["PLAYERS", S.modes.PLAYERS],
          ]}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={w.registrationOpensAt}>
          <Input type="datetime-local" value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
        </Field>
        <Field label={w.registrationClosesAt}>
          <Input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
        </Field>
      </div>
      {byPlayer ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={S.teamSize}>
            <Input className="w-32" type="number" min={TEAM_SIZE_MIN} max={TEAM_SIZE_MAX} value={teamSize} onChange={(e) => setTeamSize(e.target.value)} />
          </Field>
          <Field label={S.maxPlayers}>
            <Input className="w-32" type="number" min={4} value={maxPlayers} onChange={(e) => setMaxPlayers(e.target.value)} />
          </Field>
        </div>
      ) : (
        <Field label={w.maxTeams}>
          <Input className="w-32" type="number" min={2} value={maxTeams} onChange={(e) => setMaxTeams(e.target.value)} />
        </Field>
      )}
      <Checkbox label={w.waitlistEnabled} checked={waitlistEnabled} onChange={(e) => setWaitlistEnabled(e.target.checked)} />
      <Checkbox label={w.needsApproval} checked={needsApproval} onChange={(e) => setNeedsApproval(e.target.checked)} />
      <Checkbox label={byPlayer ? S.showList : w.showTeamList} checked={showTeamList} onChange={(e) => setShowTeamList(e.target.checked)} />
      <p className="text-xs text-zinc-500">{w.extraFieldsLater}</p>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap gap-2 text-xs">
        {labels.map((label, i) => (
          <li
            key={label}
            className={cx(
              "rounded-full px-3 py-1",
              i === step
                ? "bg-ink font-semibold text-zinc-50 dark:bg-zinc-100 dark:text-ink"
                : i < step
                  ? "bg-brand-100 text-brand-900 dark:bg-brand-950 dark:text-brand-200"
                  : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
            )}
          >
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      <Card className="flex flex-col gap-5">
        {error && <Alert>{error}</Alert>}

        {section === "basics" && (
          <>
            <Field label={w.flow}>
              <div className="grid gap-3 sm:grid-cols-2">
                <FlowOption active={setupLater} title={w.flowLater} description={w.flowLaterDesc} onClick={() => setSetupLater(true)} />
                <FlowOption active={!setupLater} title={w.flowFull} description={w.flowFullDesc} onClick={() => setSetupLater(false)} />
              </div>
            </Field>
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

        {section === "format" && <FormatFields value={format} onChange={setFormat} />}

        {section === "courts" && (
          <>
            <Field label={w.courtCount}>
              <NumberInput className="w-32" value={courtCount} min={1} max={50} onChange={setCourtCount} />
            </Field>
            <Field label={w.courtNames}>
              <div className="grid gap-2 sm:grid-cols-3">
                {courts.map((c, i) => (
                  <Input key={i} value={c} onChange={(e) => renameCourt(i, e.target.value)} />
                ))}
              </div>
            </Field>
            {timed && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{w.timedRhythm(format.timedMinutes, format.timedBreakMinutes)}</p>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              {!timed && (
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

        {section === "entry" && (
          <>
            <Field label={w.resultEntry}>
              <div className="flex flex-col gap-2">
                {(["ADMIN_ONLY", "CODES", "LIVE"] as const).map((m) => (
                  <label key={m} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="resultEntryMode"
                      className="accent-brand-600"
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
            <Checkbox label={w.registrationEnabled} checked={registrationEnabled} onChange={(e) => setRegistrationEnabled(e.target.checked)} />
            {registrationEnabled && registrationFields}
          </>
        )}

        {section === "registration" && (
          <>
            <h2 className="font-semibold">{w.registration}</h2>
            {registrationFields}
          </>
        )}

        {section === "summary" && <Summary input={input} setupLater={setupLater} />}

        <div className="flex justify-between gap-2 pt-2">
          <Button variant="secondary" type="button" disabled={step === 0 || pending} onClick={() => setStep((s) => s - 1)}>
            {t.common.back}
          </Button>
          {step < sections.length - 1 ? (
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

function FlowOption({ active, title, description, onClick }: { active: boolean; title: string; description: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors",
        active
          ? "border-brand-500 bg-brand-50 dark:bg-brand-950"
          : "border-zinc-300 hover:border-zinc-400 dark:border-zinc-700 dark:hover:border-zinc-600",
      )}
    >
      <span className="text-sm font-medium">{title}</span>
      <span className="text-xs text-zinc-600 dark:text-zinc-400">{description}</span>
    </button>
  );
}

function Summary({ input, setupLater }: { input: CreateTournamentInput; setupLater: boolean }) {
  const fmt = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : w.notSet;
  const mf = input.matchFormat;
  const registration = input.registrationEnabled
    ? (input.registrationMode === "PLAYERS" ? `${w.playerSummary(input.teamSize, input.maxPlayers)} · ` : "") + w.registrationSummary(fmt(input.registrationOpensAt), fmt(input.registrationClosesAt), input.maxTeams, input.waitlistEnabled)
    : t.common.no;
  const rows: [string, ReactNode][] = [
    [w.name, input.name],
    [w.discipline, t.tournament.discipline[input.discipline]],
    [`${w.date} / ${w.startTime}`, fmt(input.startsAt)],
    [w.location, input.location ?? t.common.none],
  ];
  if (setupLater) {
    rows.push([w.registration, registration]);
  } else {
    rows.push(
      [w.formatType, formatSummary(mf, input.breakMinutes)],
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
      [w.registration, registration],
    );
  }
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
      <p className="text-xs text-zinc-500">{setupLater ? w.laterHint : w.later}</p>
    </div>
  );
}
