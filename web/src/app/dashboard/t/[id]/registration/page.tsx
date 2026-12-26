import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { defaultPaymentAccount, defaultRegistrationNotes } from "@/lib/appSettings";
import { parseFields } from "@/lib/domain/registration";
import { dateToLocalInput } from "@/lib/timezone";
import { RegistrationSettings } from "./RegistrationSettings";
import { TeamMailSettings } from "./TeamMailSettings";
import { PaymentSettings } from "./PaymentSettings";
import { formatIban } from "@/lib/payment";
import { availableProviders } from "@/lib/payments/providers";
import { mailConfigured } from "@/lib/mail";
import { parseMailTexts } from "@/lib/teamMailTexts";

export default async function RegistrationPage({
  params,
}: PageProps<"/dashboard/t/[id]/registration">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const [tr, defaultNotes, central] = await Promise.all([
    db.tournament.findUniqueOrThrow({ where: { id } }),
    defaultRegistrationNotes(),
    defaultPaymentAccount(),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <RegistrationSettings
        tournamentId={id}
        slug={tr.slug}
        defaultNotes={defaultNotes}
        initial={{
          registrationEnabled: tr.registrationEnabled,
          registrationOpensAt: dateToLocalInput(tr.registrationOpensAt) || null,
          registrationClosesAt:
            dateToLocalInput(tr.registrationClosesAt) || null,
          registrationMode: tr.registrationMode,
          teamSize: tr.teamSize,
          maxPlayers: tr.maxPlayers,
          maxTeams: tr.maxTeams,
          waitlistEnabled: tr.waitlistEnabled,
          registrationNeedsApproval: tr.registrationNeedsApproval,
          showTeamList: tr.showTeamList,
          registrationFields: parseFields(tr.registrationFields),
          registrationNotesMode: tr.registrationNotesMode,
          registrationNotes: tr.registrationNotes,
        }}
      />
      <PaymentSettings
        tournamentId={id}
        central={central ? { holder: central.paymentHolder ?? "", iban: formatIban(central.paymentIban ?? "") } : null}
        players={tr.registrationMode === "PLAYERS"}
        onlineAvailable={availableProviders().length > 0}
        initial={{
          mode: tr.paymentMode,
          deadlineDays: String(tr.paymentDeadlineDays),
          fee: tr.entryFeeCents ? (tr.entryFeeCents / 100).toFixed(2).replace(".", ",") : "",
          ownAccount: tr.paymentOwnAccount || !central,
          holder: tr.paymentHolder ?? "",
          iban: tr.paymentIban ? formatIban(tr.paymentIban) : "",
          bic: tr.paymentBic ?? "",
          note: tr.paymentNote ?? "",
        }}
      />
      <TeamMailSettings
        tournamentId={id}
        tournamentName={tr.name}
        players={tr.registrationMode === "PLAYERS"}
        mailConfigured={await mailConfigured()}
        initial={{
          enabled: tr.teamMailsEnabled,
          texts: parseMailTexts(tr.teamMailTexts),
        }}
      />
    </div>
  );
}
