"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, Select } from "@/components/ui";
import { t } from "@/i18n/de";
import { savePrintTextsAction } from "./actions";

const P = t.print;

type Option = { id: string; name: string };

export function PrintClient({
  tournamentId,
  courts,
  stages,
  teamCount,
  settings,
}: {
  tournamentId: string;
  courts: Option[];
  stages: Option[];
  teamCount: number;
  settings: { organizer: string; signer: string; hasLogo: boolean };
}) {
  const base = `/print/t/${tournamentId}`;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{P.intro}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <PrintCard title={P.courts.title} hint={P.courts.hint} action={`${base}/felder`}>
          <Field label={P.courts.court}>
            <Select name="feld" defaultValue="">
              <option value="">{P.all}</option>
              {courts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Checkbox name="ergebnisse" value="1" label={P.courts.withResults} />
        </PrintCard>

        <PrintCard title={P.sheets.title} hint={P.sheets.hint} action={`${base}/boegen`}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={P.sheets.stage}>
              <Select name="phase" defaultValue="">
                <option value="">{P.all}</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={P.courts.court}>
              <Select name="feld" defaultValue="">
                <option value="">{P.all}</option>
                {courts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <OnlyOpen />
        </PrintCard>

        <PrintCard title={P.schedule.title} hint={P.schedule.hint} action={`${base}/spielplan`} />
        <PrintCard title={P.final.title} hint={P.final.hint} action={`${base}/endstand`} />

        <PrintCard title={P.certificates.title} hint={P.certificates.hint} action={`${base}/urkunden`}>
          <div className="grid grid-cols-2 gap-3">
            <Field label={P.certificates.from}>
              <Input type="number" name="von" min={1} max={Math.max(1, teamCount)} defaultValue={1} required />
            </Field>
            <Field label={P.certificates.to}>
              <Input type="number" name="bis" min={1} max={Math.max(1, teamCount)} defaultValue={Math.min(3, Math.max(1, teamCount))} required />
            </Field>
          </div>
        </PrintCard>

        <Settings tournamentId={tournamentId} initial={settings} />
      </div>
    </div>
  );
}

function PrintCard({ title, hint, action, children }: { title: string; hint: string; action: string; children?: ReactNode }) {
  return (
    <Card className="p-4">
      <form method="get" action={action} target="_blank" className="flex h-full flex-col gap-3">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{hint}</p>
        {children}
        <Button type="submit" variant="secondary" className="mt-auto w-fit">
          {P.open} ↗
        </Button>
      </form>
    </Card>
  );
}

/** „Nur Spiele ohne Ergebnis“ – angehakt (Standard) heißt: kein Parameter, sonst ?alle=1 */
function OnlyOpen() {
  const [only, setOnly] = useState(true);
  return (
    <>
      <Checkbox checked={only} onChange={(e) => setOnly(e.target.checked)} label={P.sheets.onlyOpen} />
      {!only && <input type="hidden" name="alle" value="1" />}
    </>
  );
}

function Settings({ tournamentId, initial }: { tournamentId: string; initial: { organizer: string; signer: string; hasLogo: boolean } }) {
  const S = P.settings;
  const router = useRouter();
  const [organizer, setOrganizer] = useState(initial.organizer);
  const [signer, setSigner] = useState(initial.signer);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [pending, start] = useTransition();
  const logoUrl = `/print/t/${tournamentId}/logo`;

  const upload = (file: File) =>
    start(async () => {
      setMsg(null);
      if (file.size > 1024 * 1024) return setMsg({ kind: "error", text: S.errors.size });
      const fd = new FormData();
      fd.set("logo", file);
      const res = await fetch(logoUrl, { method: "POST", body: fd }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { error?: string } | null;
      if (!res?.ok) return setMsg({ kind: "error", text: body?.error ?? S.errors.failed });
      setVersion((v) => v + 1);
      router.refresh();
    });
  const remove = () =>
    start(async () => {
      await fetch(logoUrl, { method: "DELETE" });
      router.refresh();
    });
  const save = () =>
    start(async () => {
      const res = await savePrintTextsAction(tournamentId, organizer, signer);
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: S.saved });
    });

  return (
    <Card className="flex flex-col gap-3 p-4 md:col-span-2">
      <h2 className="font-semibold">{S.title}</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={S.logo} hint={S.logoHint}>
          <div className="flex flex-col gap-2">
            {initial.hasLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- Logo aus der Datenbank
              <img src={`${logoUrl}?v=${version}`} alt="" className="max-h-24 w-fit rounded border border-zinc-200 bg-white object-contain p-1" />
            ) : (
              <p className="text-sm text-zinc-500">{S.noLogo}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label className="cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
                {S.logoUpload}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  disabled={pending}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) upload(f);
                  }}
                />
              </label>
              {initial.hasLogo && (
                <Button variant="ghost" disabled={pending} onClick={remove}>
                  {S.logoRemove}
                </Button>
              )}
            </div>
          </div>
        </Field>
        <div className="flex flex-col gap-3">
          <Field label={S.organizer} htmlFor="print-organizer">
            <Input id="print-organizer" value={organizer} maxLength={200} onChange={(e) => setOrganizer(e.target.value)} />
          </Field>
          <Field label={S.signer} htmlFor="print-signer">
            <Input id="print-signer" value={signer} maxLength={100} onChange={(e) => setSigner(e.target.value)} />
          </Field>
          <Button className="w-fit" disabled={pending} onClick={save}>
            {S.save}
          </Button>
        </div>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </Card>
  );
}
