import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { t } from "@/i18n/de";
import { AuthCard } from "../AuthCard";
import { LoginForm } from "../AuthForms";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  if ((await db.user.count()) === 0) redirect("/setup");
  return (
    <AuthCard title={t.auth.loginTitle}>
      <LoginForm />
    </AuthCard>
  );
}
