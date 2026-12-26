import "server-only";
import { epcPayload, formatEuro, formatIban, paymentReference } from "@/lib/payment";
import { qrSvg } from "@/lib/print";

export type PaymentInfo = { amount: string; holder: string; iban: string; bic: string | null; reference: string; note: string | null; qr: string };

/** Überweisungsdaten mit QR-Code für die Bestätigungsseite; name = Team oder Person */
export async function transferInfo(
  cfg: { entryFeeCents: number; paymentHolder: string; paymentIban: string; paymentBic: string | null; paymentNote: string | null },
  slug: string,
  name: string,
): Promise<PaymentInfo> {
  const reference = paymentReference(slug, name);
  return {
    amount: formatEuro(cfg.entryFeeCents),
    holder: cfg.paymentHolder,
    iban: formatIban(cfg.paymentIban),
    bic: cfg.paymentBic,
    reference,
    note: cfg.paymentNote,
    qr: await qrSvg(epcPayload({ holder: cfg.paymentHolder, iban: cfg.paymentIban, bic: cfg.paymentBic, cents: cfg.entryFeeCents, reference })),
  };
}
