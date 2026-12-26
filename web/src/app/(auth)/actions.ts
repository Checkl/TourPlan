"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { generateToken, hashPassword, hashToken, verifyPassword } from "@/lib/auth/crypto";
import { mailConfigured, mailLayout, sendMail } from "@/lib/mail";
import { appOrigin } from "@/lib/print";
import { formatDateTime } from "@/lib/format";
import { allowRequest, clearHits, clientIp, isLimited, recordHit } from "@/lib/rateLimit";
import { passwordProblem } from "@/lib/auth/passwordPolicy";
import { createSession, destroySession } from "@/lib/auth/session";
import { t } from "@/i18n/de";

export type FormState = { error?: string } | undefined;

const emailSchema = z.email().transform((e) => e.trim().toLowerCase());

const newAccountSchema = z
  .object({
    name: z.string().trim().min(1, t.auth.nameRequired).max(100),
    email: z.string().trim().pipe(z.email(t.auth.invalidEmail)),
    password: z.string().min(8, t.auth.passwordTooShort).max(200),
    passwordRepeat: z.string(),
  })
  .refine((d) => d.password === d.passwordRepeat, { message: t.auth.passwordMismatch })
  .superRefine((d, ctx) => {
    const problem = passwordProblem(d.password, { email: d.email, name: d.name });
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const newPasswordSchema = z
  .object({ password: z.string().min(8, t.auth.passwordTooShort).max(200), passwordRepeat: z.string() })
  .refine((d) => d.password === d.passwordRepeat, { message: t.auth.passwordMismatch });

function firstError(e: z.ZodError) {
  return e.issues[0]?.message ?? t.wizard.errors.generic;
}

const LOGIN_WINDOW = 15 * 60_000;

// Vergleichswert für unbekannte Adressen: so dauert der Login immer gleich lang
// und verrät nicht über die Antwortzeit, ob es ein Konto gibt
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword(generateToken()));

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  if (!email.success) return { error: t.auth.invalidCredentials };

  // Drosselung: höchstens 5 Fehlversuche je Adresse und 30 je IP in 15 Minuten
  const ip = clientIp(await headers());
  const mailKey = `login-mail:${email.data}`;
  const ipKey = `login-ip:${ip}`;
  if (isLimited(mailKey, 5, LOGIN_WINDOW) || isLimited(ipKey, 30, LOGIN_WINDOW)) return { error: t.auth.tooManyAttempts };

  const user = await db.user.findUnique({ where: { email: email.data } });
  const ok = user ? await verifyPassword(password, user.passwordHash) : (await verifyPassword(password, await getDummyHash()), false);
  if (!user || !ok) {
    recordHit(mailKey, LOGIN_WINDOW);
    recordHit(ipKey, LOGIN_WINDOW);
    return { error: t.auth.invalidCredentials };
  }
  clearHits(mailKey);
  await createSession(user.id);
  redirect("/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/** Erstes Konto anlegen – nur möglich, solange es noch gar keine Konten gibt */
export async function setupAction(_: FormState, formData: FormData): Promise<FormState> {
  if ((await db.user.count()) > 0) redirect("/login");
  const parsed = newAccountSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      passwordHash: await hashPassword(parsed.data.password),
      isAdmin: true,
    },
  });
  await createSession(user.id);
  redirect("/dashboard");
}

async function findValidLink(token: string) {
  const link = await db.accessLink.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!link || link.usedAt || link.expiresAt < new Date()) return null;
  return link;
}

/** Einladung annehmen oder Passwort-Reset durchführen */
export async function redeemLinkAction(token: string, _: FormState, formData: FormData): Promise<FormState> {
  const link = await findValidLink(token);
  if (!link) return { error: t.auth.linkInvalid };

  if (link.purpose === "INVITE") {
    const parsed = newAccountSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: firstError(parsed.error) };
    const email = parsed.data.email.toLowerCase();
    if (await db.user.findUnique({ where: { email } })) return { error: t.auth.emailTaken };
    const user = await db.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: { name: parsed.data.name, email, passwordHash: await hashPassword(parsed.data.password) },
      });
      await tx.accessLink.update({ where: { id: link.id }, data: { usedAt: new Date() } });
      return u;
    });
    await createSession(user.id);
  } else {
    if (!link.user) return { error: t.auth.linkInvalid };
    const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { error: firstError(parsed.error) };
    const problem = passwordProblem(parsed.data.password, { email: link.user.email });
    if (problem) return { error: problem };
    const passwordHash = await hashPassword(parsed.data.password);
    await db.$transaction([
      db.user.update({ where: { id: link.user.id }, data: { passwordHash } }),
      db.session.deleteMany({ where: { userId: link.user.id } }), // alte Anmeldungen beenden
      db.accessLink.update({ where: { id: link.id }, data: { usedAt: new Date() } }),
    ]);
    await createSession(link.user.id);
  }
  redirect("/dashboard");
}

export async function getLinkInfo(token: string) {
  const link = await findValidLink(token);
  if (!link) return null;
  // Reset: Konto-Adresse; Einladung: Adresse, an die sie ging (Formular vorausfüllen)
  return { purpose: link.purpose, email: link.user?.email ?? link.email ?? null };
}

export type ForgotState = { error?: string; sentTo?: string } | undefined;

const HOUR = 60 * 60 * 1000;

/**
 * „Passwort vergessen“: schickt einen Reset-Link (1 Stunde gültig) an die Adresse, falls es dazu ein Konto gibt.
 * Die Antwort ist immer gleich und der Versand läuft nach der Antwort, damit niemand herausfindet, welche Adressen ein Konto haben.
 */
export async function forgotPasswordAction(_: ForgotState, formData: FormData): Promise<ForgotState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!email.success) return { error: t.auth.invalidEmail };
  if (!(await mailConfigured())) return { error: t.auth.forgotNoMail };

  const ip = clientIp(await headers());
  // höchstens 5 Anfragen je IP und 10 je Adresse in 15 Minuten
  if (!allowRequest(`forgot-ip:${ip}`, 5, 15 * 60_000) || !allowRequest(`forgot-mail:${email.data}`, 10, 15 * 60_000)) {
    return { error: t.auth.forgotTooMany };
  }

  const origin = await appOrigin();
  after(async () => {
    const user = await db.user.findUnique({ where: { email: email.data }, select: { id: true, name: true, email: true } });
    if (!user) return;
    // höchstens ein Link alle 2 Minuten je Konto (schützt das Postfach vor Mail-Bomben)
    const recent = await db.accessLink.count({
      where: { userId: user.id, purpose: "PASSWORD_RESET", createdAt: { gt: new Date(Date.now() - 2 * 60_000) } },
    });
    if (recent > 0) return;

    const token = generateToken();
    const expiresAt = new Date(Date.now() + HOUR);
    await db.$transaction([
      // ältere, unbenutzte Reset-Links für dieses Konto ungültig machen
      db.accessLink.deleteMany({ where: { userId: user.id, purpose: "PASSWORD_RESET", usedAt: null } }),
      db.accessLink.create({
        data: { tokenHash: hashToken(token), purpose: "PASSWORD_RESET", userId: user.id, createdById: user.id, expiresAt },
      }),
    ]);

    const M = t.auth.resetMail;
    const url = `${origin}/link/${token}`;
    const paragraphs = [M.hello(user.name), M.body];
    const validity = M.validity(formatDateTime(expiresAt));
    try {
      await sendMail({
        to: user.email,
        subject: M.subject,
        text: [...paragraphs, "", `${M.button}: ${url}`, "", validity, "", M.footer].join("\n"),
        html: mailLayout({ title: M.title, paragraphs, button: { label: M.button, url }, footer: `${validity} ${M.footer}` }),
      });
    } catch (e) {
      console.error("Mail zum Zurücksetzen des Passworts fehlgeschlagen", e);
    }
  });

  return { sentTo: email.data };
}
