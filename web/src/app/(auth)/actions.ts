"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, hashToken, verifyPassword } from "@/lib/auth/crypto";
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
  .refine((d) => d.password === d.passwordRepeat, { message: t.auth.passwordMismatch });

const newPasswordSchema = z
  .object({ password: z.string().min(8, t.auth.passwordTooShort).max(200), passwordRepeat: z.string() })
  .refine((d) => d.password === d.passwordRepeat, { message: t.auth.passwordMismatch });

function firstError(e: z.ZodError) {
  return e.issues[0]?.message ?? t.wizard.errors.generic;
}

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const email = emailSchema.safeParse(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  if (!email.success) return { error: t.auth.invalidCredentials };
  const user = await db.user.findUnique({ where: { email: email.data } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { error: t.auth.invalidCredentials };
  }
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
