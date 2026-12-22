import "server-only";
import { randomUUID } from "node:crypto";
import type { ProviderAdapter, RemotePayment } from "./types";

// Simulierter Anbieter für die Entwicklung: Zustand nur im Speicher, bezahlt wird per Knopf auf einer Testseite.

type Entry = RemotePayment & { returnUrl: string; description: string };
const g = globalThis as unknown as { simulatedPayments?: Map<string, Entry> };
const store = (g.simulatedPayments ??= new Map());

export function simulationEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.PAYMENT_SIMULATION === "1";
}

export const simulatedPayment = (id: string): Entry | null => (simulationEnabled() ? (store.get(id) ?? null) : null);

/** Ergebnis auf der Testseite festlegen */
export function finishSimulated(id: string, ok: boolean): string | null {
  const e = simulatedPayment(id);
  if (!e) return null;
  if (e.state === "OPEN" || e.state === "FAILED") {
    e.state = ok ? "PAID" : "FAILED";
    if (ok) e.transactionCode = `TEST-${id.slice(0, 8).toUpperCase()}`;
  }
  return e.returnUrl;
}

export const simulationAdapter: ProviderAdapter = {
  async create(input) {
    const id = randomUUID();
    store.set(id, { state: "OPEN", amountCents: input.amountCents, currency: "EUR", transactionCode: null, returnUrl: input.returnUrl, description: input.description });
    return { providerId: id, checkoutUrl: `/zahlung-test/${id}` };
  },
  async fetch(id) {
    // nach einem Neustart unbekannt: wie abgelaufen behandeln
    return store.get(id) ?? { state: "EXPIRED", amountCents: 0, currency: "EUR", transactionCode: null };
  },
  async cancel(id) {
    const e = store.get(id);
    if (e && e.state !== "PAID") e.state = "EXPIRED";
    return e ?? { state: "EXPIRED" };
  },
};
