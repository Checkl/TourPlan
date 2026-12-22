"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "@/components/ui";
import { t } from "@/i18n/de";
import { checkPaymentAction, startPaymentAction } from "./actions";

const O = t.onlinePayment;
type Provider = "SUMUP" | "PAYPAL" | "SIMULATION";

export function PayForm({
  token,
  providers,
  hasOpen,
  returned = false,
}: {
  token: string;
  providers: Provider[];
  hasOpen: boolean;
  /** gerade von der Bezahlseite zurückgekommen */
  returned?: boolean;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(startPaymentAction.bind(null, token), undefined);
  const [check, setCheck] = useState<"NONE" | "OPEN" | "PROCESSING" | "FAILED">("NONE");

  // Nach der Rückkehr von der Bezahlseite den Stand abfragen, bis er feststeht (höchstens 5 Minuten)
  useEffect(() => {
    if (!hasOpen) return;
    let stop = false;
    let timer: number | undefined;
    const until = Date.now() + 5 * 60_000;
    const run = async () => {
      const res = await checkPaymentAction(token).catch(() => "OPEN" as const);
      // „Fehlgeschlagen“ meldet der Server nur einmal: anzeigen und von späteren Abfragen nicht überschreiben lassen
      if (res === "FAILED") setCheck(res);
      if (stop) return;
      if (res === "PAID" || res === "GONE") return router.refresh();
      setCheck((prev) => (prev === "FAILED" && res === "NONE" ? prev : res));
      if (res !== "NONE" && res !== "FAILED" && Date.now() < until) timer = window.setTimeout(run, 4000);
    };
    void run();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [hasOpen, token, router]);

  return (
    <form action={action} className="flex flex-col gap-3">
      {check === "OPEN" && returned && <Alert kind="info">{O.checking}</Alert>}
      {check === "PROCESSING" && <Alert kind="info">{O.processing}</Alert>}
      {check === "FAILED" && providers.length > 0 && <Alert kind="warning">{O.failed}</Alert>}
      {state?.error && <Alert>{state.error}</Alert>}
      {check !== "PROCESSING" && providers.map((p) => (
        <Button key={p} name="provider" value={p} disabled={pending} className="w-full px-6 py-2.5 sm:w-fit">
          {O.payWith[p]}
        </Button>
      ))}
      {check !== "PROCESSING" && providers.length > 0 && <p className="text-xs text-zinc-500">{O.providerNote}</p>}
    </form>
  );
}
