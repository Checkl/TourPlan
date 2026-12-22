"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Input, cx, inputClass } from "@/components/ui";
import { formatIban, isValidIban } from "@/lib/payment";
import { t } from "@/i18n/de";
import { savePaymentSettingsAction, type PaymentSettingsInput } from "./actions";

const P = t.payment;

export function PaymentSettings({
  tournamentId,
  onlineAvailable,
  initial,
}: {
  tournamentId: string;
  onlineAvailable: boolean;
  initial: PaymentSettingsInput;
}) {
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
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium">{P.mode}</legend>
        {(["TRANSFER", "ONLINE"] as const).map((m) => (
          <label key={m} className="flex items-start gap-3 text-sm">
            <input
              type="radio"
              name="paymentMode"
              className="mt-0.5"
              checked={s.mode === m}
              disabled={m === "ONLINE" && !onlineAvailable && s.mode !== "ONLINE"}
              onChange={() => set("mode", m)}
            />
            <span>
              <span className="font-medium">{P.modes[m].label}</span>
              <span className="block text-xs text-zinc-500">{P.modes[m].hint}</span>
              {m === "ONLINE" && !onlineAvailable && <span className="block text-xs text-amber-700 dark:text-amber-400">{P.onlineOff}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={P.fee} hint={P.feeHint}>
          <Input inputMode="decimal" placeholder="20,00" value={s.fee} onChange={(e) => set("fee", e.target.value)} />
        </Field>
        {s.mode === "ONLINE" ? (
          <Field label={P.deadlineDays} hint={P.deadlineHint}>
            <Input inputMode="numeric" value={s.deadlineDays} onChange={(e) => set("deadlineDays", e.target.value)} />
          </Field>
        ) : (
          <>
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
          </>
        )}
      </div>
      <Field label={s.mode === "ONLINE" ? P.onlineNote : P.note}>
        <textarea
          className={cx(inputClass, "min-h-20")}
          rows={3}
          maxLength={1000}
          placeholder={s.mode === "ONLINE" ? P.onlineNotePlaceholder : P.notePlaceholder}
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
