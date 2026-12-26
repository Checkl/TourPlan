"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { Alert, Button, Field, Input } from "@/components/ui";
import { ExtraFieldInput } from "@/components/ExtraFieldInput";
import { LinkedText } from "@/components/LinkedText";
import type { RegistrationField } from "@/lib/domain/registration";
import { t } from "@/i18n/de";
import type { PaymentInfo } from "@/lib/transferInfo";
import { registerTeamAction, type RegisterState } from "./actions";

const p = t.publicPage;

export function RegisterForm({
  slug,
  fields,
  waitlistOnly,
  notes,
  onlineFee,
}: {
  slug: string;
  fields: RegistrationField[];
  waitlistOnly: boolean;
  notes: string | null;
  /** Startgeld per Online-Zahlung; now = direkt nach dem Absenden */
  onlineFee: { amount: string; now: boolean } | null;
}) {
  // Client-Funktion statt .bind(): Wer vor dem Laden der Seite absendet, dessen Formular reicht React nach.
  // Ein normaler Formular-Post an eine Server Action bliebe hier ohne Bestätigung hängen.
  const [state, action, pending] = useActionState((prev: RegisterState, data: FormData) => registerTeamAction(slug, prev, data), undefined);

  if (state && "done" in state) {
    const { team, status, waitlistPos, payment } = state.done;
    return (
      <div className="flex flex-col gap-4">
        {status === "WAITLIST" ? (
          <Alert kind="warning">{p.result.WAITLIST(team, waitlistPos)}</Alert>
        ) : (
          <Alert kind="success">{p.result[status](team)}</Alert>
        )}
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
        <h2 className="text-lg font-semibold">{p.sectionTeam}</h2>
        <Field label={p.teamName} htmlFor="teamName">
          <Input id="teamName" name="teamName" required maxLength={100} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={p.contactName} htmlFor="contactName">
            <Input id="contactName" name="contactName" autoComplete="name" required maxLength={100} />
          </Field>
          <Field label={p.contactEmail} htmlFor="contactEmail">
            <Input id="contactEmail" name="contactEmail" type="email" autoComplete="email" required />
          </Field>
        </div>
        <p className="text-xs text-zinc-500">{p.privacy}</p>
      </section>

      <FormExtras fields={fields} />
      <FormEnd notes={notes} pending={pending} submit={waitlistOnly ? p.submitWaitlist : onlineFee?.now ? t.onlinePayment.submit : p.submit}>
        {onlineFee && (
          <Alert kind="info">{onlineFee.now ? t.onlinePayment.formHint(onlineFee.amount) : t.onlinePayment.formHintLater(onlineFee.amount)}</Alert>
        )}
      </FormEnd>
    </form>
  );
}

/** Zusatzfelder des Turniers */
export function FormExtras({ fields }: { fields: RegistrationField[] }) {
  if (fields.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{p.sectionExtra}</h2>
      {fields.map((f) => (
        <ExtraFieldInput key={f.id} field={f} />
      ))}
    </section>
  );
}

/** Spamschutz, Hinweise und Absenden */
export function FormEnd({ notes, pending, submit, children }: { notes: string | null; pending: boolean; submit: string; children?: ReactNode }) {
  return (
    <>
      {/* Honeypot gegen Spam: für Menschen unsichtbar */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="flex flex-col gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        {notes?.trim() && (
          <LinkedText
            text={notes}
            className="rounded-md bg-zinc-100 px-4 py-3 text-sm text-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300"
          />
        )}
        {children}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-zinc-500">{p.required}</p>
          <Button disabled={pending} className="w-full px-6 py-2.5 sm:w-auto">
            {submit}
          </Button>
        </div>
      </div>
    </>
  );
}

export function PaymentBox({ info }: { info: PaymentInfo }) {
  const P = t.payment;
  return (
    <div className="flex flex-wrap items-start gap-5 rounded-2xl bg-zinc-100 p-4 text-sm dark:bg-zinc-800/60">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{P.boxTitle(info.amount)}</p>
        <p className="mt-1">{P.intro}</p>
        <dl className="mt-2 flex flex-col gap-0.5">
          <dd>{P.holderLine(info.holder)}</dd>
          <dd className="font-mono">{P.ibanLine(info.iban)}</dd>
          {info.bic && <dd>{P.bicLine(info.bic)}</dd>}
          <dd>{P.amountLine(info.amount)}</dd>
          <dd className="font-semibold">{P.refLine(info.reference)}</dd>
        </dl>
        {info.note && <p className="mt-2 whitespace-pre-line text-zinc-600 dark:text-zinc-400">{info.note}</p>}
      </div>
      <div className="w-32 shrink-0">
        <div className="rounded-lg bg-white p-2 [&>svg]:h-auto [&>svg]:w-full" role="img" aria-label={P.qrAlt} dangerouslySetInnerHTML={{ __html: info.qr }} />
        <p className="mt-1 text-xs text-zinc-500">{P.qrCaption}</p>
      </div>
    </div>
  );
}
