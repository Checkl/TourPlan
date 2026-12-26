import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { cx } from "@/components/ui";
import { occupiedSlots, registrationState, withCapacity } from "@/lib/domain/registration";
import { formatDateTime } from "@/lib/format";
import { isHex, textOnPrimary } from "@/lib/publicTheme";
import logo from "../../public/logo.png";
import { t } from "@/i18n/de";

const H = t.home;

type Listed = Awaited<ReturnType<typeof loadListed>>[number];

/** Öffentlich gelistete Turniere (nie Entwürfe) */
async function loadListed() {
  const rows = await db.tournament.findMany({
    where: { listedPublicly: true, status: { not: "DRAFT" } },
    orderBy: [{ startsAt: { sort: "asc", nulls: "last" } }, { name: "asc" }],
    select: {
      slug: true,
      name: true,
      discipline: true,
      startsAt: true,
      location: true,
      status: true,
      themePrimary: true,
      registrationEnabled: true,
      registrationOpensAt: true,
      registrationClosesAt: true,
      maxTeams: true,
      registrationMode: true,
      maxPlayers: true,
      players: { where: { status: { not: "WAITLIST" } }, select: { id: true } },
      waitlistEnabled: true,
      registrationNeedsApproval: true,
      teams: { select: { status: true, reservedUntil: true } },
    },
  });
  return rows.map(({ teams, players, ...tr }) => {
    const state = registrationState(withCapacity(tr), tr.registrationMode === "PLAYERS" ? players.length : occupiedSlots(teams));
    return { ...tr, teamCount: teams.filter((x) => x.status === "CONFIRMED").length, registrationOpen: state === "OPEN" || state === "WAITLIST_ONLY" };
  });
}

export default async function Home() {
  await connection(); // Turnierliste bei jedem Aufruf frisch aus der Datenbank
  const listed = await loadListed();
  const running = listed.filter((x) => x.status === "RUNNING");
  const upcoming = listed.filter((x) => x.status === "REGISTRATION");
  // vergangene: neueste zuerst
  const past = listed.filter((x) => x.status === "FINISHED").reverse().slice(0, 12);

  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-12 px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
      <section className="flex flex-col gap-4">
        <Image src={logo} alt="" className="h-24 w-auto self-start" priority />
        <h1 className="text-5xl font-extrabold">{t.app.name}</h1>
        <p className="max-w-3xl text-lg text-zinc-600 dark:text-zinc-400">{H.tagline}</p>
      </section>

      <TournamentSection title={H.running} items={running} />
      <TournamentSection title={H.upcoming} items={upcoming} />
      <TournamentSection title={H.past} items={past} />

      {listed.length === 0 && (
        <p className="rounded-3xl bg-paper px-6 py-8 text-center text-lg text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">{H.empty}</p>
      )}
    </main>
  );
}

function TournamentSection({ title, items }: { title: string; items: Listed[] }) {
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((tr) => (
          <li key={tr.slug}>
            <TournamentCard tr={tr} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TournamentCard({ tr }: { tr: Listed }) {
  // Kopf in der Turnierfarbe (wie die öffentliche Seite)
  const color = isHex(tr.themePrimary) ? tr.themePrimary : null;
  const darkText = color ? textOnPrimary(color) === "dark" : false;
  return (
    <Link
      href={`/t/${tr.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-3xl bg-paper transition-transform hover:-translate-y-0.5 dark:bg-zinc-900"
    >
      <div className={cx("relative overflow-hidden px-5 pt-5 pb-8", !color && "bg-brand-500", darkText ? "text-ink" : "text-white")} style={color ? { background: color } : undefined}>
        <svg className="absolute -top-10 -right-8 size-28" viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="40" fill="var(--color-sun)" />
        </svg>
        <div className="relative flex flex-wrap gap-2">
          <span className="rounded-full bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink">{t.tournament.discipline[tr.discipline]}</span>
          {tr.status === "RUNNING" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-0.5 text-xs font-bold text-zinc-50 uppercase">
              <span className="size-2 animate-pulse rounded-full bg-coral" />
              {t.live.badge}
            </span>
          )}
          {tr.registrationOpen && <span className="rounded-full bg-sun px-2.5 py-0.5 text-xs font-bold text-ink">{H.registration}</span>}
        </div>
        <h3 className="relative mt-3 text-2xl leading-tight font-extrabold text-balance">{tr.name}</h3>
      </div>
      <div className="flex flex-1 flex-col gap-1 px-5 py-4 text-sm">
        <p className="font-semibold">{tr.startsAt ? formatDateTime(tr.startsAt) : H.noDate}</p>
        <p className="text-zinc-500">{[tr.location, t.dashboard.teamCount(tr.teamCount)].filter(Boolean).join(" · ")}</p>
        <span className="mt-auto pt-3 font-semibold text-brand-700 group-hover:underline dark:text-brand-400">{H.open} →</span>
      </div>
    </Link>
  );
}
