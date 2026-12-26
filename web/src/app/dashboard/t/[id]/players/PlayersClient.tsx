"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Alert, Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { formatExtraValue } from "@/components/ExtraFieldInput";
import { GENDERS, LEVELS, type Gender, type PlayerLevel } from "@/lib/domain/playerDraw";
import { plainLabel, type RegistrationField } from "@/lib/domain/registration";
import { formatDateTime } from "@/lib/format";
import { t } from "@/i18n/de";
import {
  addPlayerAction,
  deletePlayerAction,
  setLevelAction,
  setPlayerPaidAction,
  setPlayerStatusAction,
  setPlayerTeamAction,
  updatePlayerAction,
  type PlayerInput,
} from "./actions";

type Status = "PENDING" | "CONFIRMED" | "WAITLIST";
export type PlayerRow = {
  id: string;
  name: string;
  email: string;
  gender: Gender;
  level: PlayerLevel | null;
  status: Status;
  registeredAt: string;
  viaForm: boolean;
  extra: Record<string, string | boolean>;
  paidAt: string | null;
  teamId: string | null;
};
type TeamOption = { id: string; name: string };

const P = t.players;
const M = P.manage;
const tt = t.teams;

export function PlayersClient({
  tournamentId,
  players,
  teams,
  fields,
  maxPlayers,
  free,
  occupied,
  mailEnabled,
  payment,
}: {
  tournamentId: string;
  players: PlayerRow[];
  teams: TeamOption[];
  fields: RegistrationField[];
  maxPlayers: number | null;
  free: number | null;
  occupied: number;
  mailEnabled: boolean;
  payment: boolean;
}) {
  const by = (s: Status) => players.filter((x) => x.status === s);
  const confirmed = by("CONFIRMED");
  const waitlist = by("WAITLIST");
  const nextUp = waitlist[0];
  const section = (s: Status, list: PlayerRow[], hint?: string) => (
    <Card className="p-0 sm:p-0">
      <div className="border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
        <h2 className="font-semibold">
          {P.sections[s]} <span className="font-normal text-zinc-500">({list.length})</span>
        </h2>
        {hint && <p className="text-xs text-zinc-500">{hint}</p>}
      </div>
      <ul className="divide-y divide-zinc-200 px-6 dark:divide-zinc-800">
        {list.length === 0 && <li className="py-3 text-sm text-zinc-500">{M.empty}</li>}
        {list.map((x) => (
          <PlayerItem key={x.id} tournamentId={tournamentId} player={x} teams={teams} fields={fields} payment={payment} />
        ))}
      </ul>
    </Card>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-600 dark:text-zinc-400">
        <span>{M.count(occupied, maxPlayers)}</span>
        {payment && <span>{M.paidCount(confirmed.filter((x) => x.paidAt).length, confirmed.length)}</span>}
        {mailEnabled && <span className="text-xs text-zinc-500">{M.mailHint}</span>}
      </div>
      {nextUp && free !== null && free > 0 && <Alert kind="info">{M.freeSlotHint(free, nextUp.name)}</Alert>}
      {maxPlayers !== null && occupied > maxPlayers && <Alert>{M.overbooked(occupied - maxPlayers)}</Alert>}
      {by("PENDING").length > 0 && section("PENDING", by("PENDING"))}
      {section("CONFIRMED", confirmed, M.levelHint)}
      {waitlist.length > 0 && section("WAITLIST", waitlist)}
      <AddPlayer tournamentId={tournamentId} />
    </div>
  );
}

function LevelSelect({ value, label, disabled, onChange }: { value: PlayerLevel | null; label: string; disabled?: boolean; onChange: (l: PlayerLevel | null) => void }) {
  return (
    <Select aria-label={label} title={P.levelLabel} className="w-44" disabled={disabled} value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as PlayerLevel | null)}>
      <option value="">{P.levelNone}</option>
      {LEVELS.map((l) => (
        <option key={l} value={l}>
          {P.level[l]}
        </option>
      ))}
    </Select>
  );
}

function PlayerItem({ tournamentId, player, teams, fields, payment }: { tournamentId: string; player: PlayerRow; teams: TeamOption[]; fields: RegistrationField[]; payment: boolean }) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>) => start(async () => void (await fn()));
  const badge = (text: string, style: string) => <span className={cx("ml-2 rounded px-1.5 py-0.5 text-xs font-normal whitespace-nowrap", style)}>{text}</span>;
  const extra = fields.filter((f) => player.extra[f.id] !== undefined);

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <div className="font-medium">
            {player.name}
            {badge(P.gender[player.gender], "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400")}
            {payment && player.paidAt && badge(t.payment.paid, "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300")}
            {payment && !player.paidAt && player.status === "CONFIRMED" && badge(t.payment.unpaid, "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300")}
          </div>
          <div className="text-xs text-zinc-500">{[player.email, `${tt.registeredAt} ${formatDateTime(player.registeredAt)}`].filter(Boolean).join(" · ")}</div>
          {extra.length > 0 && (
            <div className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{extra.map((f) => `${plainLabel(f.label)}: ${formatExtraValue(player.extra[f.id])}`).join(" · ")}</div>
          )}
        </div>
        <LevelSelect label={M.levelOf(player.name)} value={player.level} disabled={pending} onChange={(l) => run(() => setLevelAction(tournamentId, player.id, l))} />
        {teams.length > 0 && player.status === "CONFIRMED" && (
          <Select
            aria-label={M.teamOf(player.name)}
            className="w-36"
            disabled={pending}
            value={player.teamId ?? ""}
            onChange={(e) => run(() => setPlayerTeamAction(tournamentId, player.id, e.target.value || null))}
          >
            <option value="">{M.noTeam}</option>
            {teams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        )}
        <div className="flex flex-wrap gap-1">
          {player.status !== "CONFIRMED" && (
            <Button variant="secondary" disabled={pending} onClick={() => run(() => setPlayerStatusAction(tournamentId, player.id, "CONFIRMED"))}>
              {player.status === "WAITLIST" ? tt.promote : tt.confirm}
            </Button>
          )}
          {player.status !== "WAITLIST" && (
            <Button variant="ghost" disabled={pending} onClick={() => run(() => setPlayerStatusAction(tournamentId, player.id, "WAITLIST"))}>
              {tt.toWaitlist}
            </Button>
          )}
          {payment && (
            <Button variant={player.paidAt ? "ghost" : "secondary"} disabled={pending} onClick={() => run(() => setPlayerPaidAction(tournamentId, player.id, !player.paidAt))}>
              {player.paidAt ? t.payment.markUnpaid : t.payment.markPaid}
            </Button>
          )}
          <Button variant="ghost" onClick={() => setEditing((e) => !e)}>
            {tt.edit}
          </Button>
          {confirmDelete ? (
            <>
              <Button variant="danger" disabled={pending} onClick={() => run(() => deletePlayerAction(tournamentId, player.id))}>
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
      {editing && (
        <div className="mt-3 rounded-md bg-zinc-50 p-4 dark:bg-zinc-950">
          <PlayerFields initial={player} submit={t.common.save} onSubmit={(d) => updatePlayerAction(tournamentId, player.id, d)} onDone={() => setEditing(false)}>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              {t.common.cancel}
            </Button>
          </PlayerFields>
        </div>
      )}
    </li>
  );
}

function PlayerFields({
  initial,
  submit,
  onSubmit,
  onDone,
  extra,
  children,
}: {
  initial?: PlayerInput;
  submit: string;
  onSubmit: (d: PlayerInput) => Promise<{ error?: string }>;
  onDone: () => void;
  extra?: ReactNode;
  children?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        start(async () => {
          const res = await onSubmit({ name: String(fd.get("name")), email: String(fd.get("email")), gender: fd.get("gender") as Gender });
          setError(res.error ?? null);
          if (!res.error) {
            if (!initial) form.reset();
            onDone();
          }
        });
      }}
    >
      {error && <Alert>{error}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label={M.name}>
          <Input name="name" defaultValue={initial?.name} required maxLength={100} />
        </Field>
        <Field label={M.email}>
          <Input name="email" type="email" defaultValue={initial?.email} />
        </Field>
        <Field label={M.gender}>
          <Select name="gender" required defaultValue={initial?.gender ?? ""}>
            <option value="" disabled>
              {P.form.choose}
            </option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {P.gender[g]}
              </option>
            ))}
          </Select>
        </Field>
        {extra}
      </div>
      <div className="flex gap-2">
        <Button disabled={pending}>{submit}</Button>
        {children}
      </div>
    </form>
  );
}

function AddPlayer({ tournamentId }: { tournamentId: string }) {
  const [level, setLevel] = useState<PlayerLevel | null>(null);
  return (
    <Card>
      <h2 className="font-semibold">{M.add}</h2>
      <p className="mb-3 text-xs text-zinc-500">{M.addHint}</p>
      <PlayerFields
        submit={tt.addButton}
        onSubmit={(d) => addPlayerAction(tournamentId, d, level)}
        onDone={() => setLevel(null)}
        extra={
          <Field label={P.levelLabel}>
            <LevelSelect label={P.levelLabel} value={level} onChange={setLevel} />
          </Field>
        }
      />
    </Card>
  );
}
