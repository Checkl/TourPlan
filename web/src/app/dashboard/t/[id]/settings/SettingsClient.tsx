"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, Select } from "@/components/ui";
import { FormatFields, Segmented, formatStateFrom, toMatchFormat, withDiscipline, type FormatState } from "@/components/FormatFields";
import { t } from "@/i18n/de";
import { saveTournamentSettingsAction, type TournamentSettingsInput } from "./actions";

const S = t.settings;
const w = t.wizard;
const STATUSES = ["DRAFT", "REGISTRATION", "RUNNING", "FINISHED"] as const;

export function SettingsClient({ tournamentId, slug, initial }: { tournamentId: string; slug: string; initial: TournamentSettingsInput }) {
  const [name, setName] = useState(initial.name);
  const [discipline, setDiscipline] = useState(initial.discipline);
  const [startsAt, setStartsAt] = useState(initial.startsAt ?? "");
  const [location, setLocation] = useState(initial.location ?? "");
  const [status, setStatus] = useState(initial.status);
  const [listed, setListed] = useState(initial.listedPublicly);
  const [organizerEmail, setOrganizerEmail] = useState(initial.organizerEmail ?? "");
  const [format, setFormat] = useState<FormatState>(() =>
    formatStateFrom(initial.matchFormat, initial.scoring, initial.breakMinutes, initial.discipline),
  );
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();

  function save() {
    setMsg(null);
    start(async () => {
      const res = await saveTournamentSettingsAction(tournamentId, {
        name: name.trim(),
        discipline,
        startsAt: startsAt || null,
        location: location.trim() || null,
        status,
        listedPublicly: listed,
        organizerEmail: organizerEmail.trim() || null,
        matchFormat: toMatchFormat(format),
        scoring: format.scoring,
        breakMinutes: format.formatType === "TIMED" ? format.timedBreakMinutes : initial.breakMinutes,
      });
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: S.saved });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-5">
        <h2 className="text-lg font-semibold">{S.basics}</h2>
        <Field label={w.name} hint={S.slugHint(slug)} htmlFor="name">
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={w.discipline}>
          <Segmented
            value={discipline}
            onChange={(d) => {
              setFormat(withDiscipline(format, discipline, d));
              setDiscipline(d);
            }}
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
        <Field label={S.organizerEmail} hint={S.organizerEmailHint} htmlFor="organizerEmail">
          <Input id="organizerEmail" type="email" autoComplete="email" value={organizerEmail} onChange={(e) => setOrganizerEmail(e.target.value)} />
        </Field>
        <Field label={S.status} hint={S.statusHint} htmlFor="status">
          <Select id="status" className="w-fit" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.tournament.status[s]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-col gap-1">
          <Checkbox label={S.listed} checked={listed} onChange={(e) => setListed(e.target.checked)} />
          <p className="pl-6 text-xs text-zinc-500">{S.listedHint}</p>
        </div>
      </Card>

      <Card className="flex flex-col gap-5">
        <h2 className="text-lg font-semibold">{S.format}</h2>
        <FormatFields value={format} onChange={setFormat} />
      </Card>

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button className="w-fit" disabled={pending} onClick={save}>
        {S.save}
      </Button>
    </div>
  );
}
