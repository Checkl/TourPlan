import { Alert } from "@/components/ui";
import { t } from "@/i18n/de";
import { getLinkInfo } from "../../actions";
import { AuthCard } from "../../AuthCard";
import { RedeemForm } from "../../AuthForms";

// Einladungs- bzw. Passwort-Reset-Link, den ein Admin erzeugt hat
export default async function LinkPage({ params }: PageProps<"/link/[token]">) {
  const { token } = await params;
  const info = await getLinkInfo(token);
  if (!info) {
    return (
      <AuthCard title={t.auth.inviteTitle}>
        <Alert>{t.auth.linkInvalid}</Alert>
      </AuthCard>
    );
  }
  const isInvite = info.purpose === "INVITE";
  return (
    <AuthCard
      title={isInvite ? t.auth.inviteTitle : t.auth.resetTitle}
      intro={isInvite ? t.auth.inviteIntro : t.auth.resetIntro(info.email ?? "")}
    >
      <RedeemForm token={token} purpose={info.purpose} email={info.email} />
    </AuthCard>
  );
}
