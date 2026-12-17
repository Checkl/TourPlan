import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { parseFields } from "@/lib/domain/registration";
import { dateToLocalInput } from "@/lib/timezone";
import { RegistrationSettings } from "./RegistrationSettings";
import { TeamMailSettings } from "./TeamMailSettings";
import { mailConfigured } from "@/lib/mail";
import { parseMailTexts } from "@/lib/teamMailTexts";

export default async function RegistrationPage({
  params,
}: PageProps<"/dashboard/t/[id]/registration">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({ where: { id } });
  return (
    <div className="flex flex-col gap-6">
      <RegistrationSettings
        tournamentId={id}
        slug={tr.slug}
        initial={{
          registrationEnabled: tr.registrationEnabled,
          registrationOpensAt: dateToLocalInput(tr.registrationOpensAt) || null,
          registrationClosesAt:
            dateToLocalInput(tr.registrationClosesAt) || null,
          maxTeams: tr.maxTeams,
          waitlistEnabled: tr.waitlistEnabled,
          registrationNeedsApproval: tr.registrationNeedsApproval,
          showTeamList: tr.showTeamList,
          registrationFields: parseFields(tr.registrationFields),
          registrationNotes: tr.registrationNotes,
        }}
      />
      <TeamMailSettings
        tournamentId={id}
        tournamentName={tr.name}
        mailConfigured={mailConfigured()}
        initial={{
          enabled: tr.teamMailsEnabled,
          texts: parseMailTexts(tr.teamMailTexts),
        }}
      />
    </div>
  );
}
