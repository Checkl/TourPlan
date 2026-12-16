import Link from "next/link";
import { getPublicTournament } from "@/lib/public";
import { freeSlots } from "@/lib/domain/registration";
import { formatDateTime } from "@/lib/format";
import { Alert, Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { RegisterForm } from "./RegisterForm";

const p = t.publicPage;

export default async function RegisterPage({ params }: PageProps<"/t/[slug]/anmelden">) {
  const { slug } = await params;
  const { tournament: tr, fields, state, occupied } = await getPublicTournament(slug);
  const canRegister = state === "OPEN" || state === "WAITLIST_ONLY";
  const waitlistOnly = state === "WAITLIST_ONLY";

  const meta = [t.tournament.discipline[tr.discipline], tr.startsAt ? formatDateTime(tr.startsAt) : null, tr.location].filter(Boolean);
  const facts = [
    state === "OPEN" && tr.maxTeams !== null ? p.freeSlots(freeSlots(tr.maxTeams, occupied)) : null,
    canRegister && tr.registrationClosesAt ? p.closesAt(formatDateTime(tr.registrationClosesAt)) : null,
  ].filter(Boolean);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href={`/t/${tr.slug}`} className="text-sm text-zinc-500 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100">
        ← {p.backToTournament}
      </Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">{p.registerTitle(tr.name)}</h1>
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

      {waitlistOnly && (
        <div className="mt-6">
          <Alert kind="warning">
            <p className="font-semibold">{p.waitlistTitle}</p>
            <p className="mt-1">{p.waitlistBody}</p>
          </Alert>
        </div>
      )}

      <Card className="mt-6">
        {canRegister ? (
          <RegisterForm slug={tr.slug} fields={fields} waitlistOnly={waitlistOnly} notes={tr.registrationNotes} />
        ) : (
          <Alert kind="info">
            {state === "NOT_YET_OPEN" ? p.state.NOT_YET_OPEN(formatDateTime(tr.registrationOpensAt)) : p.state[state]}
          </Alert>
        )}
      </Card>
    </main>
  );
}
