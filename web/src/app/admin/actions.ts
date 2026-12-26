"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { generateToken, hashToken } from "@/lib/auth/crypto";
import { requireAdmin } from "@/lib/auth/session";
import { z } from "zod";
import { mailConfigured, mailLayout, sendMail } from "@/lib/mail";
import { appOrigin } from "@/lib/print";
import { parseAccount } from "@/lib/payment";
import { formatDateTime } from "@/lib/format";
import { NOTES_MAX } from "@/lib/domain/registrationNotes";
import { t } from "@/i18n/de";

const A = t.admin;

const DAY = 24 * 60 * 60 * 1000;

export type InviteResult =
  | { error: string }
  | { token: string; email: string | null; mail: "sent" | "failed" | "off" | "none" };

/**
 * Erzeugt einen Einladungslink. Mit E-Mail-Adresse wird er (falls SMTP eingerichtet ist) direkt verschickt.
 * Das Klartext-Token wird nur einmal zurückgegeben.
 */
export async function createInviteAction(note: string, emailInput: string): Promise<InviteResult> {
  const admin = await requireAdmin();
  const raw = emailInput.trim().toLowerCase();
  const email = raw ? z.email().max(200).safeParse(raw) : null;
  if (email && !email.success) return { error: A.emailInvalid };
  if (email?.success && (await db.user.findUnique({ where: { email: email.data } }))) return { error: A.emailHasAccount };

  const token = generateToken();
  const expiresAt = new Date(Date.now() + 7 * DAY);
  await db.accessLink.create({
    data: {
      tokenHash: hashToken(token),
      purpose: "INVITE",
      note: note.trim().slice(0, 200) || null,
      email: email?.data ?? null,
      createdById: admin.id,
      expiresAt,
    },
  });
  revalidatePath("/admin");
  if (!email?.success) return { token, email: null, mail: "none" };
  if (!(await mailConfigured())) return { token, email: email.data, mail: "off" };

  const url = `${await appOrigin()}/link/${token}`;
  const M = A.inviteMail;
  const paragraphs = [M.hello(admin.name), M.body];
  const validity = M.validity(formatDateTime(expiresAt));
  try {
    await sendMail({
      to: email.data,
      subject: M.subject,
      text: [...paragraphs, "", `${M.button}: ${url}`, "", validity, "", M.footer].join("\n"),
      html: mailLayout({ title: M.title, paragraphs: [...paragraphs], button: { label: M.button, url }, footer: `${validity} ${M.footer}` }),
      replyTo: admin.email,
    });
    return { token, email: email.data, mail: "sent" };
  } catch (e) {
    console.error("Einladungsmail fehlgeschlagen", e);
    return { token, email: email.data, mail: "failed" };
  }
}

export async function createResetLinkAction(userId: string): Promise<{ token: string }> {
  const admin = await requireAdmin();
  const token = generateToken();
  // ältere, unbenutzte Reset-Links für dieses Konto ungültig machen
  await db.accessLink.deleteMany({ where: { userId, purpose: "PASSWORD_RESET", usedAt: null } });
  await db.accessLink.create({
    data: {
      tokenHash: hashToken(token),
      purpose: "PASSWORD_RESET",
      userId,
      createdById: admin.id,
      expiresAt: new Date(Date.now() + DAY),
    },
  });
  return { token };
}

export async function revokeLinkAction(linkId: string) {
  await requireAdmin();
  await db.accessLink.deleteMany({ where: { id: linkId, usedAt: null } });
  revalidatePath("/admin");
}

/** Appweiten Standardtext für die Hinweise im Anmeldeformular speichern (leer = kein Standard) */
export async function saveDefaultNotesAction(text: string): Promise<{ error?: string; ok?: boolean }> {
  await requireAdmin();
  const parsed = z.string().max(NOTES_MAX).safeParse(text);
  if (!parsed.success) return { error: t.wizard.errors.generic };
  const registrationNotes = parsed.data.trim() || null;
  await db.appSettings.upsert({ where: { id: 1 }, create: { id: 1, registrationNotes }, update: { registrationNotes } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Zentrale Bankverbindung für das Startgeld speichern (alles leer = keine) */
export async function savePaymentAccountAction(input: { holder: string; iban: string; bic: string }): Promise<{ error?: string; ok?: boolean }> {
  await requireAdmin();
  const empty = !input.holder.trim() && !input.iban.trim() && !input.bic.trim();
  const parsed = parseAccount(input, !empty);
  if ("error" in parsed) return { error: t.payment.errors[parsed.error] };
  if (empty) {
    // sonst verschwänden dort unbemerkt die Zahlungsinfos aus den Mails
    const using = await db.tournament.count({
      where: { paymentOwnAccount: false, paymentMode: "TRANSFER", entryFeeCents: { gt: 0 }, status: { not: "FINISHED" } },
    });
    if (using > 0) return { error: A.accountInUse(using) };
  }
  await db.appSettings.upsert({ where: { id: 1 }, create: { id: 1, ...parsed.account }, update: parsed.account });
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setAdminAction(userId: string, isAdmin: boolean) {
  const admin = await requireAdmin();
  if (userId === admin.id) return; // sich selbst nicht die Admin-Rechte entziehen
  await db.user.update({ where: { id: userId }, data: { isAdmin } });
  revalidatePath("/admin");
}
