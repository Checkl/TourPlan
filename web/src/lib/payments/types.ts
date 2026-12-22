// Gemeinsame Schnittstelle für Online-Zahlungsanbieter. PayPal kommt später als weiterer Adapter dazu.

/** FAILED = letzter Versuch gescheitert, der Vorgang selbst ist aber noch nicht beendet */
export type RemoteState = "OPEN" | "FAILED" | "PAID" | "EXPIRED";
export type RemotePayment = { state: RemoteState; amountCents: number; currency: string; transactionCode: string | null };

export type CheckoutInput = {
  reference: string;
  amountCents: number;
  description: string;
  /** Seite, auf die das Team nach der Zahlung zurückkommt */
  returnUrl: string;
  /** Adresse für Statusmeldungen des Anbieters (nur über HTTPS erreichbar) */
  webhookUrl: string | null;
  validUntil: Date;
};

export type ProviderAdapter = {
  create(input: CheckoutInput): Promise<{ providerId: string; checkoutUrl: string }>;
  /** Status direkt beim Anbieter abfragen */
  fetch(providerId: string): Promise<RemotePayment>;
  /** Vorgang schließen, sodass nicht mehr bezahlt werden kann; gibt den Status danach zurück */
  cancel(providerId: string): Promise<RemotePayment | { state: "EXPIRED" }>;
};
