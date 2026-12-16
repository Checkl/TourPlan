"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { t } from "@/i18n/de";
import { createInviteAction, createResetLinkAction, revokeLinkAction, setAdminAction } from "./actions";

function LinkBox({ text, token }: { text: string; token: string }) {
  const url = `${window.location.origin}/link/${token}`;
  const [copied, setCopied] = useState(false);
  return (
    <Alert kind="success">
      <p className="mb-2">{text}</p>
      <div className="flex gap-2">
        <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        <Button
          type="button"
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? t.common.copied : t.common.copy}
        </Button>
      </div>
      <p className="mt-2 text-xs">{t.admin.linkOnlyOnce}</p>
    </Alert>
  );
}

export function InviteCreator() {
  const [note, setNote] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await createInviteAction(note);
            setToken(res.token);
            setNote("");
          });
        }}
      >
        <Input
          className="max-w-xs"
          placeholder={t.admin.inviteNote}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button disabled={pending}>{t.admin.createInvite}</Button>
      </form>
      {token && <LinkBox text={t.admin.inviteCreated} token={token} />}
    </div>
  );
}

export function UserActions({ userId, name, isAdmin, isSelf }: { userId: string; name: string; isAdmin: boolean; isSelf: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() => start(async () => setToken((await createResetLinkAction(userId)).token))}
        >
          {t.admin.resetPassword}
        </Button>
        {!isSelf && (
          <Button variant="ghost" disabled={pending} onClick={() => start(() => setAdminAction(userId, !isAdmin))}>
            {isAdmin ? t.admin.removeAdmin : t.admin.makeAdmin}
          </Button>
        )}
      </div>
      {token && (
        <div className="w-full max-w-xl text-left">
          <LinkBox text={t.admin.resetCreated(name)} token={token} />
        </div>
      )}
    </div>
  );
}

export function RevokeButton({ linkId }: { linkId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" disabled={pending} onClick={() => start(() => revokeLinkAction(linkId))}>
      {t.admin.revoke}
    </Button>
  );
}
