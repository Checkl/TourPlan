"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { t } from "@/i18n/de";
import { addMemberAction, deleteTournamentAction, removeMemberAction } from "./actions";

export function AddMemberForm({ tournamentId }: { tournamentId: string }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await addMemberAction(tournamentId, email);
          if (res.error) setError(res.error);
          else setEmail("");
        });
      }}
    >
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          type="email"
          required
          placeholder={t.auth.email}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Button disabled={pending}>{t.tournament.addMember}</Button>
      </div>
      <p className="text-xs text-zinc-500">{t.tournament.addMemberHint}</p>
    </form>
  );
}

export function RemoveMemberButton({ tournamentId, userId }: { tournamentId: string; userId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" disabled={pending} onClick={() => start(() => removeMemberAction(tournamentId, userId))}>
      {t.common.remove}
    </Button>
  );
}

export function DeleteTournament({ tournamentId }: { tournamentId: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open) {
    return (
      <Button variant="danger" onClick={() => setOpen(true)}>
        {t.tournament.deleteTournament}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">{t.tournament.deleteConfirm}</p>
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" value={name} onChange={(e) => setName(e.target.value)} />
        <Button
          variant="danger"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await deleteTournamentAction(tournamentId, name);
              if (res?.error) setError(res.error);
            })
          }
        >
          {t.tournament.deleteTournament}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>
          {t.common.cancel}
        </Button>
      </div>
    </div>
  );
}
