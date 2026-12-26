"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import type { MailSettingsInput } from "@/lib/domain/mailSettings";
import { t } from "@/i18n/de";
import { clearMailSettingsAction, saveMailSettingsAction, sendTestMailAction } from "./mailActions";

const M = t.admin.mail;

export type MailStatus = "app" | "env" | "off" | "broken";

export function MailSettingsForm({
  status,
  hasPassword,
  initial,
}: {
  status: MailStatus;
  /** Es ist ein Passwort gespeichert (es wird nie an den Browser geschickt) */
  hasPassword: boolean;
  initial: Omit<MailSettingsInput, "password">;
}) {
  const [s, setS] = useState<MailSettingsInput>({ ...initial, password: "" });
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const field = (k: keyof MailSettingsInput) => ({
    id: `mail-${k}`,
    value: s[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setS((prev) => ({ ...prev, [k]: e.target.value })),
  });
  const run = (action: () => Promise<{ error?: string; ok?: string }>, after?: () => void) => {
    setMsg(null);
    start(async () => {
      const res = await action();
      if (!res.error) after?.();
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: res.ok ?? "" });
    });
  };
  const saved = status === "app" || status === "broken";
  const dirty = s.password !== "" || (Object.keys(initial) as (keyof typeof initial)[]).some((k) => s[k] !== initial[k]);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveMailSettingsAction(s), () => setS((prev) => ({ ...prev, password: "" })));
      }}
    >
      <Alert kind={status === "app" ? "success" : status === "broken" ? "warning" : "info"}>{M.status[status]}</Alert>
      <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
        <Field label={M.host} htmlFor="mail-host">
          <Input {...field("host")} required placeholder="smtp-relay.brevo.com" autoComplete="off" />
        </Field>
        <Field label={M.port} htmlFor="mail-port">
          <Input {...field("port")} required inputMode="numeric" autoComplete="off" />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-zinc-500">{M.portHint}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={M.user} htmlFor="mail-user" hint={M.userHint}>
          <Input {...field("user")} autoComplete="off" />
        </Field>
        <Field label={M.password} htmlFor="mail-password" hint={hasPassword ? M.passwordKeep : M.passwordHint}>
          <Input {...field("password")} type="password" autoComplete="new-password" placeholder={hasPassword ? "••••••••" : undefined} />
        </Field>
        <Field label={M.fromName} htmlFor="mail-fromName">
          <Input {...field("fromName")} placeholder="TourPlan" autoComplete="off" />
        </Field>
        <Field label={M.fromAddress} htmlFor="mail-fromAddress" hint={M.fromHint}>
          <Input {...field("fromAddress")} required type="email" placeholder="turniere@example.de" autoComplete="off" />
        </Field>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending}>{t.common.save}</Button>
        <Button
          type="button"
          variant="secondary"
          disabled={pending || dirty || (status !== "app" && status !== "env")}
          title={dirty ? M.saveFirst : undefined}
          onClick={() => run(sendTestMailAction)}
        >
          {M.sendTest}
        </Button>
        {saved && (
          <Button
            type="button"
            variant="ghost"
            className="text-red-700 dark:text-red-400"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(M.clearConfirm)) return;
              run(clearMailSettingsAction, () => setS({ host: "", port: "587", user: "", password: "", fromName: "", fromAddress: "" }));
            }}
          >
            {M.clear}
          </Button>
        )}
      </div>
    </form>
  );
}
