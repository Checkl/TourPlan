import Link from "next/link";
import { getPublicHeader, getPublicTournament } from "@/lib/public";
import { PublicHeader } from "@/components/public/PublicHeader";
import { freeSlots } from "@/lib/domain/registration";
import { formatDateTime } from "@/lib/format";
import { Card, cx } from "@/components/ui";
import { t } from "@/i18n/de";

const p = t.publicPage;

export default async function PublicTournamentPage({ params }: PageProps<"/t/[slug]">) {
  const { slug } = await params;
  const [{ tournament: tr, occupied, state }, header] = await Promise.all([getPublicTournament(slug), getPublicHeader(slug)]);
  const canRegister = state === "OPEN" || state === "WAITLIST_ONLY";

  const confirmed = tr.teams.filter((x) => x.status === "CONFIRMED");
  const pending = tr.teams.filter((x) => x.status === "PENDING");
  const waitlist = tr.teams.filter((x) => x.status === "WAITLIST");

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <PublicHeader tr={header} />

      {state !== "DISABLED" && (
        <Card
          className={cx(
            "mt-6 flex flex-wrap items-center justify-between gap-4",
            state === "WAITLIST_ONLY" && "border-amber-300 bg-amber-50 dark:border-amber-400/40 dark:bg-amber-400/10",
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
            <Link
              href={`/t/${tr.slug}/anmelden`}
              className="rounded-md bg-brand-500 px-4 py-2 text-sm font-medium text-white dark:text-zinc-950 hover:bg-brand-600 dark:hover:bg-brand-400"
            >
              {state === "WAITLIST_ONLY" ? p.submitWaitlist : p.register}
            </Link>
          )}
        </Card>
      )}

      {tr.showTeamList && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-semibold">{p.teamList}</h2>
          {tr.teams.length === 0 ? (
            <p className="text-sm text-zinc-500">{p.noTeams}</p>
          ) : (
            <div className="flex flex-col gap-4">
              <TeamList title={t.teams.sections.CONFIRMED} names={confirmed.map((x) => x.name)} />
              <TeamList title={t.teams.sections.PENDING} names={pending.map((x) => x.name)} />
              <TeamList title={t.teams.sections.WAITLIST} names={waitlist.map((x) => x.name)} numbered />
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function TeamList({ title, names, numbered }: { title: string; names: string[]; numbered?: boolean }) {
  if (names.length === 0) return null;
  const List = numbered ? "ol" : "ul";
  return (
    <Card>
      <h3 className="mb-2 text-sm font-semibold text-zinc-600 dark:text-zinc-400">
        {title} ({names.length})
      </h3>
      <List className={numbered ? "list-decimal pl-5 text-sm" : "grid gap-1 text-sm sm:grid-cols-2"}>
        {names.map((n, i) => (
          <li key={`${n}-${i}`}>{n}</li>
        ))}
      </List>
    </Card>
  );
}
