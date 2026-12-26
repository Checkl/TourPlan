"use client";

import { Field, Input, cx } from "@/components/ui";
import { formatIban, isValidIban } from "@/lib/payment";
import { t } from "@/i18n/de";

const P = t.payment;

export type AccountInput = { holder: string; iban: string; bic: string };

/** Kontoinhaber, IBAN und BIC (Verwaltung und Turnier) */
export function AccountFields({ value, onChange }: { value: AccountInput; onChange: (patch: Partial<AccountInput>) => void }) {
  const ibanBad = value.iban.trim() !== "" && !isValidIban(value.iban);
  return (
    <>
      <Field label={P.holder} htmlFor="account-holder">
        <Input id="account-holder" value={value.holder} maxLength={70} onChange={(e) => onChange({ holder: e.target.value })} />
      </Field>
      <Field label={P.iban} htmlFor="account-iban" hint={ibanBad ? P.errors.iban : undefined}>
        <Input
          id="account-iban"
          value={value.iban}
          className={cx(ibanBad && "border-red-500")}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => onChange({ iban: e.target.value })}
          onBlur={() => isValidIban(value.iban) && onChange({ iban: formatIban(value.iban) })}
        />
      </Field>
      <Field label={P.bic} htmlFor="account-bic">
        <Input id="account-bic" value={value.bic} maxLength={11} autoComplete="off" spellCheck={false} onChange={(e) => onChange({ bic: e.target.value })} />
      </Field>
    </>
  );
}
