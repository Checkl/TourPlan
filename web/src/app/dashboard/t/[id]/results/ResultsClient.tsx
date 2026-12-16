"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Select, cx } from "@/components/ui";
import { ResultForm } from "@/components/ResultForm";
import type { MatchFormat } from "@/lib/domain/settings";
import type { MatchRow } from "@/lib/results";
import { t } from "@/i18n/de";
import { regenerateCodesAction, saveCodeSettingsAction, saveResultAction } from "./actions";

const R = t.results;

type Formats = Record<string, { format: MatchFormat; knockout: boolean }>;
type CodeSettings = { mode: "ADMIN_ONLY" | "CODES"; type: "COURT" | "TEAM"; codes: { name: string; code: string | null }[] };

export function ResultsClient({
  tournamentId,
  rows,
  formats,
  codeSettings,
}: {
  tournamentId: string;
  rows: MatchRow[];
  formats: Formats;
  codeSettings: CodeSettings;
}) {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const visible = onlyOpen ? rows.filter((r) => !r.finished) : rows;

  return (
    <div className="flex flex-col gap-6">
      <CodesCard tournamentId={tournamentId} settings={codeSettings} />

      <div className="flex gap-1">
        {[true, false].map((open) => (
          <Button key={String(open)} variant={onlyOpen === open ? "primary" : "secondary"} onClick={() => setOnlyOpen(open)}>
            {open ? R.filterOpen : R.filterAll} ({open ? rows.filter((r) => !r.finished).length : rows.length})
          </Button>
        ))}
      </div>

      {rows.length === 0 && <p className="text-sm text-zinc-500">{R.noMatches}</p>}
      <ul className="flex flex-col gap-2">
        {visible.map((r) => (
          <li key={r.dbId}>
            <Card className={cx("flex flex-col gap-3 p-4", editing === r.dbId && "border-brand-500")}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-zinc-500">
                    {[r.number ? t.schedule.match(r.number) : R.unscheduled, r.time, r.court, r.title].filter(Boolean).join(" · ")}
                  </div>
                  <div className="font-medium">
                    {r.a} <span className="text-zinc-400">{t.schedule.vs}</span> {r.b}
                  </div>
                  {r.referee && <div className="text-xs text-zinc-500">{R.referee(r.referee)}</div>}
                  {r.finished && r.enteredBy && <div className="text-xs text-zinc-500">{R.enteredBy(r.enteredBy, r.enteredAt ?? "")}</div>}
                </div>
                <div className="flex items-center gap-3">
                  {r.result && <span className="font-display tabular-nums text-sm font-semibold">{r.result}</span>}
                  {editing !== r.dbId &&
                    (r.teamsKnown ? (
                      <Button variant={r.finished ? "secondary" : "primary"} onClick={() => setEditing(r.dbId)}>
                        {r.finished ? R.edit : R.enter}
                      </Button>
                    ) : (
                      <span className="text-xs text-zinc-500">{R.teamsUnknown}</span>
                    ))}
                </div>
              </div>
              {editing === r.dbId && (
                <>
                  <ResultForm
                    format={formats[r.stageId].format}
                    knockout={formats[r.stageId].knockout}
                    teamA={r.a}
                    teamB={r.b}
                    initial={r.sets}
                    onSubmit={(sets, o) => saveResultAction(tournamentId, r.dbId, sets, o.force, o.confirmCascade)}
                    onDone={() => setEditing(null)}
                    onCancel={() => setEditing(null)}
                  />
                  {r.finished && <ClearResult tournamentId={tournamentId} matchId={r.dbId} onDone={() => setEditing(null)} />}
                </>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </div>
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

function CodesCard({ tournamentId, settings }: { tournamentId: string; settings: CodeSettings }) {
  const C = R.codes;
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(settings.mode);
  const [type, setType] = useState(settings.type);
  const [confirming, setConfirming] = useState(false);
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
          <Button
            className="w-fit"
            disabled={pending || (mode === settings.mode && type === settings.type)}
            onClick={() => start(async () => void (await saveCodeSettingsAction(tournamentId, mode, type)))}
          >
            {C.save}
          </Button>
          {settings.mode === "CODES" ? (
            <>
              <p className="text-xs text-zinc-500">{C.hint}</p>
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
              {confirming ? (
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  {C.regenerateConfirm}
                  <Button
                    variant="danger"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        await regenerateCodesAction(tournamentId);
                        setConfirming(false);
                      })
                    }
                  >
                    {t.common.yes}
                  </Button>
                  <Button variant="ghost" onClick={() => setConfirming(false)}>
                    {t.common.no}
                  </Button>
                </span>
              ) : (
                <Button variant="secondary" className="w-fit" onClick={() => setConfirming(true)}>
                  {C.regenerate}
                </Button>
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
