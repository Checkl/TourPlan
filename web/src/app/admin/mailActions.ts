"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { keepsPassword, mailSettingsSchema, type MailSettingsInput } from "@/lib/domain/mailSettings";
import { mailConfigured, mailLayout, sendMail } from "@/lib/mail";
import { seal, unseal } from "@/lib/secretBox";
import { t } from "@/i18n/de";

const M = t.admin.mail;
type Result = { error?: string; ok?: string };

/** SMTP-Zugang speichern; er hat danach Vorrang vor der .env */
export async function saveMailSettingsAction(input: MailSettingsInput): Promise<Result> {
  await requireAdmin();
  const parsed = mailSettingsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t.wizard.errors.generic };
  const d = parsed.data;

  let smtpPassEnc: string | null = null;
  if (d.user) {
    if (d.password) smtpPassEnc = seal(d.password);
    else {
      const s = await db.appSettings.findUnique({ where: { id: 1 } });
      const keep = s?.smtpPassEnc && keepsPassword({ host: s.smtpHost, port: s.smtpPort, user: s.smtpUser }, d);
      if (!keep || unseal(s.smtpPassEnc!) === null) return { error: M.errors.password };
      smtpPassEnc = s.smtpPassEnc;
    }
  }
  const data = {
    smtpHost: d.host,
    smtpPort: d.port,
    smtpUser: d.user || null,
    smtpPassEnc,
    mailFromName: d.fromName || null,
    mailFromAddress: d.fromAddress,
  };
  await db.appSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
  revalidatePath("/", "layout");
  return { ok: M.saved };
}

/** Angaben aus der Verwaltung löschen; danach gilt wieder die .env (falls dort etwas steht) */
export async function clearMailSettingsAction(): Promise<Result> {
  await requireAdmin();
  await db.appSettings.updateMany({
    data: { smtpHost: null, smtpPort: null, smtpUser: null, smtpPassEnc: null, mailFromName: null, mailFromAddress: null },
  });
  revalidatePath("/", "layout");
  return { ok: M.cleared };
}

/** Testmail mit den gespeicherten Angaben an die eigene Adresse */
export async function sendTestMailAction(): Promise<Result> {
  const admin = await requireAdmin();
  if (!(await mailConfigured())) return { error: M.errors.off };
  try {
    await sendMail({
      to: admin.email,
      subject: M.test.subject,
      text: M.test.body,
      html: mailLayout({ title: M.test.title, paragraphs: [M.test.body] }),
    });
    return { ok: M.test.sent(admin.email) };
  } catch (e) {
    const err = e as { code?: string; response?: string; message?: string };
    console.error("Testmail fehlgeschlagen", err.code, err.response ?? err.message);
    const reason =
      err.code === "EAUTH" ? M.errors.auth
      : err.code === "ETLS" ? M.errors.tls
      : ["ECONNECTION", "ESOCKET", "EDNS", "ETIMEDOUT", "ECONNREFUSED", "ENOTFOUND"].includes(err.code ?? "") ? M.errors.connection
      : M.errors.rejected;
    return { error: err.response ? `${reason} ${M.errors.answer(err.response.slice(0, 300))}` : reason };
  }
}
