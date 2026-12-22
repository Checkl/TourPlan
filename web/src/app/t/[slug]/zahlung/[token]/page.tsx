import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Alert, Card, buttonClass } from "@/components/ui";
import { ContactNote } from "@/components/public/ContactNote";
import { t } from "@/i18n/de";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { formatEuro, onlineActive } from "@/lib/payment";
import { availableProviders } from "@/lib/payments/providers";
import { canPay } from "@/lib/payments/service";
import { getPublicHeader } from "@/lib/public";
import { PayForm } from "./PayForm";

const O = t.onlinePayment;

// Jeder Aufruf braucht den aktuellen Stand – keine Prüfung auf sofortige Navigation
export const instant = false;

// Der Link enthält ein Geheimnis: nicht indexieren und nicht als Referrer weitergeben
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function PaymentPage({ params, searchParams }: PageProps<"/t/[slug]/zahlung/[token]">) {
  await connection();
  const { slug, token } = await params;
  const returned = (await searchParams).zurueck === "1";
  const header = await getPublicHeader(slug);
  const team = await db.team.findFirst({
    where: { payToken: token, tournamentId: header.id },
    select: {
      name: true,
      status: true,
      paidAt: true,
      reservedUntil: true,
      tournament: { select: { entryFeeCents: true, paymentMode: true, paymentNote: true, organizerEmail: true } },
      payments: { where: { status: "OPEN" }, select: { id: true } },
    },
  });
  const tr = team?.tournament;
  const providers = availableProviders();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
      <Link href={`/t/${slug}`} className="text-sm text-zinc-500 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100">
        ← {t.publicPage.backToTournament}
      </Link>
      <h1 className="mt-3 mb-6 text-4xl font-extrabold text-balance">{O.title}</h1>
      <Card className="flex flex-col gap-4">
        {!team || !tr ? (
          <>
            <Alert kind="warning">{O.gone}</Alert>
            <Link href={`/t/${slug}/anmelden`} className={buttonClass("primary", "w-fit")}>
              {O.registerAgain}
            </Link>
          </>
        ) : team.paidAt ? (
          team.status === "WAITLIST" ? (
            <Alert kind="warning">{O.paidWaitlist(team.name)}</Alert>
          ) : (
            <Alert kind="success">{O.paid(team.name)}</Alert>
          )
        ) : !canPay(team) ? (
          <>
            <Alert kind="warning">{O.expired(team.name)}</Alert>
            {/* Zahlung kurz vor Ablauf: Stand trotzdem noch abfragen */}
            {team.payments.length > 0 && <PayForm token={token} providers={[]} hasOpen returned={returned} />}
          </>
        ) : !onlineActive(tr) || providers.length === 0 ? (
          <Alert>{O.errors.unavailable}</Alert>
        ) : (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-zinc-500">{O.tournament}</dt>
              <dd className="font-medium">{header.name}</dd>
              <dt className="text-zinc-500">{O.team}</dt>
              <dd className="font-medium">{team.name}</dd>
              <dt className="text-zinc-500">{O.amount}</dt>
              <dd className="text-xl font-extrabold">{formatEuro(tr.entryFeeCents)}</dd>
            </dl>
            {team.reservedUntil && <Alert kind="info">{O.reserved(formatDateTime(team.reservedUntil))}</Alert>}
            {tr.paymentNote && <p className="text-sm whitespace-pre-line text-zinc-600 dark:text-zinc-400">{tr.paymentNote}</p>}
            <PayForm token={token} providers={providers} hasOpen={team.payments.length > 0} returned={returned} />
          </>
        )}
      </Card>
      <ContactNote email={tr?.organizerEmail ?? null} className="mt-6" />
    </main>
  );
}
