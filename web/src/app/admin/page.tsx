import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { Card, PageTitle } from "@/components/ui";
import { t } from "@/i18n/de";
import { loadMailConfig } from "@/lib/mail";
import { formatIban } from "@/lib/payment";
import { defaultPaymentAccount, defaultRegistrationNotes } from "@/lib/appSettings";
import { DefaultNotesForm } from "./DefaultNotesForm";
import { MailSettingsForm } from "./MailSettingsForm";
import { PaymentAccountForm } from "./PaymentAccountForm";
import { InviteCreator, RevokeButton, UserActions } from "./AdminClient";

export default async function AdminPage() {
  const me = await requireAdmin();
  const [users, openInvites, defaultNotes, mail, account, settings] = await Promise.all([
    db.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, isAdmin: true, createdAt: true } }),
    db.accessLink.findMany({
      where: { purpose: "INVITE", usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    }),
    defaultRegistrationNotes(),
    loadMailConfig(),
    defaultPaymentAccount(),
    db.appSettings.findUnique({
      where: { id: 1 },
      select: { smtpHost: true, smtpPort: true, smtpUser: true, smtpPassEnc: true, mailFromName: true, mailFromAddress: true },
    }),
  ]);

  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <PageTitle>{t.admin.title}</PageTitle>

      <Card className="mb-6">
        <h2 className="mb-4 text-lg font-semibold">{t.admin.invites}</h2>
        <InviteCreator mailEnabled={mail.config !== null} />
        <h3 className="mt-6 mb-2 text-sm font-semibold">{t.admin.openInvites}</h3>
        {openInvites.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.admin.noOpenInvites}</p>
        ) : (
          <ul className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {openInvites.map((inv) => (
              <li key={inv.id} className="flex items-center justify-between py-2">
                <span>
                  {[inv.email, inv.note].filter(Boolean).join(" · ") || t.common.none}{" "}
                  <span className="text-zinc-500">
                    · {t.admin.expires} {formatDateTime(inv.expiresAt)}
                  </span>
                </span>
                <RevokeButton linkId={inv.id} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mb-6">
        <h2 className="text-lg font-semibold">{t.admin.notesTitle}</h2>
        <p className="mb-4 text-xs text-zinc-500">{t.admin.notesHint}</p>
        <DefaultNotesForm initial={defaultNotes ?? ""} />
      </Card>

      <Card className="mb-6">
        <h2 className="text-lg font-semibold">{t.admin.accountTitle}</h2>
        <p className="mb-4 text-xs text-zinc-500">{t.admin.accountHint}</p>
        <PaymentAccountForm
          initial={{ holder: account?.paymentHolder ?? "", iban: account?.paymentIban ? formatIban(account.paymentIban) : "", bic: account?.paymentBic ?? "" }}
        />
      </Card>

      <Card className="mb-6">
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

      <Card>
        <h2 className="mb-4 text-lg font-semibold">{t.admin.users}</h2>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="text-sm">
                <div className="font-medium">
                  {u.name}{" "}
                  {u.isAdmin && (
                    <span className="ml-1 rounded bg-brand-100 px-1.5 py-0.5 text-xs text-brand-800 dark:bg-brand-900 dark:text-brand-200">
                      {t.admin.admin}
                    </span>
                  )}
                </div>
                <div className="text-zinc-500">
                  {u.email} · {t.admin.createdAt} {formatDate(u.createdAt)}
                </div>
              </div>
              <UserActions userId={u.id} name={u.name} isAdmin={u.isAdmin} isSelf={u.id === me.id} />
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
