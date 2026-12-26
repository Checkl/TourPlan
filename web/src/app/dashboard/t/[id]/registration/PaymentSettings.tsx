"use client";

import { useState, useTransition } from "react";
import { AccountFields } from "@/components/AccountFields";
import { Alert, Button, Card, Field, Input, cx, inputClass } from "@/components/ui";
import { t } from "@/i18n/de";
import { savePaymentSettingsAction, type PaymentSettingsInput } from "./actions";

const P = t.payment;

export function PaymentSettings({
  tournamentId,
  central,
  players,
  onlineAvailable,
  initial,
}: {
  tournamentId: string;
  /** zentrale Bankverbindung aus der Verwaltung */
  central: { holder: string; iban: string } | null;
  /** Einzelanmeldung: Startgeld pro Person, nur Überweisung */
  players: boolean;
  onlineAvailable: boolean;
  initial: PaymentSettingsInput;
}) {
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof PaymentSettingsInput, v: string) => setS((prev) => ({ ...prev, [k]: v }));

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
              disabled={m === "ONLINE" && (!onlineAvailable || players) && s.mode !== "ONLINE"}
              onChange={() => set("mode", m)}
            />
            <span>
              <span className="font-medium">{P.modes[m].label}</span>
              <span className="block text-xs text-zinc-500">{P.modes[m].hint}</span>
              {m === "ONLINE" && players && <span className="block text-xs text-amber-700 dark:text-amber-400">{t.players.settings.onlineOff}</span>}
              {m === "ONLINE" && !players && !onlineAvailable && <span className="block text-xs text-amber-700 dark:text-amber-400">{P.onlineOff}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={players ? t.players.settings.fee : P.fee} hint={P.feeHint}>
          <Input inputMode="decimal" placeholder="20,00" value={s.fee} onChange={(e) => set("fee", e.target.value)} />
        </Field>
        {s.mode === "ONLINE" ? (
          <Field label={P.deadlineDays} hint={P.deadlineHint}>
            <Input inputMode="numeric" value={s.deadlineDays} onChange={(e) => set("deadlineDays", e.target.value)} />
          </Field>
        ) : (
          <fieldset className="flex flex-col gap-2 sm:col-span-2">
            <legend className="mb-2 text-sm font-semibold">{P.account}</legend>
            {[false, true].map((own) => (
              <label key={String(own)} className="flex items-start gap-3 text-sm">
                <input
                  type="radio"
                  name="paymentAccount"
                  className="mt-0.5"
                  checked={s.ownAccount === own}
                  disabled={!own && !central}
                  onChange={() => setS((prev) => ({ ...prev, ownAccount: own }))}
                />
                <span>
                  <span className="font-medium">{own ? P.accountOwn : P.accountCentral}</span>
                  {!own && <span className="block text-xs text-zinc-500">{central ? `${central.holder} · ${central.iban}` : P.accountMissing}</span>}
                </span>
              </label>
            ))}
            {s.ownAccount && (
              <div className="mt-2 grid gap-4 sm:grid-cols-2">
                <AccountFields value={s} onChange={(patch) => setS((prev) => ({ ...prev, ...patch }))} />
              </div>
            )}
          </fieldset>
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
