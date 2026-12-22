import { z } from "zod";
import type { ProviderAdapter, RemotePayment } from "./types";

// PayPal Orders v2: https://developer.paypal.com/docs/api/orders/v2/
// Das Team gibt die Zahlung bei PayPal frei (APPROVED), Geld fließt erst mit dem Einzug (capture) durch TourPlan.
// Ein nicht eingezogener Auftrag kostet nichts und verfällt – deshalb gibt es kein eigenes „Schließen“.

const HOSTS = { live: "https://api-m.paypal.com", sandbox: "https://api-m.sandbox.paypal.com" };
export type PaypalConfig = { clientId: string; clientSecret: string; env: keyof typeof HOSTS };

const money = z.object({ currency_code: z.string(), value: z.string() });
const orderSchema = z.object({
  id: z.string().min(1),
  status: z.string(),
  purchase_units: z
    .array(
      z.object({
        amount: money,
        payments: z.object({ captures: z.array(z.object({ id: z.string(), status: z.string(), amount: money })).nullish() }).nullish(),
      }),
    )
    .min(1),
});
const createdSchema = z.object({ id: z.string().min(1), links: z.array(z.object({ rel: z.string(), href: z.string() })) });

const cents = (value: string) => Math.round(Number(value) * 100);
// Auch schon (teilweise) erstattete Einzüge waren ein Geldeingang
const RECEIVED = ["COMPLETED", "REFUNDED", "PARTIALLY_REFUNDED"];

function toRemote(json: unknown): RemotePayment {
  const order = orderSchema.parse(json);
  const unit = order.purchase_units[0];
  const captures = unit.payments?.captures ?? [];
  const result = (state: RemotePayment["state"], m = unit.amount, code: string | null = null): RemotePayment => ({
    state,
    amountCents: cents(m.value),
    currency: m.currency_code,
    transactionCode: code,
  });
  const received = captures.find((c) => RECEIVED.includes(c.status));
  if (received) return result("PAID", received.amount, received.id);
  if (captures.some((c) => c.status === "PENDING")) return result("PROCESSING");
  switch (order.status) {
    case "CREATED":
    case "SAVED":
    case "PAYER_ACTION_REQUIRED":
      return result("OPEN");
    case "APPROVED":
      return result("APPROVED");
    case "VOIDED":
      return result("EXPIRED");
    case "COMPLETED":
      if (captures.length > 0) return result("EXPIRED"); // Einzug endgültig abgelehnt
  }
  throw new Error(`PayPal: unbekannter Auftragsstatus ${order.status}`);
}

// Zugriffstoken gilt mehrere Stunden; je Client-ID im Speicher behalten
const tokens = new Map<string, { value: string; until: number }>();

export function paypalAdapter(cfg: PaypalConfig, fetchFn: typeof fetch = fetch): ProviderAdapter {
  const host = HOSTS[cfg.env];
  const key = `${cfg.env}:${cfg.clientId}`;
  const send = (path: string, init: RequestInit) => fetchFn(`${host}${path}`, { ...init, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  // Antworttexte nicht ins Log übernehmen, sie können personenbezogene Daten enthalten
  const fail = (what: string, res: Response) => new Error(`PayPal: ${what} fehlgeschlagen (HTTP ${res.status})`);

  async function token(): Promise<string> {
    const cached = tokens.get(key);
    if (cached && cached.until > Date.now()) return cached.value;
    const res = await send("/v1/oauth2/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!res.ok) throw fail("Anmeldung", res);
    const data = z.object({ access_token: z.string(), expires_in: z.number() }).parse(await res.json());
    tokens.set(key, { value: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 });
    return data.access_token;
  }

  async function call(path: string, init: { method?: string; body?: string; requestId?: string } = {}): Promise<Response> {
    const request = async () =>
      send(path, {
        method: init.method ?? "GET",
        body: init.body,
        headers: {
          Authorization: `Bearer ${await token()}`,
          "Content-Type": "application/json",
          ...(init.requestId ? { "PayPal-Request-Id": init.requestId } : {}),
        },
      });
    const res = await request();
    if (res.status !== 401) return res;
    tokens.delete(key); // Token vorzeitig ungültig: einmal neu anmelden
    return request();
  }

  const orderPath = (id: string) => `/v2/checkout/orders/${encodeURIComponent(id)}`;

  const adapter: ProviderAdapter = {
    async create(input) {
      const res = await call("/v2/checkout/orders", {
        method: "POST",
        requestId: `create-${input.reference}`,
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [
            {
              custom_id: input.reference,
              description: input.description.slice(0, 127),
              amount: { currency_code: "EUR", value: (input.amountCents / 100).toFixed(2) },
            },
          ],
          payment_source: {
            paypal: {
              experience_context: {
                return_url: input.returnUrl,
                cancel_url: input.cancelUrl,
                user_action: "PAY_NOW",
                shipping_preference: "NO_SHIPPING",
                payment_method_preference: "IMMEDIATE_PAYMENT_REQUIRED",
                locale: "de-DE",
              },
            },
          },
        }),
      });
      if (!res.ok) throw fail("Auftrag anlegen", res);
      const order = createdSchema.parse(await res.json());
      const link = order.links.find((l) => l.rel === "payer-action") ?? order.links.find((l) => l.rel === "approve");
      if (!link?.href.startsWith("https://")) throw new Error("PayPal: keine Bezahlseite in der Antwort");
      return { providerId: order.id, checkoutUrl: link.href };
    },

    async fetch(id) {
      const res = await call(orderPath(id));
      if (!res.ok) throw fail("Status abfragen", res);
      return toRemote(await res.json());
    },

    async capture(id, reference) {
      // Gleiche Request-ID bei Wiederholung: PayPal zieht dann nicht zweimal ein
      const res = await call(`${orderPath(id)}/capture`, { method: "POST", body: "{}", requestId: `capture-${reference}` });
      const issues = res.ok ? [] : await readIssues(res);
      // Maßgeblich ist immer der Auftrag selbst, auch wenn parallel schon eingezogen wurde
      const remote = await adapter.fetch(id);
      if (remote.state !== "APPROVED" && remote.state !== "OPEN") return remote;
      if (res.status === 422 && !issues.includes("ORDER_COMPLETION_IN_PROGRESS")) return { ...remote, state: "FAILED" };
      throw fail("Einzug", res);
    },

    async cancel(id) {
      const res = await call(orderPath(id));
      if (res.status === 404) return { state: "EXPIRED" };
      if (!res.ok) throw fail("Status abfragen", res);
      const remote = toRemote(await res.json());
      // nicht eingezogen: TourPlan zieht diesen Auftrag nie mehr ein
      return remote.state === "PAID" || remote.state === "PROCESSING" ? remote : { state: "EXPIRED" };
    },
  };
  return adapter;
}

async function readIssues(res: Response): Promise<string[]> {
  const parsed = z.object({ details: z.array(z.object({ issue: z.string() })) }).safeParse(await res.json().catch(() => null));
  return parsed.success ? parsed.data.details.map((d) => d.issue) : [];
}
