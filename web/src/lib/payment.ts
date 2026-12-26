// Startgeld per Überweisung: IBAN prüfen, Beträge formatieren, Verwendungszweck und EPC-QR-Code (GiroCode).
// Rein, ohne Server-Abhängigkeiten – wird auch im Browser genutzt.

/** Leerzeichen entfernen, Großbuchstaben */
export function normalizeIban(iban: string): string {
  return iban.replace(/\s+/g, "").toUpperCase();
}

/** Prüfsumme nach ISO 13616 (mod 97) */
export function isValidIban(input: string): boolean {
  const iban = normalizeIban(input);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}

/** „DE89370400440532013000“ → „DE89 3704 0044 0532 0130 00“ */
export function formatIban(iban: string): string {
  return normalizeIban(iban).replace(/(.{4})(?=.)/g, "$1 ");
}

export function isValidBic(bic: string): boolean {
  return /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic.replace(/\s+/g, "").toUpperCase());
}

/** 2050 → „20,50 €“ */
export function formatEuro(cents: number): string {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);
}

/** „20“, „20,5“, „20,50 €“, „20.50“ → Cent; null bei leer, NaN bei Unsinn */
export function parseEuro(input: string): number | null {
  const s = input.replace(/€/g, "").replace(/\s+/g, "").trim();
  if (!s) return null;
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s.replace(",", ".")) * 100);
}

/** Nur Zeichen, die im SEPA-Verwendungszweck sicher ankommen */
function sepaText(s: string): string {
  return s
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9/?:().,'+\- ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Verwendungszweck: Turnier-Kürzel und Teamname, z. B. „BEACH-CUP-2027 Die Baggerbienen“ (max. 140 Zeichen) */
export function paymentReference(slug: string, teamName: string): string {
  return sepaText(`${slug.toUpperCase().slice(0, 30)} ${teamName}`).slice(0, 140);
}

/** Inhalt des EPC-QR-Codes (GiroCode, Version 002 – BIC optional) */
export function epcPayload(p: { holder: string; iban: string; bic?: string | null; cents: number; reference: string }): string {
  return [
    "BCD",
    "002",
    "1",
    "SCT",
    (p.bic ?? "").replace(/\s+/g, "").toUpperCase(),
    sepaText(p.holder).slice(0, 70),
    normalizeIban(p.iban),
    `EUR${(p.cents / 100).toFixed(2)}`,
    "",
    "",
    p.reference.slice(0, 140),
  ].join("\n");
}

export type PaymentAccount = { paymentHolder: string | null; paymentIban: string | null; paymentBic: string | null };
export type AccountSource = PaymentAccount & { paymentOwnAccount: boolean };

/**
 * Gültige Bankverbindung einsetzen: die eigene des Turniers oder die zentrale aus der Verwaltung.
 * accountResolved erzwingt über den Typ, dass niemand versehentlich die rohen Turnierdaten verwendet.
 */
export function resolveAccount<T extends AccountSource>(tr: T, central: PaymentAccount | null): T & { accountResolved: true } {
  const a = tr.paymentOwnAccount ? tr : central;
  return {
    ...tr,
    paymentHolder: a?.paymentHolder ?? null,
    paymentIban: a?.paymentIban ?? null,
    paymentBic: a?.paymentBic ?? null,
    accountResolved: true,
  };
}

/** Eingaben prüfen und vereinheitlichen; leer ist erlaubt, wenn nichts verlangt wird */
export function parseAccount(input: { holder: string; iban: string; bic: string }, required: boolean): { account: PaymentAccount } | { error: "holder" | "iban" | "bic" } {
  const holder = input.holder.trim().slice(0, 70);
  const iban = normalizeIban(input.iban);
  const bic = input.bic.replace(/\s+/g, "").toUpperCase();
  if (required && !holder) return { error: "holder" };
  if ((required || iban) && !isValidIban(iban)) return { error: "iban" };
  if (bic && !isValidBic(bic)) return { error: "bic" };
  return { account: { paymentHolder: holder || null, paymentIban: iban || null, paymentBic: bic || null } };
}

/** Zahlungsdaten eines Turniers mit gültiger Bankverbindung (siehe resolveAccount) */
export type PaymentConfig = {
  accountResolved: true;
  paymentMode: "TRANSFER" | "ONLINE";
  entryFeeCents: number | null;
  paymentHolder: string | null;
  paymentIban: string | null;
  paymentBic: string | null;
  paymentNote: string | null;
};

/** Startgeld per Überweisung: Betrag, Kontoinhaber und IBAN sind da */
export function transferActive(
  c: PaymentConfig,
): c is PaymentConfig & { paymentMode: "TRANSFER"; entryFeeCents: number; paymentHolder: string; paymentIban: string } {
  return c.paymentMode === "TRANSFER" && !!c.entryFeeCents && c.entryFeeCents > 0 && !!c.paymentHolder && !!c.paymentIban;
}

/** Startgeld per Online-Zahlung (ob ein Anbieter eingerichtet ist, weiß nur der Server) */
export function onlineActive<T extends Pick<PaymentConfig, "paymentMode" | "entryFeeCents">>(c: T): c is T & { entryFeeCents: number } {
  return c.paymentMode === "ONLINE" && !!c.entryFeeCents && c.entryFeeCents > 0;
}

/** Startgeld ist eingerichtet, egal auf welchem Weg */
export function paymentActive(c: PaymentConfig): c is PaymentConfig & { entryFeeCents: number } {
  return transferActive(c) || onlineActive(c);
}
