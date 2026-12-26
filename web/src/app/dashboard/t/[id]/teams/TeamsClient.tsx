"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Input, cx, inputClass } from "@/components/ui";
import { ExtraFieldInput, formatExtraValue, readExtraFields } from "@/components/ExtraFieldInput";
import { plainLabel, type RegistrationField } from "@/lib/domain/registration";
import { formatDateTime } from "@/lib/format";
import { t } from "@/i18n/de";
import { addTeamsAction, deleteTeamAction, markRefundedAction, setPaidAction, setSeedAction, setTeamStatusAction, updateTeamAction } from "./actions";

type Status = "PENDING" | "CONFIRMED" | "WAITLIST";

export type TeamRow = {
  id: string;
  name: string;
  /** ausgeloste Spieler:innen */
  members: string[];
  contactName: string;
  contactEmail: string;
  status: Status;
  seed: number | null;
  registeredAt: string;
  viaForm: boolean;
  extra: Record<string, string | boolean>;
  paidAt: string | null;
  /** Online-Zahlung: Platz bis dahin reserviert */
  reservedUntil: string | null;
  payUrl: string | null;
  onlinePayment: { id: string; via: string } | null;
};

/** Geldeingang, zu dem es keinen festen Platz gibt */
export type ReviewPayment = { id: string; team: string; amount: string; paidAt: string; via: string; reason: keyof typeof t.onlinePayment.review };

const tt = t.teams;
const O = t.onlinePayment;

export function TeamsClient({
  tournamentId,
  teams,
  fields,
  maxTeams,
  free,
  occupied,
  mailEnabled,
  payment,
  online,
  review,
}: {
  tournamentId: string;
  teams: TeamRow[];
  fields: RegistrationField[];
  maxTeams: number | null;
  free: number | null;
  occupied: number;
  mailEnabled: boolean;
  payment: boolean;
  online: boolean;
  review: ReviewPayment[];
}) {
  const by = (s: Status) => teams.filter((x) => x.status === s);
  const confirmed = by("CONFIRMED").sort(
    (a, b) => (a.seed ?? Infinity) - (b.seed ?? Infinity) || a.registeredAt.localeCompare(b.registeredAt),
  );
  const pending = by("PENDING");
  const waitlist = by("WAITLIST");
  const nextUp = waitlist[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-600 dark:text-zinc-400">
        <span>{tt.count(occupied, maxTeams)}</span>
        {payment && (
          <span>{t.payment.paidCount(confirmed.filter((x) => x.paidAt).length, confirmed.length)}</span>
        )}
        {mailEnabled && <span className="text-xs text-zinc-500">{tt.mailHint}</span>}
      </div>

      {online && (pending.length > 0 || waitlist.length > 0) && <p className="text-xs text-zinc-500">{O.requestHint}</p>}
      {review.length > 0 && <ReviewPayments tournamentId={tournamentId} payments={review} />}

      {nextUp && free !== null && free > 0 && (
        <Alert kind="info">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{tt.freeSlotHint(free, nextUp.name)}</span>
            <StatusButton tournamentId={tournamentId} teamId={nextUp.id} status="CONFIRMED" label={tt.promote} />
          </div>
        </Alert>
      )}
      {maxTeams !== null && occupied > maxTeams && <Alert>{tt.overbooked(occupied - maxTeams)}</Alert>}

      {pending.length > 0 && (
        <Section title={tt.sections.PENDING} count={pending.length}>
          {pending.map((team) => (
            <TeamItem key={team.id} tournamentId={tournamentId} team={team} fields={fields} payment={payment} />
          ))}
        </Section>
      )}

      <Section title={tt.sections.CONFIRMED} count={confirmed.length} hint={tt.seedHint}>
        {confirmed.length === 0 && <p className="py-2 text-sm text-zinc-500">{tt.empty}</p>}
        {confirmed.map((team) => (
          <TeamItem key={team.id} tournamentId={tournamentId} team={team} fields={fields} payment={payment} />
        ))}
      </Section>

      {waitlist.length > 0 && (
        <Section title={tt.sections.WAITLIST} count={waitlist.length}>
          {waitlist.map((team, i) => (
            <TeamItem key={team.id} tournamentId={tournamentId} team={team} fields={fields} payment={payment} waitlistPos={i + 1} />
          ))}
        </Section>
      )}

      <AddTeams tournamentId={tournamentId} />
    </div>
  );
}

function ReviewPayments({ tournamentId, payments }: { tournamentId: string; payments: ReviewPayment[] }) {
  const [pending, start] = useTransition();
  return (
    <Alert kind="warning">
      <p className="font-semibold">{O.reviewTitle}</p>
      <p className="mt-1">{O.reviewHint}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {payments.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-medium">
                {p.team}: {p.amount}
              </span>
              <span className="block text-xs">{[O.review[p.reason], formatDateTime(p.paidAt), p.via].join(" · ")}</span>
            </span>
            <Button variant="secondary" disabled={pending} onClick={() => start(() => markRefundedAction(tournamentId, p.id))}>
              {O.markRefunded}
            </Button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs">{O.refundHint}</p>
    </Alert>
  );
}

function Section({ title, count, hint, children }: { title: string; count: number; hint?: string; children: React.ReactNode }) {
  return (
    <Card className="p-0">
      <div className="border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
        <h2 className="font-semibold">
          {title} <span className="font-normal text-zinc-500">({count})</span>
        </h2>
        {hint && <p className="text-xs text-zinc-500">{hint}</p>}
      </div>
      <ul className="divide-y divide-zinc-200 px-6 dark:divide-zinc-800">{children}</ul>
    </Card>
  );
}

function TeamItem({
  tournamentId,
  team,
  fields,
  payment,
  waitlistPos,
}: {
  tournamentId: string;
  team: TeamRow;
  fields: RegistrationField[];
  payment: boolean;
  waitlistPos?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        {team.status === "CONFIRMED" && <SeedInput tournamentId={tournamentId} team={team} />}
        {waitlistPos && <span className="w-14 text-xs text-zinc-500">{tt.waitlistPos(waitlistPos)}</span>}
        <div className="min-w-0 flex-1 basis-60">
          <div className="font-medium">
            {team.name}
            {team.viaForm && (
              <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-normal text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {tt.viaForm}
              </span>
            )}
            {payment && team.paidAt && (
              <span
                className="ml-2 rounded bg-emerald-100 px-1.5 whitespace-nowrap py-0.5 text-xs font-normal text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                title={[t.payment.paidSince(formatDateTime(team.paidAt)), team.onlinePayment?.via].filter(Boolean).join(" · ")}
              >
                {t.payment.paid}
              </span>
            )}
            {payment && !team.paidAt && team.status === "CONFIRMED" && (
              <span className="ml-2 rounded bg-amber-100 px-1.5 whitespace-nowrap py-0.5 text-xs font-normal text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                {t.payment.unpaid}
              </span>
            )}
            {team.reservedUntil && (
              <span className="ml-2 rounded bg-amber-100 px-1.5 whitespace-nowrap py-0.5 text-xs font-normal text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                {O.awaiting(formatDateTime(team.reservedUntil))}
              </span>
            )}
          </div>
          {team.members.length > 0 && <div className="text-sm">{team.members.join(", ")}</div>}
          <div className="text-xs text-zinc-500">
            {[team.contactName, team.contactEmail].filter(Boolean).join(" · ")}
            {(team.contactName || team.contactEmail) && " · "}
            {tt.registeredAt} {formatDateTime(team.registeredAt)}
            {team.payUrl && (
              <>
                {" · "}
                <a href={team.payUrl} target="_blank" rel="noreferrer" className="underline">
                  {O.payLink}
                </a>
              </>
            )}
          </div>
          {fields.length > 0 && Object.keys(team.extra).length > 0 && (
            <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {fields
                .filter((f) => team.extra[f.id] !== undefined)
                .map((f) => `${plainLabel(f.label)}: ${formatExtraValue(team.extra[f.id])}`)
                .join(" · ")}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {team.status !== "CONFIRMED" && (
            <StatusButton
              tournamentId={tournamentId}
              teamId={team.id}
              status="CONFIRMED"
              label={team.reservedUntil ? O.confirmUnpaid : team.status === "WAITLIST" ? tt.promote : tt.confirm}
            />
          )}
          {team.status !== "WAITLIST" && (
            <StatusButton tournamentId={tournamentId} teamId={team.id} status="WAITLIST" label={tt.toWaitlist} variant="ghost" />
          )}
          {team.onlinePayment && (
            <Button
              variant="ghost"
              title={O.refundHint}
              disabled={pending}
              onClick={() => start(() => markRefundedAction(tournamentId, team.onlinePayment!.id))}
            >
              {O.markRefunded}
            </Button>
          )}
          {payment && !team.onlinePayment && (
            <Button
              variant={team.paidAt ? "ghost" : "secondary"}
              disabled={pending}
              onClick={() => start(() => setPaidAction(tournamentId, team.id, !team.paidAt))}
            >
              {team.paidAt ? t.payment.markUnpaid : t.payment.markPaid}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setEditing((e) => !e)}>
            {tt.edit}
          </Button>
          {confirmDelete ? (
            <>
              <Button variant="danger" disabled={pending} onClick={() => start(() => deleteTeamAction(tournamentId, team.id))}>
                {tt.deleteYes}
              </Button>
              <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
                {t.common.cancel}
              </Button>
            </>
          ) : (
            <Button variant="ghost" className="text-red-700 dark:text-red-400" onClick={() => setConfirmDelete(true)}>
              {tt.delete}
            </Button>
          )}
        </div>
      </div>
      {editing && <EditTeam tournamentId={tournamentId} team={team} fields={fields} onDone={() => setEditing(false)} />}
    </li>
  );
}

function StatusButton({
  tournamentId,
  teamId,
  status,
  label,
  variant = "secondary",
}: {
  tournamentId: string;
  teamId: string;
  status: Status;
  label: string;
  variant?: "secondary" | "ghost";
}) {
  const [pending, start] = useTransition();
  return (
    <Button variant={variant} disabled={pending} onClick={() => start(() => setTeamStatusAction(tournamentId, teamId, status))}>
      {label}
    </Button>
  );
}

function SeedInput({ tournamentId, team }: { tournamentId: string; team: TeamRow }) {
  const [value, setValue] = useState(team.seed?.toString() ?? "");
  const [pending, start] = useTransition();
  const save = () => {
    const seed = value.trim() === "" ? null : parseInt(value, 10);
    if (seed === team.seed || (seed !== null && Number.isNaN(seed))) return;
    start(async () => {
      await setSeedAction(tournamentId, team.id, seed);
    });
  };
  return (
    <input
      aria-label={tt.seed}
      title={tt.seed}
      placeholder="–"
      type="number"
      min={1}
      className={cx(inputClass, "w-16 px-2 py-1 text-center")}
      value={value}
      disabled={pending}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

function EditTeam({
  tournamentId,
  team,
  fields,
  onDone,
}: {
  tournamentId: string;
  team: TeamRow;
  fields: RegistrationField[];
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-3 flex flex-col gap-3 rounded-md bg-zinc-50 p-4 dark:bg-zinc-950"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const res = await updateTeamAction(tournamentId, team.id, {
            name: String(fd.get("name") ?? ""),
            contactName: String(fd.get("contactName") ?? ""),
            contactEmail: String(fd.get("contactEmail") ?? ""),
            extra: readExtraFields(fd),
          });
          if (res.error) setError(res.error);
          else onDone();
        });
      }}
    >
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={tt.name}>
          <Input name="name" defaultValue={team.name} required />
        </Field>
        <Field label={tt.contact}>
          <Input name="contactName" defaultValue={team.contactName} />
        </Field>
        <Field label={tt.email}>
          <Input name="contactEmail" type="email" defaultValue={team.contactEmail} />
        </Field>
      </div>
      {fields.map((f) => (
        <ExtraFieldInput key={f.id} field={f} defaultValue={team.extra[f.id]} enforceRequired={false} />
      ))}
      <div className="flex gap-2">
        <Button disabled={pending}>{t.common.save}</Button>
        <Button type="button" variant="secondary" onClick={onDone}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  );
}

function AddTeams({ tournamentId }: { tournamentId: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card>
      <h2 className="mb-3 font-semibold">{tt.add}</h2>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          start(async () => {
            const res = await addTeamsAction(tournamentId, text);
            if (res.error) setError(res.error);
            else setText("");
          });
        }}
      >
        {error && <Alert>{error}</Alert>}
        <textarea rows={4} className={inputClass} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="text-xs text-zinc-500">{tt.addHint}</p>
        <Button className="w-fit" disabled={pending}>
          {tt.addButton}
        </Button>
      </form>
    </Card>
  );
}
