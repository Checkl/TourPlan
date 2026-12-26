"use client";

import { useState, useTransition, type ReactNode } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Field,
  Input,
  Select,
  buttonClass,
  inputClass,
} from "@/components/ui";
import { Segmented } from "@/components/FormatFields";
import { t } from "@/i18n/de";
import { ImageUpload } from "@/components/ImageUpload";
import { savePrintTextsAction, saveTeamSheetNoteAction } from "./actions";

const P = t.print;

type Option = { id: string; name: string };
type Orientation = "LANDSCAPE" | "PORTRAIT";
type PrintSettings = {
  organizer: string;
  signer: string;
  hasLogo: boolean;
  hasBackground: boolean;
  orientation: Orientation;
};

export function PrintClient({
  tournamentId,
  courts,
  stages,
  teams,
  teamNote,
  pins,
  settings,
}: {
  tournamentId: string;
  courts: Option[];
  stages: Option[];
  teams: Option[];
  teamNote: string;
  pins: boolean;
  settings: PrintSettings;
}) {
  const base = `/print/t/${tournamentId}`;
  const teamCount = teams.length;
  return (
    <div className="flex flex-col gap-8">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{P.intro}</p>
      <PrintSection
        title={P.sections.before.title}
        hint={P.sections.before.hint}
      >
        <PrintCard
          title={P.participants.title}
          hint={P.participants.hint}
          action={`${base}/teilnehmer`}
        >
          <div className="flex flex-col gap-2">
            <Checkbox
              name="kontakt"
              value="1"
              defaultChecked
              label={P.participants.withContact}
            />
            <Checkbox
              name="anwesend"
              value="1"
              defaultChecked
              label={P.participants.withCheckin}
            />
            <Checkbox
              name="angaben"
              value="1"
              label={P.participants.withExtra}
            />
            <Checkbox
              name="wartend"
              value="1"
              label={P.participants.withPending}
            />
            <Checkbox
              name="warteliste"
              value="1"
              label={P.participants.withWaitlist}
            />
          </div>
        </PrintCard>
        <PrintCard
          title={P.teamSheets.title}
          hint={P.teamSheets.hint}
          action={`${base}/teams`}
          onSubmit={(data) => void saveTeamSheetNoteAction(tournamentId, String(data.get("hinweis") ?? ""))}
        >
          <Field label={P.teamSheets.team}>
            <Select name="team" defaultValue="">
              <option value="">{P.all}</option>
              {teams.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={P.teamSheets.noteLabel} hint={P.teamSheets.noteHint}>
            <textarea
              name="hinweis"
              className={inputClass}
              rows={3}
              maxLength={600}
              placeholder={P.teamSheets.notePlaceholder}
              defaultValue={teamNote}
            />
          </Field>
        </PrintCard>
        {pins && (
          <PrintCard
            title={P.pins.title}
            hint={P.pins.hint}
            action={`${base}/pins`}
          />
        )}
      </PrintSection>
      <PrintSection
        title={P.sections.during.title}
        hint={P.sections.during.hint}
      >
        <PrintCard
          title={P.courts.title}
          hint={P.courts.hint}
          action={`${base}/felder`}
        >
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

        <PrintCard
          title={P.sheets.title}
          hint={P.sheets.hint}
          action={`${base}/boegen`}
        >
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

        <PrintCard
          title={P.schedule.title}
          hint={P.schedule.hint}
          action={`${base}/spielplan`}
        />
      </PrintSection>
      <PrintSection title={P.sections.after.title} hint={P.sections.after.hint}>
        <PrintCard
          title={P.final.title}
          hint={P.final.hint}
          action={`${base}/endstand`}
        />
        <PrintCard
          title={P.certificates.title}
          hint={P.certificates.hint}
          action={`${base}/urkunden`}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label={P.certificates.from}>
              <Input
                type="number"
                name="von"
                min={1}
                max={Math.max(1, teamCount)}
                defaultValue={1}
                required
              />
            </Field>
            <Field label={P.certificates.to}>
              <Input
                type="number"
                name="bis"
                min={1}
                max={Math.max(1, teamCount)}
                defaultValue={Math.min(3, Math.max(1, teamCount))}
                required
              />
            </Field>
          </div>
        </PrintCard>

        <Settings tournamentId={tournamentId} initial={settings} />
      </PrintSection>
    </div>
  );
}

function PrintSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{hint}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">{children}</div>
    </section>
  );
}

function PrintCard({
  title,
  hint,
  action,
  onSubmit,
  children,
}: {
  title: string;
  hint: string;
  action: string;
  onSubmit?: (data: FormData) => void;
  children?: ReactNode;
}) {
  return (
    <Card className="p-4">
      <form
        method="get"
        action={action}
        target="_blank"
        onSubmit={onSubmit && ((e) => onSubmit(new FormData(e.currentTarget)))}
        className="flex h-full flex-col gap-3"
      >
        <h3 className="font-semibold">{title}</h3>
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
      <Checkbox
        checked={only}
        onChange={(e) => setOnly(e.target.checked)}
        label={P.sheets.onlyOpen}
      />
      {!only && <input type="hidden" name="alle" value="1" />}
    </>
  );
}

function Settings({
  tournamentId,
  initial,
}: {
  tournamentId: string;
  initial: PrintSettings;
}) {
  const S = P.settings;
  const [organizer, setOrganizer] = useState(initial.organizer);
  const [signer, setSigner] = useState(initial.signer);
  const [orientation, setOrientation] = useState<Orientation>(
    initial.orientation,
  );
  const [msg, setMsg] = useState<{
    kind: "error" | "success";
    text: string;
  } | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      const res = await savePrintTextsAction(
        tournamentId,
        organizer,
        signer,
        orientation,
      );
      setMsg(
        res.error
          ? { kind: "error", text: res.error }
          : { kind: "success", text: S.saved },
      );
    });

  return (
    <Card className="flex flex-col gap-5 p-4 md:col-span-2">
      <h2 className="font-semibold">{S.title}</h2>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Field label={S.orientation}>
            <Segmented
              value={orientation}
              onChange={setOrientation}
              options={[
                ["LANDSCAPE", S.landscape],
                ["PORTRAIT", S.portrait],
              ]}
            />
          </Field>
          <Field label={S.organizer} htmlFor="print-organizer">
            <Input
              id="print-organizer"
              value={organizer}
              maxLength={200}
              onChange={(e) => setOrganizer(e.target.value)}
            />
          </Field>
          <Field label={S.signer} htmlFor="print-signer">
            <Input
              id="print-signer"
              value={signer}
              maxLength={100}
              onChange={(e) => setSigner(e.target.value)}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={pending} onClick={save}>
              {S.save}
            </Button>
            <a
              href={`/print/t/${tournamentId}/urkunden?vorschau=1`}
              target="_blank"
              title={S.previewHint}
              className={buttonClass("secondary")}
            >
              {S.preview} ↗
            </a>
          </div>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        </div>
        <div className="flex flex-col gap-5">
          <ImageUpload
            failedText={S.errors.failed}
            label={S.background}
            hint={S.backgroundHint(orientation === "PORTRAIT")}
            url={`/print/t/${tournamentId}/hintergrund`}
            field="bild"
            maxBytes={5 * 1024 * 1024}
            sizeError={S.errors.bgSize}
            present={initial.hasBackground}
            emptyText={S.noBackground}
            uploadLabel={S.backgroundUpload}
            removeLabel={S.backgroundRemove}
            previewClass="max-h-40"
          />
          <ImageUpload
            failedText={S.errors.failed}
            label={S.logo}
            hint={`${S.logoHint} ${S.logoUsage}`}
            url={`/print/t/${tournamentId}/logo`}
            field="logo"
            maxBytes={1024 * 1024}
            sizeError={S.errors.size}
            present={initial.hasLogo}
            emptyText={S.noLogo}
            uploadLabel={S.logoUpload}
            removeLabel={S.logoRemove}
            previewClass="max-h-24"
          />
        </div>
      </div>
    </Card>
  );
}

/** Bild hochladen, anzeigen und entfernen (Logo bzw. Urkunden-Hintergrund) */
