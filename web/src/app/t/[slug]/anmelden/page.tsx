import Link from "next/link";
import { getPublicTournament } from "@/lib/public";
import { formatDateTime } from "@/lib/format";
import { Alert, Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { RegisterForm } from "./RegisterForm";

const p = t.publicPage;

export default async function RegisterPage({
  params,
}: PageProps<"/t/[slug]/anmelden">) {
  const { slug } = await params;
  const { tournament: tr, fields, state } = await getPublicTournament(slug);
  const canRegister = state === "OPEN" || state === "WAITLIST_ONLY";

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold tracking-tight">
        {p.registerTitle(tr.name)}
      </h1>
      {tr.registrationClosesAt && canRegister && (
        <p className="mb-4 text-sm text-zinc-500">
          {p.closesAt(formatDateTime(tr.registrationClosesAt))}
        </p>
      )}
      <Card className="mt-4">
        {canRegister ? (
          <RegisterForm
            slug={tr.slug}
            fields={fields}
            waitlistOnly={state === "WAITLIST_ONLY"}
          />
        ) : (
          <div className="flex flex-col gap-4">
            <Alert kind="info">
              {state === "NOT_YET_OPEN"
                ? p.state.NOT_YET_OPEN(formatDateTime(tr.registrationOpensAt))
                : p.state[state]}
            </Alert>
            <Link
              href={`/t/${tr.slug}`}
              className="text-sm text-brand-700 hover:underline dark:text-brand-400"
            >
              {p.backToTournament}
            </Link>
          </div>
        )}
      </Card>
    </main>
  );
}
