import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { mailConfigured } from "@/lib/mail";
import { t } from "@/i18n/de";
import { AuthCard } from "../AuthCard";
import { ForgotForm } from "../AuthForms";

export default async function ForgotPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  if (!(await mailConfigured())) redirect("/login");
  return (
    <AuthCard title={t.auth.forgotTitle} intro={t.auth.forgotIntro}>
      <ForgotForm />
    </AuthCard>
  );
}
