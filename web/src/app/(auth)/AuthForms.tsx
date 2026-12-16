"use client";

import { useActionState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { t } from "@/i18n/de";
import Link from "next/link";
import { forgotPasswordAction, loginAction, redeemLinkAction, setupAction, type FormState } from "./actions";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error && <Alert>{state.error}</Alert>}
      <Field label={t.auth.email} htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label={t.auth.password} htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button disabled={pending}>{t.auth.loginButton}</Button>
    </form>
  );
}

function AccountFields({ withAccount, email }: { withAccount: boolean; email?: string | null }) {
  return (
    <>
      {withAccount && (
        <>
          <Field label={t.auth.name} htmlFor="name">
            <Input id="name" name="name" autoComplete="name" required />
          </Field>
          <Field label={t.auth.email} htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" defaultValue={email ?? undefined} required />
          </Field>
        </>
      )}
      <Field label={t.auth.password} htmlFor="password" hint={t.auth.passwordTooShort}>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label={t.auth.passwordRepeat} htmlFor="passwordRepeat">
        <Input id="passwordRepeat" name="passwordRepeat" type="password" autoComplete="new-password" required />
      </Field>
    </>
  );
}

function AccountForm({ action: serverAction, withAccount, button, email }: { action: Action; withAccount: boolean; button: string; email?: string | null }) {
  const [state, action, pending] = useActionState(serverAction, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error && <Alert>{state.error}</Alert>}
      <AccountFields withAccount={withAccount} email={email} />
      <Button disabled={pending}>{button}</Button>
    </form>
  );
}

export function SetupForm() {
  return <AccountForm action={setupAction} withAccount button={t.auth.setupButton} />;
}

export function RedeemForm({ token, purpose, email }: { token: string; purpose: "INVITE" | "PASSWORD_RESET"; email?: string | null }) {
  const isInvite = purpose === "INVITE";
  return (
    <AccountForm
      action={redeemLinkAction.bind(null, token)}
      withAccount={isInvite}
      button={isInvite ? t.auth.inviteButton : t.auth.resetButton}
      email={isInvite ? email : null}
    />
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, undefined);
  if (state?.sentTo) {
    return (
      <div className="flex flex-col gap-4">
        <Alert kind="success">{t.auth.forgotSent(state.sentTo)}</Alert>
        <Link href="/login" className="text-sm text-zinc-500 hover:underline">
          ← {t.auth.backToLogin}
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      {state?.error && <Alert>{state.error}</Alert>}
      <Field label={t.auth.email} htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <Button disabled={pending}>{t.auth.forgotButton}</Button>
      <Link href="/login" className="text-sm text-zinc-500 hover:underline">
        ← {t.auth.backToLogin}
      </Link>
    </form>
  );
}
