import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { freeSlots, occupiedSlots, parseFields } from "@/lib/domain/registration";
import { mailConfigured } from "@/lib/mail";
import { formatEuro, paymentActive } from "@/lib/payment";
import { payPath } from "@/lib/payments/link";
import { availableProviders } from "@/lib/payments/providers";
import { canPay, releaseExpired } from "@/lib/payments/service";
import { t } from "@/i18n/de";
import { TeamsClient, type ReviewPayment, type TeamRow } from "./TeamsClient";

export default async function TeamsPage({ params }: PageProps<"/dashboard/t/[id]/teams">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  await releaseExpired(id);
  const tr = await withPaymentAccount(await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      slug: true,
      payments: { where: { status: "PAID", refundedAt: null }, orderBy: { paidAt: "desc" } },
      maxTeams: true,
      registrationFields: true,
      teamMailsEnabled: true,
      entryFeeCents: true, paymentMode: true,
      paymentOwnAccount: true, paymentHolder: true,
      paymentIban: true,
      paymentBic: true,
      paymentNote: true,
      registrationMode: true,
      teams: { orderBy: [{ registeredAt: "asc" }, { name: "asc" }], include: { players: { orderBy: { name: "asc" }, select: { name: true } } } },
    },
  }));

  const online = tr.paymentMode === "ONLINE" && paymentActive(tr);
  const byTeam = new Map(tr.teams.map((x) => [x.id, x]));
  // Die Zahlung, die ein Team bezahlt gemacht hat, trägt denselben Zeitpunkt; alles andere muss jemand ansehen
  const settled = (p: (typeof tr.payments)[number]) => {
    const team = p.teamId ? byTeam.get(p.teamId) : undefined;
    return team?.paidAt && p.paidAt && team.paidAt.getTime() === p.paidAt.getTime() ? team : undefined;
  };
  const review: ReviewPayment[] = tr.payments
    .filter((p) => settled(p)?.status !== "CONFIRMED" && settled(p)?.status !== "PENDING")
    .map((p) => ({
      id: p.id,
      team: p.teamName,
      amount: formatEuro(p.amountCents),
      paidAt: p.paidAt?.toISOString() ?? "",
      via: t.onlinePayment.mail.paidLine(t.onlinePayment.provider[p.provider], p.transactionCode),
      reason: settled(p) ? "waitlist" : p.teamId ? "duplicate" : "noTeam",
    }));

  const teams: TeamRow[] = tr.teams.map((tm) => ({
    id: tm.id,
    name: tm.name,
    members: tm.players.map((x) => x.name),
    contactName: tm.contactName ?? "",
    contactEmail: tm.contactEmail ?? "",
    status: tm.status,
    seed: tm.seed,
    registeredAt: tm.registeredAt.toISOString(),
    viaForm: tm.viaForm,
    extra: (tm.extraFields ?? {}) as Record<string, string | boolean>,
    paidAt: tm.paidAt?.toISOString() ?? null,
    reservedUntil: tm.reservedUntil?.toISOString() ?? null,
    payUrl: online && tm.payToken && canPay(tm) ? payPath(tr.slug, tm.payToken) : null,
    onlinePayment: (() => {
      const p = tr.payments.find((x) => settled(x)?.id === tm.id);
      return p ? { id: p.id, via: t.onlinePayment.mail.paidLine(t.onlinePayment.provider[p.provider], p.transactionCode) } : null;
    })(),
  }));

  const byPlayer = tr.registrationMode === "PLAYERS"; // Plätze und Startgeld gelten dann pro Person
  const maxTeams = byPlayer ? null : tr.maxTeams;
  const occupied = occupiedSlots(tr.teams);

  return (
    <TeamsClient
      tournamentId={id}
      teams={teams}
      fields={parseFields(tr.registrationFields)}
      maxTeams={maxTeams}
      free={freeSlots(maxTeams, occupied)}
      occupied={occupied}
      mailEnabled={(await mailConfigured()) && tr.teamMailsEnabled}
      payment={paymentActive(tr) && !byPlayer}
      online={online && availableProviders().length > 0}
      review={review}
    />
  );
}
