"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { currentSessionId, requireUser } from "@/lib/auth/session";
import { passwordProblem } from "@/lib/auth/passwordPolicy";
import { clientIp, isLimited, recordHit } from "@/lib/rateLimit";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { t } from "@/i18n/de";

const A = t.account;
type Result = { error?: string; ok?: string };

const schema = z
  .object({ current: z.string(), password: z.string().min(8, t.auth.passwordTooShort).max(200), passwordRepeat: z.string() })
  .refine((d) => d.password === d.passwordRepeat, { message: t.auth.passwordMismatch });

/** Passwort ändern (mit aktuellem Passwort); danach sind alle anderen Geräte abgemeldet */
export async function changePasswordAction(_: Result | undefined, formData: FormData): Promise<Result> {
  const user = await requireUser();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? t.wizard.errors.generic };

  // Raten des aktuellen Passworts bremsen
  const key = `pwchange:${user.id}:${clientIp(await headers())}`;
  if (isLimited(key, 5, 15 * 60_000)) return { error: t.auth.tooManyAttempts };
  const stored = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(parsed.data.current, stored.passwordHash))) {
    recordHit(key, 15 * 60_000);
    return { error: A.wrongCurrent };
  }
  if (parsed.data.current === parsed.data.password) return { error: A.same };
  const problem = passwordProblem(parsed.data.password, { email: user.email, name: user.name });
  if (problem) return { error: problem };

  const sid = await currentSessionId();
  await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(parsed.data.password) } }),
    db.session.deleteMany({ where: { userId: user.id, ...(sid ? { NOT: { id: sid } } : {}) } }),
  ]);
  revalidatePath("/konto");
  return { ok: A.changed };
}

/** Alle Sitzungen außer der aktuellen beenden */
export async function logoutOthersAction(): Promise<Result> {
  const user = await requireUser();
  const sid = await currentSessionId();
  await db.session.deleteMany({ where: { userId: user.id, ...(sid ? { NOT: { id: sid } } : {}) } });
  revalidatePath("/konto");
  return { ok: A.loggedOutOthers };
}
