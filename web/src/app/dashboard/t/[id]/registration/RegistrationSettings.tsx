"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, Select, inputClass } from "@/components/ui";
import { Segmented } from "@/components/FormatFields";
import { TEAM_SIZE_MAX, TEAM_SIZE_MIN } from "@/lib/domain/playerDraw";
import { NotesPreview } from "@/components/NotesPreview";
import { FIELD_TYPES, type RegistrationField } from "@/lib/domain/registration";
import { NOTES_MAX, NOTES_MODES, effectiveNotes } from "@/lib/domain/registrationNotes";
import { t } from "@/i18n/de";
import { saveRegistrationSettingsAction, type RegistrationSettingsInput } from "./actions";

const r = t.registration;
const w = t.wizard;
const S = t.players.settings;

type Settings = Omit<RegistrationSettingsInput, "registrationFields"> & { registrationFields: RegistrationField[] };

const newId = () => Math.random().toString(36).slice(2, 10);

export function RegistrationSettings({
  tournamentId,
  slug,
  defaultNotes,
  initial,
}: {
  tournamentId: string;
  slug: string;
  /** appweiter Standardtext aus der Verwaltung */
  defaultNotes: string | null;
  initial: Settings;
}) {
  const [s, setS] = useState<Settings>(initial);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((prev) => ({ ...prev, [k]: v }));

  const byPlayer = s.registrationMode === "PLAYERS";
  const mode = s.registrationNotesMode;
  const fields = s.registrationFields;
  const setFields = (f: RegistrationField[]) => set("registrationFields", f);
  const updateField = (i: number, patch: Partial<RegistrationField>) =>
    setFields(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const moveField = (i: number, dir: -1 | 1) => {
    const next = [...fields];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setFields(next);
  };

  function save() {
    setMsg(null);
    start(async () => {
      const res = await saveRegistrationSettingsAction(tournamentId, s);
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: r.saved });
    });
  }

  const path = `/t/${slug}/anmelden`;

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <Checkbox
          label={w.registrationEnabled}
          checked={s.registrationEnabled}
          onChange={(e) => set("registrationEnabled", e.target.checked)}
        />
        {s.registrationEnabled && (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {r.formLink}{" "}
            <a href={path} target="_blank" className="text-brand-700 hover:underline dark:text-brand-400">
              {path}
            </a>
          </p>
        )}
        <Field label={S.mode} hint={byPlayer ? S.hint : undefined}>
          <Segmented
            value={s.registrationMode}
            onChange={(v) => set("registrationMode", v)}
            options={[
              ["TEAMS", S.modes.TEAMS],
              ["PLAYERS", S.modes.PLAYERS],
            ]}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={w.registrationOpensAt} hint={r.emptyMeansNow}>
            <Input
              type="datetime-local"
              value={s.registrationOpensAt ?? ""}
              onChange={(e) => set("registrationOpensAt", e.target.value || null)}
            />
          </Field>
          <Field label={w.registrationClosesAt} hint={r.emptyMeansOpenEnd}>
            <Input
              type="datetime-local"
              value={s.registrationClosesAt ?? ""}
              onChange={(e) => set("registrationClosesAt", e.target.value || null)}
            />
          </Field>
        </div>
        {byPlayer ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={S.teamSize}>
              <Input
                className="w-32"
                type="number"
                min={TEAM_SIZE_MIN}
                max={TEAM_SIZE_MAX}
                value={s.teamSize || ""}
                onChange={(e) => set("teamSize", parseInt(e.target.value, 10) || 0)}
              />
            </Field>
            <Field label={S.maxPlayers}>
              <Input
                className="w-32"
                type="number"
                min={4}
                value={s.maxPlayers ?? ""}
                onChange={(e) => set("maxPlayers", e.target.value === "" ? null : parseInt(e.target.value, 10) || null)}
              />
            </Field>
          </div>
        ) : (
          <Field label={w.maxTeams}>
            <Input
              className="w-32"
              type="number"
              min={2}
              value={s.maxTeams ?? ""}
              onChange={(e) => set("maxTeams", e.target.value === "" ? null : parseInt(e.target.value, 10) || null)}
            />
          </Field>
        )}
        <Checkbox label={w.waitlistEnabled} checked={s.waitlistEnabled} onChange={(e) => set("waitlistEnabled", e.target.checked)} />
        <Checkbox
          label={w.needsApproval}
          checked={s.registrationNeedsApproval}
          onChange={(e) => set("registrationNeedsApproval", e.target.checked)}
        />
        <Checkbox label={byPlayer ? S.showList : w.showTeamList} checked={s.showTeamList} onChange={(e) => set("showTeamList", e.target.checked)} />
      </Card>

      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="font-semibold">{r.fieldsTitle}</h2>
          <p className="text-xs text-zinc-500">{byPlayer ? S.fieldsHint : r.fieldsHint}</p>
        </div>
        {fields.map((f, i) => (
          <div key={f.id} className="flex flex-col gap-3 rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
              <Field label={r.fieldLabel}>
                <Input value={f.label} onChange={(e) => updateField(i, { label: e.target.value })} />
              </Field>
              <Field label={r.fieldType}>
                <Select value={f.type} onChange={(e) => updateField(i, { type: e.target.value as RegistrationField["type"] })}>
                  {FIELD_TYPES.map((ft) => (
                    <option key={ft} value={ft}>
                      {r.fieldTypes[ft]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            {f.type === "SELECT" && (
              <Field label={r.fieldOptions} hint={r.fieldOptionsHint}>
                <textarea
                  rows={3}
                  className={inputClass}
                  value={f.options.join("\n")}
                  onChange={(e) => updateField(i, { options: e.target.value.split("\n") })}
                  onBlur={(e) =>
                    updateField(i, { options: e.target.value.split("\n").map((o) => o.trim()).filter(Boolean) })
                  }
                />
              </Field>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Checkbox label={r.fieldRequired} checked={f.required} onChange={(e) => updateField(i, { required: e.target.checked })} />
              <div className="flex gap-1">
                <Button variant="ghost" type="button" disabled={i === 0} onClick={() => moveField(i, -1)}>
                  ↑
                </Button>
                <Button variant="ghost" type="button" disabled={i === fields.length - 1} onClick={() => moveField(i, 1)}>
                  ↓
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  className="text-red-700 dark:text-red-400"
                  onClick={() => setFields(fields.filter((_, j) => j !== i))}
                >
                  {t.common.remove}
                </Button>
              </div>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="secondary"
          className="w-fit"
          onClick={() => setFields([...fields, { id: newId(), label: "", type: "TEXT", required: false, options: [] }])}
        >
          + {r.addField}
        </Button>
      </Card>

      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="font-semibold">{r.notesTitle}</h2>
          <p className="text-xs text-zinc-500">{r.notesHint}</p>
        </div>
        <div className="flex flex-col gap-2" role="radiogroup" aria-label={r.notesTitle}>
          {NOTES_MODES.map((m) => (
            <label key={m} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="notesMode"
                className="mt-0.5 size-4 accent-brand-600"
                checked={mode === m}
                onChange={() => set("registrationNotesMode", m)}
              />
              <span>
                {r.notesModes[m].label}
                <span className="block text-xs text-zinc-500">{r.notesModes[m].hint}</span>
              </span>
            </label>
          ))}
        </div>
        {mode !== "REPLACE" && !defaultNotes && <Alert kind="info">{r.notesNoDefault}</Alert>}
        {mode !== "DEFAULT" && (
          <textarea
            rows={6}
            className={inputClass}
            aria-label={r.notesOwn}
            placeholder={mode === "EXTEND" ? r.notesOwn : r.notesPlaceholder}
            maxLength={NOTES_MAX}
            value={s.registrationNotes ?? ""}
            onChange={(e) => set("registrationNotes", e.target.value || null)}
          />
        )}
        <NotesPreview text={effectiveNotes(mode, defaultNotes, s.registrationNotes)} />
      </Card>

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button className="w-fit" disabled={pending} onClick={save}>
        {t.common.save}
      </Button>
    </div>
  );
}
