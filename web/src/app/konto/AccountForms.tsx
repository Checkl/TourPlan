"use client";

import { useActionState, useState, useTransition } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { t } from "@/i18n/de";
import { changePasswordAction, logoutOthersAction } from "./actions";

const A = t.account;

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="flex max-w-sm flex-col gap-4" key={state?.ok ? "done" : "form"}>
      {/* für Passwort-Manager: zu welchem Konto das Passwort gehört */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert kind="success">{state.ok}</Alert>}
      <Field label={A.current} htmlFor="current">
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label={A.newPassword} htmlFor="password" hint={t.auth.passwordTooShort}>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label={A.repeat} htmlFor="passwordRepeat">
        <Input id="passwordRepeat" name="passwordRepeat" type="password" autoComplete="new-password" required />
      </Field>
      <Button className="w-fit" disabled={pending}>
        {A.change}
      </Button>
    </form>
  );
}

export function LogoutOthersButton() {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      {msg && <Alert kind="success">{msg}</Alert>}
      <Button
        variant="secondary"
        className="w-fit"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await logoutOthersAction();
            setMsg(res.ok ?? null);
          })
        }
      >
        {A.logoutOthers}
      </Button>
    </div>
  );
}
