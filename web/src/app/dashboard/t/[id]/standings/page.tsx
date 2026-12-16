import { requireTournamentAccess } from "@/lib/auth/access";
import { loadResultsContext, standingsView } from "@/lib/results";
import { StandingsClient } from "./StandingsClient";

export default async function StandingsPage({ params }: PageProps<"/dashboard/t/[id]/standings">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const ctx = await loadResultsContext(id);
  return <StandingsClient tournamentId={id} stages={standingsView(ctx)} />;
}
