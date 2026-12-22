import { z } from "zod";
import type { ProviderAdapter, RemotePayment } from "./types";

// SumUp Hosted Checkout: https://developer.sumup.com/online-payments/checkouts/hosted-checkout/
// Kartendaten gibt das Team nur auf der Seite von SumUp ein, TourPlan sieht sie nie.

const API = "https://api.sumup.com/v0.1/checkouts";

const checkoutSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PENDING", "FAILED", "PAID", "EXPIRED"]),
  amount: z.number(),
  currency: z.string(),
  transaction_code: z.string().nullish(),
  hosted_checkout_url: z.string().nullish(),
  transactions: z.array(z.object({ transaction_code: z.string().nullish(), status: z.string().nullish() })).nullish(),
});

function toRemote(json: unknown): RemotePayment {
  const c = checkoutSchema.parse(json);
  const paidTx = c.transactions?.find((x) => x.status === "SUCCESSFUL");
  return {
    state: c.status === "PENDING" ? "OPEN" : c.status,
    amountCents: Math.round(c.amount * 100),
    currency: c.currency,
    transactionCode: paidTx?.transaction_code ?? c.transaction_code ?? null,
  };
}

export function sumupAdapter(cfg: { apiKey: string; merchantCode: string }, fetchFn: typeof fetch = fetch): ProviderAdapter {
  const call = (path: string, init: RequestInit = {}) =>
    fetchFn(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${cfg.apiKey}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  // Antworttexte nicht ins Log übernehmen, sie können personenbezogene Daten enthalten
  const fail = (what: string, res: Response) => new Error(`SumUp: ${what} fehlgeschlagen (HTTP ${res.status})`);

  const adapter: ProviderAdapter = {
    async create(input) {
      const res = await call("", {
        method: "POST",
        body: JSON.stringify({
          checkout_reference: input.reference,
          amount: input.amountCents / 100,
          currency: "EUR",
          merchant_code: cfg.merchantCode,
          description: input.description,
          redirect_url: input.returnUrl,
          ...(input.webhookUrl ? { return_url: input.webhookUrl } : {}),
          valid_until: input.validUntil.toISOString(),
          hosted_checkout: { enabled: true },
        }),
      });
      if (!res.ok) throw fail("Checkout anlegen", res);
      const c = checkoutSchema.parse(await res.json());
      if (!c.hosted_checkout_url || !c.hosted_checkout_url.startsWith("https://")) throw new Error("SumUp: keine Bezahlseite in der Antwort");
      return { providerId: c.id, checkoutUrl: c.hosted_checkout_url };
    },
    async fetch(id) {
      const res = await call(`/${encodeURIComponent(id)}`);
      if (!res.ok) throw fail("Status abfragen", res);
      return toRemote(await res.json());
    },
    async cancel(id) {
      const res = await call(`/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok || res.status === 404) return { state: "EXPIRED" };
      // schon verarbeitet: Status entscheidet, ob Geld eingegangen ist
      if (res.status === 409) return adapter.fetch(id);
      throw fail("Checkout schließen", res);
    },
  };
  return adapter;
}
