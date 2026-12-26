import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { mailConfigured } from "@/lib/mail";
import { formatDateTime } from "@/lib/format";
import { Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { paymentActive } from "@/lib/payment";
import { MessageForm, ProgressRefresh } from "./MessageForm";

const T = t.messages;

/** Läuft gerade noch ein Versand? (ältere Reste nach einem Neustart zählen nicht) */
function stillSending(history: { sent: number; failed: number; recipients: number; createdAt: Date }[]): boolean {
  const cutoff = Date.now() - 30 * 60_000;
  return history.some((m) => m.sent + m.failed < m.recipients && m.createdAt.getTime() > cutoff);
}

export default async function MessagesPage({ params, searchParams }: PageProps<"/dashboard/t/[id]/messages">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const { vorlage } = await searchParams;
  const [raw, teams, people, history] = await Promise.all([
    db.tournament.findUniqueOrThrow({
      where: { id },
      select: { registrationMode: true, name: true, startsAt: true, location: true, entryFeeCents: true, paymentMode: true, paymentOwnAccount: true, paymentHolder: true, paymentIban: true, paymentBic: true, paymentNote: true, resultEntryMode: true, confirmWithPin: true, pinLength: true },
    }),
    db.team.findMany({ where: { tournamentId: id }, select: { status: true, contactEmail: true, paidAt: true } }),
    db.player.findMany({ where: { tournamentId: id }, select: { status: true, email: true, paidAt: true } }),
    db.tournamentMessage.findMany({
      where: { tournamentId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { sentBy: { select: { name: true } } },
    }),
  ]);

  const tr = await withPaymentAccount(raw);
  const counts = {
    CONFIRMED: { mail: 0, none: 0, unpaidMail: 0 },
    PENDING: { mail: 0, none: 0, unpaidMail: 0 },
    WAITLIST: { mail: 0, none: 0, unpaidMail: 0 },
  };
  const players = tr.registrationMode === "PLAYERS";
  for (const tm of players ? people : teams.map((x) => ({ ...x, email: x.contactEmail }))) {
    counts[tm.status][tm.email ? "mail" : "none"]++;
    if (tm.email && !tm.paidAt) counts[tm.status].unpaidMail++;
  }
  const running = stillSending(history);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <MessageForm
        tournamentId={id}
        players={players}
        template={players && vorlage === "teams" ? T.teamsTemplate : null}
        tournamentName={tr.name}
        datum={tr.startsAt ? formatDateTime(tr.startsAt) : ""}
        ort={tr.location ?? ""}
        counts={counts}
        mailConfigured={await mailConfigured()}
        payment={paymentActive(tr)}
        pinLength={tr.confirmWithPin && tr.resultEntryMode === "CODES" ? tr.pinLength : null}
        online={tr.paymentMode === "ONLINE"}
      />
      <Card>
        <h2 className="mb-3 text-lg font-semibold">{T.history}</h2>
        {running && <ProgressRefresh />}
        {history.length === 0 ? (
          <p className="text-sm text-zinc-500">{T.noHistory}</p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {history.map((m) => {
              const done = m.sent + m.failed >= m.recipients;
              return (
                <li key={m.id} className="py-3">
                  <details>
                    <summary className="cursor-pointer list-none">
                      <span className="font-medium">{m.subject}</span>
                      <span className="block text-xs text-zinc-500">
                        {T.historyMeta(formatDateTime(m.createdAt), m.sentBy?.name ?? null, m.audience.map((a) => (players ? T.playerStatusLabel : T.statusLabel)[a]).join(", "))}
                      </span>
                      <span className={done && m.failed ? "text-xs text-red-700 dark:text-red-400" : "text-xs text-zinc-500"}>
                        {done ? T.done(m.sent, m.failed) : T.progress(m.sent + m.failed, m.recipients)}
                      </span>
                    </summary>
                    <p className="mt-2 text-sm whitespace-pre-line text-zinc-700 dark:text-zinc-300">{m.body}</p>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
