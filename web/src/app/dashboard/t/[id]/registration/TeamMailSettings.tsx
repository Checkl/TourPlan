"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, cx, inputClass } from "@/components/ui";
import {
  BODY_MAX,
  DEFAULT_MAIL_TEXTS,
  MAIL_KINDS,
  SUBJECT_MAX,
  fillPlaceholders,
  resolveMailText,
  toParagraphs,
  type MailKind,
  type MailText,
  type MailTexts,
} from "@/lib/teamMailTexts";
import { t } from "@/i18n/de";
import { saveTeamMailSettingsAction } from "./actions";

const M = t.teamMail;

export function TeamMailSettings({
  tournamentId,
  tournamentName,
  mailConfigured,
  players,
  initial,
}: {
  tournamentId: string;
  tournamentName: string;
  mailConfigured: boolean;
  players: boolean;
  initial: { enabled: boolean; texts: MailTexts };
}) {
  const [enabled, setEnabled] = useState(initial.enabled);
  // im Formular immer den vollständigen Text zeigen (eigener oder Standard)
  const [texts, setTexts] = useState<Record<MailKind, MailText>>(
    () => Object.fromEntries(MAIL_KINDS.map((k) => [k, resolveMailText(initial.texts, k)])) as Record<MailKind, MailText>,
  );
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const update = (k: MailKind, patch: Partial<MailText>) => setTexts((prev) => ({ ...prev, [k]: { ...prev[k], ...patch } }));

  function save() {
    setMsg(null);
    start(async () => {
      const res = await saveTeamMailSettingsAction(tournamentId, { enabled, texts });
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: t.registration.saved });
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{M.settingsTitle}</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{M.settingsIntro}</p>
      </div>
      {!mailConfigured && <Alert kind="info">{M.mailOff}</Alert>}
      <Checkbox label={M.enabled} checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />

      {players && <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.players.settings.mailTexts}</p>}
      {enabled && !players && (
        <>
          <div className="text-sm text-zinc-600 dark:text-zinc-400">
            <span className="font-medium">{M.placeholders}</span>{" "}
            {M.placeholderList.map(([code, label], i) => (
              <span key={code}>
                {i > 0 && " · "}
                <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">{code}</code> {label}
              </span>
            ))}
          </div>
          <div className="flex flex-col gap-3">
            {MAIL_KINDS.map((k) => (
              <MailTextEditor key={k} kind={k} value={texts[k]} tournamentName={tournamentName} onChange={(p) => update(k, p)} />
            ))}
          </div>
        </>
      )}

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button className="w-fit" disabled={pending} onClick={save}>
        {t.common.save}
      </Button>
    </Card>
  );
}

function MailTextEditor({
  kind,
  value,
  tournamentName,
  onChange,
}: {
  kind: MailKind;
  value: MailText;
  tournamentName: string;
  onChange: (patch: Partial<MailText>) => void;
}) {
  const def = DEFAULT_MAIL_TEXTS[kind];
  const customized = value.subject.trim() !== def.subject || value.body.replace(/\r\n/g, "\n").trim() !== def.body;
  const vars = { ...M.example, turnier: tournamentName };
  const info = M.kinds[kind];
  return (
    <details className="group rounded-lg border border-zinc-200 dark:border-zinc-800">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span>
          <span className="font-medium">{info.label}</span>
          {customized && (
            <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-xs text-brand-800 dark:bg-brand-900 dark:text-brand-200">
              {M.customized}
            </span>
          )}
          <span className="block text-xs text-zinc-500">{info.hint}</span>
        </span>
        <span className="text-zinc-400 transition-transform group-open:rotate-180" aria-hidden="true">
          ▾
        </span>
      </summary>
      <div className="grid gap-4 border-t border-zinc-200 p-4 lg:grid-cols-2 dark:border-zinc-800">
        <div className="flex flex-col gap-3">
          <Field label={M.subjectLabel}>
            <Input value={value.subject} maxLength={SUBJECT_MAX} onChange={(e) => onChange({ subject: e.target.value })} />
          </Field>
          <Field label={M.bodyLabel} hint={M.bodyHint}>
            <textarea
              className={cx(inputClass, "min-h-40")}
              rows={7}
              maxLength={BODY_MAX}
              value={value.body}
              onChange={(e) => onChange({ body: e.target.value })}
            />
          </Field>
          {customized && (
            <Button variant="ghost" className="w-fit" onClick={() => onChange({ ...def })}>
              {M.reset}
            </Button>
          )}
        </div>
        <div className="rounded-md border border-dashed border-zinc-300 p-3 text-sm dark:border-zinc-700">
          <p className="mb-2 text-xs text-zinc-500">{M.preview}</p>
          <p className="mb-3 font-semibold">{fillPlaceholders(value.subject || def.subject, vars)}</p>
          {toParagraphs(fillPlaceholders(value.body || def.body, vars)).map((p, i) => (
            <p key={i} className="mb-2 whitespace-pre-line">
              {p}
            </p>
          ))}
          <p className="mt-3 text-xs text-zinc-500">
            {M.when(vars.datum)} · {M.where(vars.ort)} · {M.button}
          </p>
        </div>
      </div>
    </details>
  );
}
