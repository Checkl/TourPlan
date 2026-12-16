import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { formatDateTime } from "@/lib/format";
import { matchFormatSchema, scoringSchema } from "@/lib/domain/settings";
import { Alert, Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { AddMemberForm, DeleteTournament, RemoveMemberButton } from "./ManageClient";

export default async function TournamentPage({ params }: PageProps<"/dashboard/t/[id]">) {
  const { id } = await params;
  const { role } = await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id },
    omit: { printLogo: true },
    include: {
      courts: { orderBy: { order: "asc" } },
      members: { include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { addedAt: "asc" } },
      _count: { select: { teams: true } },
    },
  });
  const isOwner = role === "OWNER";
  const mf = matchFormatSchema.parse(tr.matchFormat);
  const scoring = scoringSchema.parse(tr.scoring);
  const w = t.wizard;

  const format = mf.type === "TIMED" ? `${w.formatTimed}, ${w.timedSummary(mf.minutes, tr.breakMinutes)}` : w.setsSummary(mf);

  return (
    <>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-lg font-semibold">{t.tournament.overview}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-zinc-500">{w.discipline}</dt>
            <dd>{t.tournament.discipline[tr.discipline]}</dd>
            <dt className="text-zinc-500">{w.date}</dt>
            <dd>{formatDateTime(tr.startsAt)}</dd>
            <dt className="text-zinc-500">{w.location}</dt>
            <dd>{tr.location ?? t.common.none}</dd>
            <dt className="text-zinc-500">{w.formatType}</dt>
            <dd>{format}</dd>
            <dt className="text-zinc-500">{w.scoring}</dt>
            <dd>{scoring.tieBreakers.map((tb) => w.tieBreaker[tb]).join(" → ")}</dd>
            <dt className="text-zinc-500">{w.courts}</dt>
            <dd>{tr.courts.map((c) => c.name).join(", ")}</dd>
            <dt className="text-zinc-500">{w.teams}</dt>
            <dd>{tr._count.teams}</dd>
            <dt className="text-zinc-500">{w.resultEntry}</dt>
            <dd>{w.resultEntryMode[tr.resultEntryMode]}</dd>
          </dl>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">{t.tournament.members}</h2>
          <ul className="mb-4 divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {tr.members.map((m) => (
              <li key={m.userId} className="flex items-center justify-between py-2">
                <span>
                  {m.user.name} <span className="text-zinc-500">· {t.dashboard.role[m.role]}</span>
                </span>
                {isOwner && m.role !== "OWNER" && <RemoveMemberButton tournamentId={tr.id} userId={m.userId} />}
              </li>
            ))}
          </ul>
          {isOwner && <AddMemberForm tournamentId={tr.id} />}
        </Card>
      </div>

      <div className="mt-6">
        <Alert kind="info">{t.tournament.nextSteps}</Alert>
      </div>

      {isOwner && (
        <div className="mt-10 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <DeleteTournament tournamentId={tr.id} />
        </div>
      )}
    </>
  );
}
