import Link from "next/link";
import { redirect } from "next/navigation";
import { withPaymentAccount } from "@/lib/appSettings";
import { requireTournamentAccess } from "@/lib/auth/access";
import { db } from "@/lib/db";
import { freeSlots, parseFields } from "@/lib/domain/registration";
import { mailConfigured } from "@/lib/mail";
import { paymentActive } from "@/lib/payment";
import { DrawCard } from "./DrawCard";
import { PlayersClient, type PlayerRow } from "./PlayersClient";
import { t } from "@/i18n/de";

const M = t.players.manage;

export default async function PlayersPage({ params }: PageProps<"/dashboard/t/[id]/players">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const [raw, played] = await Promise.all([
    db.tournament.findUniqueOrThrow({
      where: { id },
      include: {
        players: { orderBy: [{ registeredAt: "asc" }, { name: "asc" }] },
        teams: { where: { fromDraw: true }, orderBy: { registeredAt: "asc" }, select: { id: true, name: true } },
        _count: { select: { stages: true } },
      },
    }),
    db.match.count({ where: { stage: { tournamentId: id }, OR: [{ status: { not: "SCHEDULED" } }, { sets: { some: {} } }] } }),
  ]);
  if (raw.registrationMode !== "PLAYERS") redirect(`/dashboard/t/${id}/registration`);
  const tr = await withPaymentAccount(raw);
  const players: PlayerRow[] = tr.players.map((x) => ({
    id: x.id,
    name: x.name,
    email: x.email ?? "",
    gender: x.gender,
    level: x.level,
    status: x.status,
    registeredAt: x.registeredAt.toISOString(),
    viaForm: x.viaForm,
    extra: (x.extraFields ?? {}) as Record<string, string | boolean>,
    paidAt: x.paidAt?.toISOString() ?? null,
    teamId: x.teamId,
  }));
  const teams = tr.teams.sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
  const occupied = players.filter((x) => x.status !== "WAITLIST").length;
  const mail = await mailConfigured();

  return (
    <div className="flex flex-col gap-6">
      <DrawCard
        tournamentId={id}
        teamSize={tr.teamSize}
        players={players.filter((x) => x.status === "CONFIRMED")}
        teams={teams}
        locked={played > 0}
        hasStages={tr._count.stages > 0}
      />
      {teams.length > 0 && mail && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {M.announce}{" "}
          <Link href={`/dashboard/t/${id}/messages?vorlage=teams`} className="text-brand-700 hover:underline dark:text-brand-400">
            {M.announceLink} →
          </Link>
        </p>
      )}
      <PlayersClient
        tournamentId={id}
        players={players}
        teams={teams}
        fields={parseFields(tr.registrationFields)}
        maxPlayers={tr.maxPlayers}
        free={freeSlots(tr.maxPlayers, occupied)}
        occupied={occupied}
        mailEnabled={mail && tr.teamMailsEnabled}
        payment={paymentActive(tr)}
      />
    </div>
  );
}
