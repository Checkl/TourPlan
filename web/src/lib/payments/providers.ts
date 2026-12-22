import "server-only";
import type { PaymentProvider } from "@/generated/prisma/client";
import { simulationAdapter, simulationEnabled } from "./simulation";
import { sumupAdapter } from "./sumup";
import type { ProviderAdapter } from "./types";

// Zugangsdaten der Anbieter nur aus der Umgebung (.env), nie im Code oder in der Datenbank.

/** Basisadresse für Rückleitung, Webhook und Mails außerhalb einer Anfrage */
export function paymentOrigin(): string {
  return process.env.PUBLIC_URL?.replace(/\/+$/, "") || "http://localhost:3000";
}

/** Eingerichtete Anbieter; SumUp braucht zusätzlich PUBLIC_URL, damit Rückleitung und Statusmeldung ankommen */
export function availableProviders(): PaymentProvider[] {
  const e = process.env;
  const out: PaymentProvider[] = [];
  if (e.SUMUP_API_KEY && e.SUMUP_MERCHANT_CODE && (e.PUBLIC_URL || e.NODE_ENV !== "production")) out.push("SUMUP");
  if (simulationEnabled()) out.push("SIMULATION");
  return out;
}

export function providerAdapter(p: PaymentProvider): ProviderAdapter {
  if (p === "SIMULATION") return simulationAdapter;
  const { SUMUP_API_KEY: apiKey, SUMUP_MERCHANT_CODE: merchantCode } = process.env;
  if (!apiKey || !merchantCode) throw new Error("SumUp ist nicht eingerichtet");
  return sumupAdapter({ apiKey, merchantCode });
}
