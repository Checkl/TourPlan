import "server-only";
import QRCode from "qrcode";
import type { Mail, MailBox } from "@/lib/mail";
import { epcPayload, formatEuro, formatIban, onlineActive, paymentReference, transferActive, type PaymentConfig } from "@/lib/payment";
import { formatDateTime } from "@/lib/format";
import { t } from "@/i18n/de";

const P = t.payment;
const O = t.onlinePayment.mail;

/** Zahlungsinfos für eine Mail: Kasten mit QR-Code (HTML), Zeilen (Text) und das eingebettete Bild; null ohne Startgeld */
export async function paymentMailParts(
  cfg: PaymentConfig,
  slug: string,
  teamName: string,
  /** nur Online-Zahlung: Link des Teams und Frist; ohne Link keine Zahlungsinfos */
  online?: { url: string; until: Date | null } | null,
): Promise<{ box: MailBox; text: string[]; attachments: NonNullable<Mail["attachments"]> } | null> {
  if (onlineActive(cfg)) {
    if (!online) return null;
    const title = P.boxTitle(formatEuro(cfg.entryFeeCents));
    const lines = [
      ...(online.until ? [O.dueUntil(formatDateTime(online.until))] : [O.due]),
      ...(cfg.paymentNote?.trim() ? [cfg.paymentNote.trim()] : []),
    ];
    return { box: { title, lines, link: { label: O.link, url: online.url } }, text: [title, ...lines, `${O.link}: ${online.url}`], attachments: [] };
  }
  if (!transferActive(cfg)) return null;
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
