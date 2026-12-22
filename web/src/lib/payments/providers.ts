import "server-only";
import type { PaymentProvider } from "@/generated/prisma/client";
import { paypalAdapter } from "./paypal";
import { simulationAdapter, simulationEnabled } from "./simulation";
import { sumupAdapter } from "./sumup";
import type { ProviderAdapter } from "./types";

// Zugangsdaten der Anbieter nur aus der Umgebung (.env), nie im Code oder in der Datenbank.

/** Basisadresse für Rückleitung, Webhook und Mails außerhalb einer Anfrage */
export function paymentOrigin(): string {
  return process.env.PUBLIC_URL?.replace(/\/+$/, "") || "http://localhost:3000";
}

/** Eingerichtete Anbieter; in Produktion ist PUBLIC_URL Pflicht, damit Rückleitung und Statusmeldung ankommen */
export function availableProviders(): PaymentProvider[] {
  const e = process.env;
  const out: PaymentProvider[] = [];
  const reachable = !!e.PUBLIC_URL || e.NODE_ENV !== "production";
  if (e.SUMUP_API_KEY && e.SUMUP_MERCHANT_CODE && reachable) out.push("SUMUP");
  if (e.PAYPAL_CLIENT_ID && e.PAYPAL_CLIENT_SECRET && reachable) out.push("PAYPAL");
  if (simulationEnabled()) out.push("SIMULATION");
  return out;
}

export function providerAdapter(p: PaymentProvider): ProviderAdapter {
  if (p === "SIMULATION") return simulationAdapter;
  if (p === "PAYPAL") {
    const { PAYPAL_CLIENT_ID: clientId, PAYPAL_CLIENT_SECRET: clientSecret, PAYPAL_ENV } = process.env;
    if (!clientId || !clientSecret) throw new Error("PayPal ist nicht eingerichtet");
    return paypalAdapter({ clientId, clientSecret, env: PAYPAL_ENV === "sandbox" ? "sandbox" : "live" });
  }
  const { SUMUP_API_KEY: apiKey, SUMUP_MERCHANT_CODE: merchantCode } = process.env;
  if (!apiKey || !merchantCode) throw new Error("SumUp ist nicht eingerichtet");
  return sumupAdapter({ apiKey, merchantCode });
}
