import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { PrintClient } from "./PrintClient";

export default async function PrintPage({ params }: PageProps<"/dashboard/t/[id]/print">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      resultEntryMode: true,
      confirmWithPin: true,
      printOrganizer: true,
      printSigner: true,
      printLogoType: true,
      certOrientation: true,
      certBackgroundType: true,
      courts: { orderBy: { order: "asc" }, select: { id: true, name: true } },
      stages: { orderBy: { order: "asc" }, select: { id: true, name: true } },
      teams: { where: { status: "CONFIRMED" }, select: { id: true } },
    },
  });
  return (
    <PrintClient
      tournamentId={id}
      courts={tr.courts}
      stages={tr.stages}
      teamCount={tr.teams.length}
      pins={tr.confirmWithPin && tr.resultEntryMode === "CODES"}
      settings={{
        organizer: tr.printOrganizer ?? "",
        signer: tr.printSigner ?? "",
        hasLogo: tr.printLogoType !== null,
        hasBackground: tr.certBackgroundType !== null,
        orientation: tr.certOrientation,
      }}
    />
  );
}
