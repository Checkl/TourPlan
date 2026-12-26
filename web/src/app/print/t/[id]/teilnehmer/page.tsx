import { PrintHeader, PrintShell } from "@/components/print/PrintShell";
import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatEuro, paymentActive } from "@/lib/payment";
import { parseFields, plainLabel } from "@/lib/domain/registration";
import { formatExtraValue } from "@/components/ExtraFieldInput";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const P = t.print.participants;
const STATUS_ORDER = { CONFIRMED: 0, PENDING: 1, WAITLIST: 2 } as const;

/** Teilnehmerliste mit Bezahlstatus (nur Turnierleitung) */
export default async function ParticipantsPrintPage({ params, searchParams }: PageProps<"/print/t/[id]/teilnehmer">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const q = await searchParams;
  const on = (k: string) => q[k] === "1";
  const statuses: ("CONFIRMED" | "PENDING" | "WAITLIST")[] = ["CONFIRMED", ...(on("wartend") ? (["PENDING"] as const) : []), ...(on("warteliste") ? (["WAITLIST"] as const) : [])];

  const tr = await withPaymentAccount(await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      name: true,
      startsAt: true,
      location: true,
      registrationMode: true,
      registrationFields: true,
      entryFeeCents: true, paymentMode: true,
      paymentOwnAccount: true, paymentHolder: true,
      paymentIban: true,
      paymentBic: true,
      paymentNote: true,
      teams: {
        where: { status: { in: statuses } },
        select: { id: true, name: true, status: true, contactName: true, contactEmail: true, extraFields: true, paidAt: true, registeredAt: true },
      },
    },
  }));
  const byPlayer = tr.registrationMode === "PLAYERS";
  const people = byPlayer
    ? await db.player.findMany({ where: { tournamentId: id, status: { in: statuses } }, include: { team: { select: { name: true } } } })
    : [];
  // Bei Einzelanmeldung eine Zeile pro Person, mit ausgelostem Team statt Ansprechperson
  const entries = byPlayer
    ? people.map((x) => ({ ...x, teamName: x.team?.name ?? "–", contactName: null, contactEmail: x.email }))
    : tr.teams.map((x) => ({ ...x, teamName: null }));
  const teams = entries.sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, "de", { sensitivity: "base", numeric: true }),
  );
  const fields = on("angaben") ? parseFields(tr.registrationFields) : [];
  const payment = paymentActive(tr);
  const contact = on("kontakt");
  const checkin = on("anwesend");
  const showStatus = statuses.length > 1;

  const confirmed = teams.filter((x) => x.status === "CONFIRMED");
  const paidCount = confirmed.filter((x) => x.paidAt).length;
  const sub = [tr.startsAt ? formatDate(tr.startsAt) : null, tr.location, (byPlayer ? P.playerSummary : P.summary)(teams.length)].filter(Boolean).join(" · ");

  const box = <span className="inline-block size-4 border border-zinc-500 align-middle" aria-hidden="true" />;

  return (
    <PrintShell title={P.title}>
      <PrintHeader tournament={tr.name} title={P.title} sub={sub} right={<span className="text-xs text-zinc-500">{t.print.schedule.printedAt(formatDateTime(new Date()))}</span>} />
      {payment && (
        <p className="mb-3 text-sm">
          {(byPlayer ? P.playerPaySummary : P.paySummary)(paidCount, confirmed.length, formatEuro(paidCount * tr.entryFeeCents!), formatEuro(confirmed.length * tr.entryFeeCents!))}
        </p>
      )}
      {teams.length === 0 ? (
        <p className="text-sm text-zinc-600">{byPlayer ? P.playerNone : P.none}</p>
      ) : (
        <table className="w-full border-collapse text-sm [&_td]:border-b [&_td]:border-zinc-300 [&_td]:px-1.5 [&_td]:py-1.5 [&_td]:align-top [&_th]:border-b-2 [&_th]:border-zinc-900 [&_th]:px-1.5 [&_th]:py-1 [&_th]:text-left">
          <thead>
            <tr>
              <th className="w-8">{P.nr}</th>
              <th>{byPlayer ? P.player : P.team}</th>
              {byPlayer && <th>{P.team}</th>}
              {contact && <th>{byPlayer ? P.email : P.contact}</th>}
              {showStatus && <th>{P.status}</th>}
              {fields.length > 0 && <th>{P.extra}</th>}
              {payment && <th className="whitespace-nowrap">{P.paid}</th>}
              {checkin && <th className="w-16 text-center">{P.checkin}</th>}
            </tr>
          </thead>
          <tbody>
            {teams.map((tm, i) => {
              const extra = (tm.extraFields ?? {}) as Record<string, string | boolean>;
              return (
                <tr key={tm.id} className="break-inside-avoid">
                  <td className="tabular-nums">{i + 1}</td>
                  <td className="font-medium">{tm.name}</td>
                  {tm.teamName && <td className="whitespace-nowrap">{tm.teamName}</td>}
                  {contact && (
                    <td>
                      {tm.contactName}
                      {tm.contactEmail && <div className="text-xs text-zinc-600">{tm.contactEmail}</div>}
                    </td>
                  )}
                  {showStatus && <td className="whitespace-nowrap">{t.teams.status[tm.status]}</td>}
                  {fields.length > 0 && (
                    <td className="text-xs">
                      {fields
                        .filter((f) => extra[f.id] !== undefined && extra[f.id] !== "")
                        .map((f) => `${plainLabel(f.label)}: ${formatExtraValue(extra[f.id])}`)
                        .join(" · ")}
                    </td>
                  )}
                  {payment && (
                    <td className="whitespace-nowrap">
                      {tm.paidAt ? (
                        <span>✓ {P.paidOn(formatDate(tm.paidAt))}</span>
                      ) : (
                        <span className="text-zinc-600">
                          {box} {P.open}
                        </span>
                      )}
                    </td>
                  )}
                  {checkin && <td className="text-center">{box}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {contact && <p className="mt-4 text-xs text-zinc-500">{P.internal}</p>}
    </PrintShell>
  );
}
