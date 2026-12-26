import { requireTournamentAccess } from "@/lib/auth/access";
import { ensureEntryAccess, loadPins, loadResultsContext, matchRows, outdatedPairings, stageFormats } from "@/lib/results";
import { OutdatedPairings } from "./OutdatedPairings";
import { ResultsClient } from "./ResultsClient";

export default async function ResultsPage({ params }: PageProps<"/dashboard/t/[id]/results">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  await ensureEntryAccess(id);
  const ctx = await loadResultsContext(id);
  const codeType = ctx.tr.resultCodeType;
  const codes =
    codeType === "COURT"
      ? ctx.tr.courts.map((c) => ({ name: c.name, code: c.accessCode }))
      : ctx.tr.teams.map((x) => ({ name: x.name, code: x.accessCode }));
  return (
    <>
      {outdatedPairings(ctx).map((x) => (
        <OutdatedPairings key={x.stageId} tournamentId={id} {...x} />
      ))}
      <ResultsClient
        tournamentId={id}
        rows={matchRows(ctx)}
        courts={ctx.tr.courts.map((c) => ({ id: c.id, name: c.name }))}
        formats={stageFormats(ctx)}
        codeSettings={{ mode: ctx.tr.resultEntryMode === "CODES" ? "CODES" : "ADMIN_ONLY", type: codeType, codes, confirmWithPin: ctx.tr.confirmWithPin, pinLength: ctx.tr.pinLength }}
        pins={ctx.tr.resultEntryMode === "CODES" && ctx.tr.confirmWithPin ? await loadPins(id) : []}
      />
    </>
  );
}
