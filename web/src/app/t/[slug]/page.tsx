import Link from "next/link";
import { getPublicHeader, getPublicResults, getPublicTournament } from "@/lib/public";
import { LiveHint, LiveProvider } from "@/components/public/Live";
import { OverviewModules } from "@/components/public/OverviewModules";
import { PublicHeader } from "@/components/public/PublicHeader";
import { Announcement } from "@/components/public/Announcement";
import { ContactNote } from "@/components/public/ContactNote";
import { freeSlots } from "@/lib/domain/registration";
import { formatDateTime } from "@/lib/format";
import { Card, cx, buttonClass } from "@/components/ui";
import { t } from "@/i18n/de";

const p = t.publicPage;

export default async function PublicTournamentPage({ params }: PageProps<"/t/[slug]">) {
  const { slug } = await params;
  const [{ tournament: tr, players, occupied, state }, header] = await Promise.all([getPublicTournament(slug), getPublicHeader(slug)]);
  const canRegister = state === "OPEN" || state === "WAITLIST_ONLY";
  const results = header.schedulePublished ? await getPublicResults(header.id) : null;
  const hasMatches = !!results && results.matches.length > 0;
  // Meldeliste nur vor dem Turnier; sobald es läuft (oder der Spielplan öffentlich ist), übernehmen die Live-Module
  const started = hasMatches || tr.status === "RUNNING" || tr.status === "FINISHED";

  const confirmed = tr.teams.filter((x) => x.status === "CONFIRMED");
  const pending = tr.teams.filter((x) => x.status === "PENDING" && !x.reservedUntil); // Reservierungen ohne Zahlung nicht öffentlich zeigen
  const waitlist = tr.teams.filter((x) => x.status === "WAITLIST");

  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <PublicHeader tr={header} />

      {state !== "DISABLED" && (
        <Card
          className={cx(
            "mt-6 flex flex-wrap items-center justify-between gap-4",
            state === "WAITLIST_ONLY" && "border border-amber-300 bg-amber-50 dark:border-amber-400/40 dark:bg-amber-400/10",
          )}
        >
          <div className="text-sm">
            <p className="font-medium">
              {state === "NOT_YET_OPEN" ? p.state.NOT_YET_OPEN(formatDateTime(tr.registrationOpensAt)) : p.state[state]}
            </p>
            {state === "OPEN" && tr.maxTeams !== null && (
              <p className="text-zinc-500">{p.freeSlots(freeSlots(tr.maxTeams, occupied))}</p>
            )}
            {canRegister && tr.registrationClosesAt && (
              <p className="text-zinc-500">{p.closesAt(formatDateTime(tr.registrationClosesAt))}</p>
            )}
          </div>
          {canRegister && (
            <Link href={`/t/${tr.slug}/anmelden`} className={buttonClass("primary", "w-full sm:w-auto")}>
              {state === "WAITLIST_ONLY" ? p.submitWaitlist : players ? t.players.register : p.register}
            </Link>
          )}
        </Card>
      )}

      {results && hasMatches && (
        <LiveProvider slug={tr.slug} renderedAt={results.renderedAt}>
          <LiveHint />
          <div className="mt-6">
            <OverviewModules
              slug={tr.slug}
              matches={results.matches}
              courts={results.courts}
              teams={results.teams}
              tables={results.tables}
              final={{ rows: results.final.rows, complete: results.final.complete }}
            />
          </div>
        </LiveProvider>
      )}

      {tr.showTeamList && !started && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-semibold">{p.teamList}</h2>
          {players && !tr.teams.some((x) => x.status === "CONFIRMED") ? (
            <PlayerLists players={players} />
          ) : tr.teams.length === 0 ? (
            <p className="text-sm text-zinc-500">{p.noTeams}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <TeamList title={t.teams.sections.CONFIRMED} names={confirmed.map((x) => x.name)} members={players ? confirmed.map((x) => players.filter((y) => y.teamId === x.id).map((y) => y.name)) : undefined} />
              {players && <TeamList title={t.players.noTeamYet} names={players.filter((x) => x.status === "CONFIRMED" && !x.teamId).map((x) => x.name)} />}
              <TeamList title={t.teams.sections.PENDING} names={pending.map((x) => x.name)} />
              <TeamList title={t.teams.sections.WAITLIST} names={waitlist.map((x) => x.name)} numbered />
            </div>
          )}
        </section>
      )}

      <ContactNote email={tr.organizerEmail} className="mt-8 w-fit max-w-full" />

      <Announcement
        className="mt-8"
        a={{ title: tr.announcementTitle, text: tr.announcementText, linkLabel: tr.announcementLinkLabel, linkUrl: tr.announcementLinkUrl, icon: tr.announcementIcon }}
      />
    </main>
  );
}

function PlayerLists({ players }: { players: { name: string; status: "CONFIRMED" | "PENDING" | "WAITLIST" }[] }) {
  if (players.length === 0) return <p className="text-sm text-zinc-500">{p.noTeams}</p>;
  const names = (s: "CONFIRMED" | "PENDING" | "WAITLIST") => players.filter((x) => x.status === s).map((x) => x.name);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.players.publicHint}</p>
      <TeamList title={t.players.sections.CONFIRMED} names={names("CONFIRMED")} />
      <TeamList title={t.players.sections.PENDING} names={names("PENDING")} />
      <TeamList title={t.players.sections.WAITLIST} names={names("WAITLIST")} numbered />
    </div>
  );
}

function TeamList({ title, names, numbered, members }: { title: string; names: string[]; numbered?: boolean; members?: string[][] }) {
  if (names.length === 0) return null;
  const List = numbered ? "ol" : "ul";
  return (
    <Card>
      <h3 className="mb-2 text-sm font-semibold text-zinc-600 dark:text-zinc-400">
        {title} ({names.length})
      </h3>
      <List className={numbered ? "list-decimal pl-5 text-sm" : "grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}>
        {names.map((n, i) => (
          <li key={`${n}-${i}`}>
            {n}
            {members?.[i] && members[i].length > 0 && <span className="block text-xs text-zinc-500">{members[i].join(", ")}</span>}
          </li>
        ))}
      </List>
    </Card>
  );
}
