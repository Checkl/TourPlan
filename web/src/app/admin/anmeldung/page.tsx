import { Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { defaultPaymentAccount, defaultRegistrationNotes } from "@/lib/appSettings";
import { requireAdmin } from "@/lib/auth/session";
import { formatIban } from "@/lib/payment";
import { DefaultNotesForm } from "../DefaultNotesForm";
import { PaymentAccountForm } from "../PaymentAccountForm";

/** Vorgaben für alle Turniere: Standardtext im Anmeldeformular und Bankverbindung */
export default async function AdminRegistrationPage() {
  await requireAdmin();
  const [defaultNotes, account] = await Promise.all([defaultRegistrationNotes(), defaultPaymentAccount()]);
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="text-lg font-semibold">{t.admin.notesTitle}</h2>
        <p className="mb-4 text-xs text-zinc-500">{t.admin.notesHint}</p>
        <DefaultNotesForm initial={defaultNotes ?? ""} />
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">{t.admin.accountTitle}</h2>
        <p className="mb-4 text-xs text-zinc-500">{t.admin.accountHint}</p>
        <PaymentAccountForm
          initial={{ holder: account?.paymentHolder ?? "", iban: account?.paymentIban ? formatIban(account.paymentIban) : "", bic: account?.paymentBic ?? "" }}
        />
      </Card>
    </div>
  );
}
