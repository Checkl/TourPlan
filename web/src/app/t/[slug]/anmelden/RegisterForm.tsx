"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ExtraFieldInput } from "@/components/ExtraFieldInput";
import type { RegistrationField } from "@/lib/domain/registration";
import { t } from "@/i18n/de";
import { registerTeamAction } from "./actions";

const p = t.publicPage;

export function RegisterForm({ slug, fields, waitlistOnly }: { slug: string; fields: RegistrationField[]; waitlistOnly: boolean }) {
  const [state, action, pending] = useActionState(registerTeamAction.bind(null, slug), undefined);

  if (state && "done" in state) {
    const { team, status, waitlistPos } = state.done;
    return (
      <div className="flex flex-col gap-4">
        <Alert kind="success">
          {status === "WAITLIST" ? p.result.WAITLIST(team, waitlistPos) : p.result[status](team)}
        </Alert>
        <Link href={`/t/${slug}`} className="text-sm text-brand-700 hover:underline dark:text-brand-400">
          {p.backToTournament}
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      {waitlistOnly && <Alert kind="info">{p.state.WAITLIST_ONLY}</Alert>}
      {state && "error" in state && <Alert>{state.error}</Alert>}
      <Field label={p.teamName} htmlFor="teamName">
        <Input id="teamName" name="teamName" required maxLength={100} />
      </Field>
      <Field label={p.contactName} htmlFor="contactName">
        <Input id="contactName" name="contactName" autoComplete="name" required maxLength={100} />
      </Field>
      <Field label={p.contactEmail} htmlFor="contactEmail">
        <Input id="contactEmail" name="contactEmail" type="email" autoComplete="email" required />
      </Field>
      {fields.map((f) => (
        <ExtraFieldInput key={f.id} field={f} />
      ))}
      {/* Honeypot gegen Spam: für Menschen unsichtbar */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p className="text-xs text-zinc-500">
        {p.required} · {p.privacy}
      </p>
      <Button disabled={pending}>{waitlistOnly ? p.submitWaitlist : p.submit}</Button>
    </form>
  );
}
