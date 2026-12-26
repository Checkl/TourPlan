import { Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { requireAdmin } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loadMailConfig } from "@/lib/mail";
import { MailSettingsForm } from "../MailSettingsForm";

export default async function AdminMailPage() {
  await requireAdmin();
  const [mail, settings] = await Promise.all([
    loadMailConfig(),
    db.appSettings.findUnique({
      where: { id: 1 },
      select: { smtpHost: true, smtpPort: true, smtpUser: true, smtpPassEnc: true, mailFromName: true, mailFromAddress: true },
    }),
  ]);
  return (
    <Card>
      <h2 className="text-lg font-semibold">{t.admin.mail.title}</h2>
      <p className="mb-4 text-xs text-zinc-500">{t.admin.mail.hint}</p>
      <MailSettingsForm
        status={mail.source}
        hasPassword={mail.source === "app" && !!settings?.smtpPassEnc}
        initial={{
          host: settings?.smtpHost ?? "",
          port: String(settings?.smtpPort ?? 587),
          user: settings?.smtpUser ?? "",
          fromName: settings?.mailFromName ?? "",
          fromAddress: settings?.mailFromAddress ?? "",
        }}
      />
    </Card>
  );
}
