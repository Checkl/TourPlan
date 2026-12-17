import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { Card, PageTitle } from "@/components/ui";
import { t } from "@/i18n/de";
import { ChangePasswordForm, LogoutOthersButton } from "./AccountForms";

const A = t.account;

export default async function AccountPage() {
  const user = await requireUser();
  const sessions = await db.session.count({ where: { userId: user.id, expiresAt: { gt: new Date() } } });
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <PageTitle>{A.title}</PageTitle>
      <div className="flex flex-col gap-6">
        <Card>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            <dt className="text-zinc-500">{A.name}</dt>
            <dd className="font-medium">{user.name}</dd>
            <dt className="text-zinc-500">{A.email}</dt>
            <dd className="font-medium">{user.email}</dd>
          </dl>
        </Card>
        <Card>
          <h2 className="mb-4 text-lg font-semibold">{A.passwordTitle}</h2>
          <ChangePasswordForm email={user.email} />
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{A.sessionsTitle}</h2>
          <p className="text-sm">{A.sessions(sessions)}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{A.sessionHint}</p>
          {sessions > 1 && <LogoutOthersButton />}
        </Card>
      </div>
    </main>
  );
}
