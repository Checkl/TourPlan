import Link from "next/link";
import { getPublicTournament } from "@/lib/public";
import { defaultRegistrationNotes, withPaymentAccount } from "@/lib/appSettings";
import { effectiveNotes } from "@/lib/domain/registrationNotes";
import { freeSlots } from "@/lib/domain/registration";
import { formatDateTime } from "@/lib/format";
import { Alert, Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { ContactNote } from "@/components/public/ContactNote";
import { PlayerForm } from "./PlayerForm";
import { RegisterForm } from "./RegisterForm";
import { formatEuro, onlineActive, paymentActive } from "@/lib/payment";

const p = t.publicPage;

export default async function RegisterPage({ params }: PageProps<"/t/[slug]/anmelden">) {
  const { slug } = await params;
  const { tournament, fields, state, occupied } = await getPublicTournament(slug);
  const tr = await withPaymentAccount(tournament);
  const canRegister = state === "OPEN" || state === "WAITLIST_ONLY";
  const notes = effectiveNotes(tr.registrationNotesMode, await defaultRegistrationNotes(), tr.registrationNotes);
  const players = tr.registrationMode === "PLAYERS";
  const waitlistOnly = state === "WAITLIST_ONLY";

  const meta = [t.tournament.discipline[tr.discipline], tr.startsAt ? formatDateTime(tr.startsAt) : null, tr.location].filter(Boolean);
  const facts = [
    state === "OPEN" && tr.maxTeams !== null ? p.freeSlots(freeSlots(tr.maxTeams, occupied)) : null,
    canRegister && tr.registrationClosesAt ? p.closesAt(formatDateTime(tr.registrationClosesAt)) : null,
    paymentActive(tr) ? (players ? t.players.publicFee : t.payment.publicFee)(formatEuro(tr.entryFeeCents)) : null,
  ].filter(Boolean);

  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-10">
        <div className="lg:sticky lg:top-6">
          <Link href={`/t/${tr.slug}`} className="text-sm text-zinc-500 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100">
            ← {p.backToTournament}
          </Link>
          <h1 className="mt-3 text-4xl font-extrabold text-balance">{p.registerTitle(tr.name)}</h1>
          {meta.length > 0 && <p className="mt-1 text-zinc-600 dark:text-zinc-400">{meta.join(" · ")}</p>}
          {facts.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-2 text-sm">
              {facts.map((f) => (
                <span key={f} className="rounded-full bg-zinc-200/70 px-3 py-1 dark:bg-zinc-800">
                  {f}
                </span>
              ))}
            </p>
          )}

          <ContactNote email={tr.organizerEmail} className="mt-6" />

          {waitlistOnly && (
            <div className="mt-6">
              <Alert kind="warning">
                <p className="font-semibold">{p.waitlistTitle}</p>
                <p className="mt-1">{players ? t.players.form.waitlistBody : p.waitlistBody}</p>
              </Alert>
            </div>
          )}
        </div>
        <Card>
          {canRegister ? (
            players ? (
              <PlayerForm slug={tr.slug} fields={fields} waitlistOnly={waitlistOnly} notes={notes} teamSize={tr.teamSize} />
            ) : (
              <RegisterForm
                slug={tr.slug} fields={fields} waitlistOnly={waitlistOnly}
                notes={notes}
                onlineFee={onlineActive(tr) ? { amount: formatEuro(tr.entryFeeCents), now: !waitlistOnly && !tr.registrationNeedsApproval } : null}
              />
            )
          ) : (
            <Alert kind="info">
              {state === "NOT_YET_OPEN" ? p.state.NOT_YET_OPEN(formatDateTime(tr.registrationOpensAt)) : p.state[state]}
            </Alert>
          )}
        </Card>
      </div>
    </main>
  );
}
