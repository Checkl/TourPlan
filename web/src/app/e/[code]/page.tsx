import type { Metadata } from "next";
import { Alert, Card } from "@/components/ui";
import { findCode, loadResultsContext, matchRows, stageFormats } from "@/lib/results";
import { t } from "@/i18n/de";
import { parseLive } from "@/lib/domain/results/live";
import { EntryClient } from "./EntryClient";

const E = t.results.entry;

// ohne Manifest: „Zum Home-Bildschirm“ merkt sich dann genau diese Adresse mit dem Code statt der Startseite
export const metadata: Metadata = { manifest: null };

export default async function CodeEntryPage({ params }: PageProps<"/e/[code]">) {
  const { code } = await params;
  const access = await findCode(code);
  if (!access) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8">
        <h1 className="mb-4 text-2xl font-bold tracking-tight">{E.title}</h1>
        <Alert>{E.invalid}</Alert>
      </main>
    );
  }
  const ctx = await loadResultsContext(access.tournamentId);
  const mine = matchRows(ctx)
    .filter((r) => (access.kind === "COURT" ? r.courtId === access.id : r.refereeId === access.id))
    .sort((a, b) => (a.slot ?? Infinity) - (b.slot ?? Infinity));
  // Jetzt: erstes offenes Spiel mit feststehenden Teams; danach die nächsten; zuletzt eingetragene zum Korrigieren
  const open = mine.filter((r) => !r.finished);
  const current = open.find((r) => r.status === "LIVE") ?? open.find((r) => r.teamsKnown) ?? null;
  const liveState = current ? parseLive(ctx.matches.find((m) => m.id === current.dbId)?.live) : null;
  const upcoming = open.filter((r) => r !== current).slice(0, 3);
  const done = mine.filter((r) => r.finished).slice(-3).reverse();

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">{E.title}</h1>
      <p className="mb-6 text-sm text-zinc-500">
        {access.kind === "COURT" ? E.forCourt(access.name, ctx.tr.name) : E.forTeam(access.name, ctx.tr.name)}
      </p>
      {!current && upcoming.length === 0 && done.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-500">{E.none}</p>
        </Card>
      ) : (
        <EntryClient code={code} current={current} liveState={liveState} upcoming={upcoming} done={done} formats={stageFormats(ctx)} />
      )}
    </main>
  );
}
