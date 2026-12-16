import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { parseFields } from "@/lib/domain/registration";
import { dateToLocalInput } from "@/lib/timezone";
import { RegistrationSettings } from "./RegistrationSettings";

export default async function RegistrationPage({ params }: PageProps<"/dashboard/t/[id]/registration">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({ where: { id }, omit: { printLogo: true } });
  return (
    <RegistrationSettings
      tournamentId={id}
      slug={tr.slug}
      initial={{
        registrationEnabled: tr.registrationEnabled,
        registrationOpensAt: dateToLocalInput(tr.registrationOpensAt) || null,
        registrationClosesAt: dateToLocalInput(tr.registrationClosesAt) || null,
        maxTeams: tr.maxTeams,
        waitlistEnabled: tr.waitlistEnabled,
        registrationNeedsApproval: tr.registrationNeedsApproval,
        showTeamList: tr.showTeamList,
        registrationFields: parseFields(tr.registrationFields),
        registrationNotes: tr.registrationNotes,
      }}
    />
  );
}
