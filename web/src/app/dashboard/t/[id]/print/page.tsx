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
      teamSheetNote: true,
      teams: { where: { status: "CONFIRMED" }, orderBy: { name: "asc" }, select: { id: true, name: true } },
    },
  });
  return (
    <PrintClient
      tournamentId={id}
      courts={tr.courts}
      stages={tr.stages}
      teams={tr.teams}
      teamNote={tr.teamSheetNote ?? ""}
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
