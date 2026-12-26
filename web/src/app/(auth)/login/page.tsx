import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/i18n/de";
import Link from "next/link";
import { mailConfigured } from "@/lib/mail";
import { AuthCard } from "../AuthCard";
import { LoginForm } from "../AuthForms";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  if ((await db.user.count()) === 0) redirect("/setup");
  return (
    <AuthCard title={t.auth.loginTitle}>
      <LoginForm />
      {(await mailConfigured()) ? (
        <Link href="/passwort-vergessen" className="mt-4 inline-block text-sm text-zinc-500 hover:underline">
          {t.auth.forgotLink}
        </Link>
      ) : (
        <p className="mt-4 text-sm text-zinc-500">{t.auth.forgotNoMail}</p>
      )}
    </AuthCard>
  );
}
