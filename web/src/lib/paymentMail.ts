import "server-only";
import QRCode from "qrcode";
import type { Mail, MailBox } from "@/lib/mail";
import { epcPayload, formatEuro, formatIban, paymentActive, paymentReference, type PaymentConfig } from "@/lib/payment";
import { t } from "@/i18n/de";

const P = t.payment;

/** Zahlungsinfos für eine Mail: Kasten mit QR-Code (HTML), Zeilen (Text) und das eingebettete Bild; null ohne Startgeld */
export async function paymentMailParts(
  cfg: PaymentConfig,
  slug: string,
  teamName: string,
): Promise<{ box: MailBox; text: string[]; attachments: NonNullable<Mail["attachments"]> } | null> {
  if (!paymentActive(cfg)) return null;
  const amount = formatEuro(cfg.entryFeeCents);
  const reference = paymentReference(slug, teamName);
  const lines = [
    P.intro,
    P.holderLine(cfg.paymentHolder),
    P.ibanLine(formatIban(cfg.paymentIban)),
    ...(cfg.paymentBic ? [P.bicLine(cfg.paymentBic)] : []),
    P.amountLine(amount),
    P.refLine(reference),
    ...(cfg.paymentNote?.trim() ? ["", cfg.paymentNote.trim()] : []),
  ];
  const png = await QRCode.toBuffer(
    epcPayload({ holder: cfg.paymentHolder, iban: cfg.paymentIban, bic: cfg.paymentBic, cents: cfg.entryFeeCents, reference }),
    { type: "png", margin: 1, width: 300, errorCorrectionLevel: "M" },
  );
  const cid = "girocode@tourplan";
  return {
    box: { title: P.boxTitle(amount), lines: lines.filter((l) => l !== ""), image: { cid, alt: P.qrAlt, caption: P.qrCaption } },
    text: [P.boxTitle(amount), ...lines],
    attachments: [{ filename: "ueberweisung-qr.png", content: png, cid, contentType: "image/png" }],
  };
}
