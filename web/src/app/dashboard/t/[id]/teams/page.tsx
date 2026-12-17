import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { freeSlots, occupiedSlots, parseFields } from "@/lib/domain/registration";
import { mailConfigured } from "@/lib/mail";
import { paymentActive } from "@/lib/payment";
import { TeamsClient, type TeamRow } from "./TeamsClient";

export default async function TeamsPage({ params }: PageProps<"/dashboard/t/[id]/teams">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      maxTeams: true,
      registrationFields: true,
      teamMailsEnabled: true,
      entryFeeCents: true,
      paymentHolder: true,
      paymentIban: true,
      paymentBic: true,
      paymentNote: true,
      teams: { orderBy: [{ registeredAt: "asc" }, { name: "asc" }] },
    },
  });

  const teams: TeamRow[] = tr.teams.map((tm) => ({
    id: tm.id,
    name: tm.name,
    contactName: tm.contactName ?? "",
    contactEmail: tm.contactEmail ?? "",
    status: tm.status,
    seed: tm.seed,
    registeredAt: tm.registeredAt.toISOString(),
    viaForm: tm.viaForm,
    extra: (tm.extraFields ?? {}) as Record<string, string | boolean>,
    paidAt: tm.paidAt?.toISOString() ?? null,
  }));

  const counts = {
    CONFIRMED: teams.filter((x) => x.status === "CONFIRMED").length,
    PENDING: teams.filter((x) => x.status === "PENDING").length,
  };
  const occupied = occupiedSlots(counts);

  return (
    <TeamsClient
      tournamentId={id}
      teams={teams}
      fields={parseFields(tr.registrationFields)}
      maxTeams={tr.maxTeams}
      free={freeSlots(tr.maxTeams, occupied)}
      occupied={occupied}
      mailEnabled={mailConfigured() && tr.teamMailsEnabled}
      payment={paymentActive(tr)}
    />
  );
}
