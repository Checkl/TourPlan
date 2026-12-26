import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { formatDateTime } from "@/lib/format";
import { matchFormatSchema, scoringSchema } from "@/lib/domain/settings";
import Link from "next/link";
import { Card, cx } from "@/components/ui";
import { t } from "@/i18n/de";
import { AddMemberForm, DeleteTournament, RemoveMemberButton } from "./ManageClient";

export default async function TournamentPage({ params }: PageProps<"/dashboard/t/[id]">) {
  const { id } = await params;
  const { role } = await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id },
    include: {
      courts: { orderBy: { order: "asc" } },
      members: { include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { addedAt: "asc" } },
      _count: { select: { teams: true, players: true } },
    },
  });
  const isOwner = role === "OWNER";
  const [confirmed, stages, scheduled] = await Promise.all([
    db.team.count({ where: { tournamentId: id, status: "CONFIRMED" } }),
    db.stage.count({ where: { tournamentId: id } }),
    db.match.count({ where: { stage: { tournamentId: id }, timeSlot: { not: null } } }),
  ]);
  const C = t.tournament.checklistSteps;
  const base = `/dashboard/t/${id}`;
  const byPlayer = tr.registrationMode === "PLAYERS";
  const drawn = byPlayer ? await db.team.count({ where: { tournamentId: id, fromDraw: true } }) : 0;
  const checklist = [
    {
      href: `${base}/registration`,
      label: C.registration.label,
      done: tr.registrationEnabled,
      text: tr.registrationEnabled ? (byPlayer ? C.players.registered(tr._count.players) : C.registration.done(tr._count.teams)) : C.registration.todo,
    },
    { href: `${base}/settings`, label: C.settings.label, done: null, text: C.settings.hint },
    ...(byPlayer ? [{ href: `${base}/players`, label: C.players.label, done: drawn > 0, text: drawn ? C.players.done(drawn) : C.players.todo }] : []),
    { href: `${base}/teams`, label: C.teams.label, done: confirmed >= 2, text: confirmed ? C.teams.done(confirmed) : C.teams.todo },
    { href: `${base}/phases`, label: C.phases.label, done: stages > 0, text: stages ? C.phases.done(stages) : C.phases.todo },
    { href: `${base}/schedule`, label: C.schedule.label, done: scheduled > 0, text: scheduled ? C.schedule.done(scheduled) : C.schedule.todo },
  ];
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

      <Card className="mt-6">
        <h2 className="mb-3 text-lg font-semibold">{t.tournament.checklist}</h2>
        <ol className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
          {checklist.map((c, i) => (
            <li key={c.href}>
              <Link href={c.href} className="group flex items-center gap-3 py-2.5">
                <span
                  className={cx(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    c.done ? "bg-brand-500 text-white dark:text-zinc-950" : "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
                  )}
                >
                  {c.done ? "✓" : i + 1}
                </span>
                <span className="font-medium group-hover:underline">{c.label}</span>
                <span className="text-zinc-500">{c.text}</span>
                <span className="ml-auto text-zinc-400 group-hover:text-brand-700 dark:group-hover:text-brand-400">→</span>
              </Link>
            </li>
          ))}
        </ol>
      </Card>

      {isOwner && (
        <div className="mt-10 border-t border-zinc-200 pt-6 dark:border-zinc-800">
          <DeleteTournament tournamentId={tr.id} />
        </div>
      )}
    </>
  );
}
