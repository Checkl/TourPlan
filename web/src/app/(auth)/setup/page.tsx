import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { t } from "@/i18n/de";
import { AuthCard } from "../AuthCard";
import { SetupForm } from "../AuthForms";

// Nur erreichbar, solange noch kein Konto existiert
export default async function SetupPage() {
  if ((await db.user.count()) > 0) redirect("/login");
  return (
    <AuthCard title={t.auth.setupTitle} intro={t.auth.setupIntro}>
      <SetupForm />
    </AuthCard>
  );
}
