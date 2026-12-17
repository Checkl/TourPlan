import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// Mailversand über SMTP (z. B. Brevo). Zugangsdaten nur aus der Umgebung (.env), nie im Code.
// Ohne SMTP_HOST ist der Versand aus – die App zeigt dann Links zum Weitergeben an.

export function mailConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

let transport: Transporter | null = null;
function getTransport(): Transporter {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 587);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = TLS von Anfang an, 587 = STARTTLS
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
}

export type Mail = { to: string; subject: string; text: string; html: string; replyTo?: string };

/** Mail verschicken; wirft bei Fehlern (Aufrufer zeigt dann eine Meldung) */
export async function sendMail(mail: Mail): Promise<void> {
  if (!mailConfigured()) throw new Error("Mailversand ist nicht eingerichtet");
  await getTransport().sendMail({ from: process.env.MAIL_FROM, ...mail });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Schlichte HTML-Mail im TourPlan-Stil: Absätze und ein Button */
export function mailLayout({ title, paragraphs, button, footer }: { title: string; paragraphs: string[]; button?: { label: string; url: string }; footer?: string }): string {
  return `<!doctype html><html lang="de"><body style="margin:0;background:#f6efe3;font-family:Arial,Helvetica,sans-serif;color:#10302e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border-radius:20px;overflow:hidden">
<tr><td style="background:#12a89d;color:#fff;padding:24px 28px;font-size:22px;font-weight:bold">TourPlan</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px">${esc(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5">${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
${
  button
    ? `<p style="margin:24px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#ffd23f;color:#10302e;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px;border:2px solid #10302e">${esc(button.label)}</a></p>
<p style="margin:0 0 14px;font-size:13px;color:#5b6b69">Falls der Button nicht funktioniert: <a href="${esc(button.url)}" style="color:#0a6f68">${esc(button.url)}</a></p>`
    : ""
}
${footer ? `<p style="margin:20px 0 0;font-size:13px;color:#5b6b69">${esc(footer)}</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;
}
