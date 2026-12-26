"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Alert, Field, Input, Select } from "@/components/ui";
import { GENDERS } from "@/lib/domain/playerDraw";
import type { RegistrationField } from "@/lib/domain/registration";
import { t } from "@/i18n/de";
import { registerPlayerAction, type PlayerRegisterState } from "./playerActions";
import { FormEnd, FormExtras, PaymentBox } from "./RegisterForm";

const p = t.publicPage;
const F = t.players.form;

/** Anmeldung einer einzelnen Person; Teams werden später ausgelost */
export function PlayerForm({
  slug,
  fields,
  waitlistOnly,
  notes,
  teamSize,
}: {
  slug: string;
  fields: RegistrationField[];
  waitlistOnly: boolean;
  notes: string | null;
  teamSize: number;
}) {
  // Client-Funktion statt .bind(): Wer vor dem Laden der Seite absendet, dessen Formular reicht React nach.
  // Ein normaler Formular-Post an eine Server Action bliebe hier ohne Bestätigung hängen.
  const [state, action, pending] = useActionState((prev: PlayerRegisterState, data: FormData) => registerPlayerAction(slug, prev, data), undefined);

  if (state && "done" in state) {
    const { name, status, waitlistPos, payment } = state.done;
    return (
      <div className="flex flex-col gap-4">
        {status === "WAITLIST" ? <Alert kind="warning">{F.result.WAITLIST(name, waitlistPos)}</Alert> : <Alert kind="success">{F.result[status](name)}</Alert>}
        {payment && <PaymentBox info={payment} />}
        <Link href={`/t/${slug}`} className="text-sm text-brand-700 hover:underline dark:text-brand-400">
          {p.backToTournament}
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-8">
      {state && "error" in state && <Alert>{state.error}</Alert>}
      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">{F.section}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{F.intro(teamSize)}</p>
        </div>
        <Field label={F.name} htmlFor="name">
          <Input id="name" name="name" autoComplete="name" required maxLength={100} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p.contactEmail} htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </Field>
          <Field label={F.gender} hint={F.genderHint} htmlFor="gender">
            <Select id="gender" name="gender" required defaultValue="">
              <option value="" disabled>
                {F.choose}
              </option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {t.players.gender[g]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="text-xs text-zinc-500">{F.privacy}</p>
      </section>
      <FormExtras fields={fields} />
      <FormEnd notes={notes} pending={pending} submit={waitlistOnly ? p.submitWaitlist : p.submit} />
    </form>
  );
}
