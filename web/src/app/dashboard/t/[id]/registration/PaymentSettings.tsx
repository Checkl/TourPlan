"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Input, cx, inputClass } from "@/components/ui";
import { formatIban, isValidIban } from "@/lib/payment";
import { t } from "@/i18n/de";
import { savePaymentSettingsAction, type PaymentSettingsInput } from "./actions";

const P = t.payment;

export function PaymentSettings({ tournamentId, initial }: { tournamentId: string; initial: PaymentSettingsInput }) {
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof PaymentSettingsInput, v: string) => setS((prev) => ({ ...prev, [k]: v }));
  const ibanBad = s.iban.trim() !== "" && !isValidIban(s.iban);

  function save() {
    setMsg(null);
    start(async () => {
      const res = await savePaymentSettingsAction(tournamentId, s);
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: t.registration.saved });
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{P.settingsTitle}</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{P.settingsIntro}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={P.fee} hint={P.feeHint}>
          <Input inputMode="decimal" placeholder="20,00" value={s.fee} onChange={(e) => set("fee", e.target.value)} />
        </Field>
        <Field label={P.holder}>
          <Input value={s.holder} maxLength={70} onChange={(e) => set("holder", e.target.value)} />
        </Field>
        <Field label={P.iban} hint={ibanBad ? P.errors.iban : undefined}>
          <Input
            value={s.iban}
            className={cx(ibanBad && "border-red-500")}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => set("iban", e.target.value)}
            onBlur={() => isValidIban(s.iban) && set("iban", formatIban(s.iban))}
          />
        </Field>
        <Field label={P.bic}>
          <Input value={s.bic} maxLength={11} autoComplete="off" spellCheck={false} onChange={(e) => set("bic", e.target.value)} />
        </Field>
      </div>
      <Field label={P.note}>
        <textarea
          className={cx(inputClass, "min-h-20")}
          rows={3}
          maxLength={1000}
          placeholder={P.notePlaceholder}
          value={s.note}
          onChange={(e) => set("note", e.target.value)}
        />
      </Field>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button className="w-fit" disabled={pending} onClick={save}>
        {t.common.save}
      </Button>
    </Card>
  );
}
