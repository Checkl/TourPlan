import { requireTournamentAccess } from "@/lib/auth/access";
import { loadResultsContext, matchRows, stageFormats } from "@/lib/results";
import { ResultsClient } from "./ResultsClient";

export default async function ResultsPage({ params }: PageProps<"/dashboard/t/[id]/results">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const ctx = await loadResultsContext(id);
  const codeType = ctx.tr.resultCodeType;
  const codes =
    codeType === "COURT"
      ? ctx.tr.courts.map((c) => ({ name: c.name, code: c.accessCode }))
      : ctx.tr.teams.map((x) => ({ name: x.name, code: x.accessCode }));
  return (
    <ResultsClient
      tournamentId={id}
      rows={matchRows(ctx)}
      formats={stageFormats(ctx)}
      codeSettings={{ mode: ctx.tr.resultEntryMode === "CODES" ? "CODES" : "ADMIN_ONLY", type: codeType, codes }}
    />
  );
}
