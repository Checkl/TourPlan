"use client";

import { useState, useTransition } from "react";
import { AccountFields, type AccountInput } from "@/components/AccountFields";
import { Alert, Button } from "@/components/ui";
import { t } from "@/i18n/de";
import { savePaymentAccountAction } from "./actions";

export function PaymentAccountForm({ initial }: { initial: AccountInput }) {
  const [s, setS] = useState(initial);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        start(async () => {
          const res = await savePaymentAccountAction(s);
          setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: t.registration.saved });
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <AccountFields value={s} onChange={(patch) => setS((prev) => ({ ...prev, ...patch }))} />
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button className="w-fit" disabled={pending}>
        {t.common.save}
      </Button>
    </form>
  );
}
