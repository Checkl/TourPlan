import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { Card, PageTitle, buttonClass } from "@/components/ui";
import { t } from "@/i18n/de";
import { ImportButton } from "./ImportButton";

export default async function DashboardPage() {
  const user = await requireUser();
  const memberships = await db.tournamentMember.findMany({
    where: { userId: user.id },
    include: { tournament: { include: { _count: { select: { teams: true } } } } },
    orderBy: { tournament: { startsAt: "desc" } },
  });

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
            <li key={tr.id}>
              <Link href={`/dashboard/t/${tr.id}`} className="block">
                <Card className="transition-colors hover:border-brand-500">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <h2 className="font-semibold">{tr.name}</h2>
                    <span className="rounded bg-zinc-100 px-2 py-0.5 text-xs dark:bg-zinc-800">
                      {t.tournament.status[tr.status]}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-500">
                    {t.tournament.discipline[tr.discipline]} · {formatDateTime(tr.startsAt)}
                    {tr.location ? ` · ${tr.location}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {t.dashboard.teamCount(tr._count.teams)} · {t.dashboard.role[role]}
                  </p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
