import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { db } from "@/lib/db";
import { unseal } from "@/lib/secretBox";

// Mailversand über SMTP (z. B. Brevo). Zugangsdaten aus der Verwaltung (AppSettings) oder, wenn dort nichts
// steht, aus der Umgebung (.env). Ohne beides ist der Versand aus – die App zeigt dann Links zum Weitergeben an.

type MailConfig = { from: string | { name: string; address: string }; smtp: SMTPTransport.Options };

/** Gültige Angaben und ihre Herkunft; „broken“ = gespeichertes Passwort lässt sich nicht mehr entschlüsseln */
export async function loadMailConfig(): Promise<{ source: "app" | "env"; config: MailConfig } | { source: "off" | "broken"; config: null }> {
  const s = await db.appSettings.findUnique({ where: { id: 1 } });
  const timeouts = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000 };
  if (s?.smtpHost && s.mailFromAddress) {
    const port = s.smtpPort ?? 587;
    const pass = s.smtpPassEnc ? unseal(s.smtpPassEnc) : "";
    if (pass === null) return { source: "broken", config: null };
    return {
      source: "app",
      config: {
        from: s.mailFromName ? { name: s.mailFromName, address: s.mailFromAddress } : s.mailFromAddress,
        smtp: {
          host: s.smtpHost,
          port,
          secure: port === 465, // 465 = TLS von Anfang an, 587 = STARTTLS
          requireTLS: !!s.smtpUser, // Zugangsdaten nie unverschlüsselt senden
          auth: s.smtpUser ? { user: s.smtpUser, pass } : undefined,
          ...timeouts,
        },
      },
    };
  }
  const env = process.env;
  if (!env.SMTP_HOST || !env.MAIL_FROM) return { source: "off", config: null };
  const port = Number(env.SMTP_PORT || 587);
  return {
    source: "env",
    config: {
      from: env.MAIL_FROM,
      smtp: {
        host: env.SMTP_HOST,
        port,
        secure: port === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
        ...timeouts,
      },
    },
  };
}

export async function mailConfigured(): Promise<boolean> {
  return (await loadMailConfig()).config !== null;
}

// Verbindung wiederverwenden, bis sich die Angaben ändern
let cached: { key: string; transport: Transporter } | null = null;
function getTransport(smtp: SMTPTransport.Options): Transporter {
  const key = JSON.stringify(smtp);
  if (cached?.key !== key) cached = { key, transport: nodemailer.createTransport(smtp) };
  return cached.transport;
}

export type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  /** eingebettete Bilder, im HTML per <img src="cid:…"> */
  attachments?: { filename: string; content: Buffer; cid: string; contentType: string }[];
};

/** Mail verschicken; wirft bei Fehlern (Aufrufer zeigt dann eine Meldung) */
export async function sendMail(mail: Mail): Promise<void> {
  const { config } = await loadMailConfig();
  if (!config) throw new Error("Mailversand ist nicht eingerichtet");
  await getTransport(config.smtp).sendMail({ from: config.from, ...mail });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Schlichte HTML-Mail im TourPlan-Stil: Absätze und ein Button */
export type MailBox = { title: string; lines: string[]; image?: { cid: string; alt: string; caption: string }; link?: { label: string; url: string } };

export function mailLayout({
  title,
  paragraphs,
  box,
  button,
  footer,
}: {
  title: string;
  paragraphs: string[];
  /** hervorgehobener Kasten, z. B. Zahlungsinfos */
  box?: MailBox;
  button?: { label: string; url: string };
  footer?: string;
}): string {
  return `<!doctype html><html lang="de"><body style="margin:0;background:#f6efe3;font-family:Arial,Helvetica,sans-serif;color:#10302e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffdf8;border-radius:20px;overflow:hidden">
<tr><td style="background:#12a89d;color:#fff;padding:24px 28px;font-size:22px;font-weight:bold">TourPlan</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px">${esc(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.5">${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
${
  box
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;background:#f6efe3;border-radius:14px"><tr><td style="padding:16px 18px">
<p style="margin:0 0 8px;font-size:15px;font-weight:bold">${esc(box.title)}</p>
${box.lines.map((l) => `<p style="margin:0 0 4px;font-size:14px;line-height:1.45">${esc(l).replace(/\n/g, "<br>")}</p>`).join("\n")}
${box.link ? `<p style="margin:12px 0 4px"><a href="${esc(box.link.url)}" style="display:inline-block;background:#12a89d;color:#fff;font-weight:bold;text-decoration:none;padding:10px 20px;border-radius:999px">${esc(box.link.label)}</a></p>` : ""}
${box.image ? `<p style="margin:12px 0 0"><img src="cid:${esc(box.image.cid)}" alt="${esc(box.image.alt)}" width="150" height="150" style="display:block;background:#fff;padding:6px;border-radius:8px"></p><p style="margin:6px 0 0;font-size:12px;color:#5b6b69">${esc(box.image.caption)}</p>` : ""}
</td></tr></table>`
    : ""
}
${
  button
    ? `<p style="margin:24px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#ffd23f;color:#10302e;font-weight:bold;text-decoration:none;padding:12px 22px;border-radius:999px;border:2px solid #10302e">${esc(button.label)}</a></p>
<p style="margin:0 0 14px;font-size:13px;color:#5b6b69">Falls der Button nicht funktioniert: <a href="${esc(button.url)}" style="color:#0a6f68">${esc(button.url)}</a></p>`
    : ""
}
${footer ? `<p style="margin:20px 0 0;font-size:13px;color:#5b6b69">${esc(footer)}</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;
}
