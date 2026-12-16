import { requireTournamentAccess } from "@/lib/auth/access";
import { finalView, loadResultsContext } from "@/lib/results";
import { FinalClient } from "./FinalClient";

export default async function FinalPage({ params }: PageProps<"/dashboard/t/[id]/final">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const ctx = await loadResultsContext(id);
  return <FinalClient tournamentId={id} view={finalView(ctx)} teams={ctx.tr.teams.map((x) => ({ id: x.id, name: x.name }))} hasStages={ctx.stages.length > 0} />;
}
