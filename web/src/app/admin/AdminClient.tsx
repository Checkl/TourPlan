"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Input } from "@/components/ui";
import { t } from "@/i18n/de";
import { createInviteAction, createResetLinkAction, revokeLinkAction, setAdminAction, type InviteResult } from "./actions";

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

export function InviteCreator({ mailEnabled }: { mailEnabled: boolean }) {
  const [note, setNote] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<InviteResult | null>(null);
  const [showLink, setShowLink] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await createInviteAction(note, email);
            setResult(res);
            setShowLink(false);
            if (!("error" in res)) {
              setNote("");
              setEmail("");
            }
          });
        }}
      >
        <Input
          className="max-w-xs"
          type="email"
          placeholder={t.admin.inviteEmail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input className="max-w-xs" placeholder={t.admin.inviteNote} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button disabled={pending}>{email.trim() && mailEnabled ? t.admin.inviteSend : t.admin.createInvite}</Button>
      </form>
      {!mailEnabled && <p className="text-xs text-zinc-500">{t.admin.mailOff}</p>}
      {result && "error" in result && <Alert>{result.error}</Alert>}
      {result && "token" in result && result.mail === "sent" && (
        <>
          <Alert kind="success">{t.admin.inviteSent(result.email!)}</Alert>
          {showLink ? (
            <LinkBox text={t.admin.inviteCreated} token={result.token} />
          ) : (
            <button type="button" className="w-fit text-sm text-zinc-500 hover:underline" onClick={() => setShowLink(true)}>
              {t.admin.inviteLinkAlso}
            </button>
          )}
        </>
      )}
      {result && "token" in result && result.mail === "failed" && <LinkBox text={t.admin.inviteSendFailed(result.email!)} token={result.token} />}
      {result && "token" in result && (result.mail === "off" || result.mail === "none") && <LinkBox text={t.admin.inviteCreated} token={result.token} />}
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
