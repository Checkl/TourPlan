import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { Card, PageTitle, buttonClass } from "@/components/ui";
import { t } from "@/i18n/de";
import { ImportButton } from "./ImportButton";
import type { Prisma } from "@/generated/prisma/client";

const CARD = {
  id: true,
  name: true,
  status: true,
  discipline: true,
  startsAt: true,
  location: true,
  _count: { select: { teams: true } },
} satisfies Prisma.TournamentSelect;
type Listed = Prisma.TournamentGetPayload<{ select: typeof CARD }>;

export default async function DashboardPage() {
  const user = await requireUser();
  const memberships = await db.tournamentMember.findMany({
    where: { userId: user.id },
    select: { role: true, tournament: { select: CARD } },
    orderBy: { tournament: { startsAt: "desc" } },
  });

  // Admins sehen zusätzlich alle Turniere, an denen sie nicht beteiligt sind
  const others = user.isAdmin
    ? await db.tournament.findMany({
        where: { members: { none: { userId: user.id } } },
        select: { ...CARD, members: { where: { role: "OWNER" }, take: 1, select: { user: { select: { name: true } } } } },
        orderBy: { startsAt: "desc" },
      })
    : [];

  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <PageTitle
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <ImportButton />
            <Link href="/dashboard/new" className={buttonClass()}>
              {t.dashboard.newTournament}
            </Link>
          </div>
        }
      >
        {t.dashboard.title}
      </PageTitle>

      {memberships.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t.dashboard.empty}</p>
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {memberships.map(({ tournament: tr, role }) => (
            <TournamentItem key={tr.id} tr={tr} note={t.dashboard.role[role]} />
          ))}
        </ul>
      )}

      {others.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">{t.dashboard.others}</h2>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">{t.dashboard.othersHint}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {others.map((tr) => (
              <TournamentItem key={tr.id} tr={tr} note={tr.members[0] ? t.dashboard.createdBy(tr.members[0].user.name) : null} />
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function TournamentItem({ tr, note }: { tr: Listed; note: string | null }) {
  return (
    <li>
      <Link href={`/dashboard/t/${tr.id}`} className="block">
        <Card className="transition-colors hover:border-brand-500">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h3 className="font-semibold">{tr.name}</h3>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800">{t.tournament.status[tr.status]}</span>
          </div>
          <p className="text-sm text-zinc-500">
            {t.tournament.discipline[tr.discipline]} · {formatDateTime(tr.startsAt)}
            {tr.location ? ` · ${tr.location}` : ""}
          </p>
          <p className="mt-1 text-xs text-zinc-500">{[t.dashboard.teamCount(tr._count.teams), note].filter(Boolean).join(" · ")}</p>
        </Card>
      </Link>
    </li>
  );
}
