import { requireTournamentAccess } from "@/lib/auth/access";
import { Alert, Card, buttonClass } from "@/components/ui";
import { CSV_FILES } from "@/lib/export";
import { db } from "@/lib/db";
import { t } from "@/i18n/de";

const X = t.export;

export default async function ExportPage({ params }: PageProps<"/dashboard/t/[id]/export">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const { registrationMode } = await db.tournament.findUniqueOrThrow({ where: { id }, select: { registrationMode: true } });
  const files = CSV_FILES.filter((f) => f !== "spieler" || registrationMode === "PLAYERS");
  const base = `/dashboard/t/${id}/export`;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-zinc-600 dark:text-zinc-400">{X.intro}</p>

      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">{X.csvTitle}</h2>
          <p className="mt-1 text-sm text-zinc-500">{X.csvHint}</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {files.map((f) => (
            <li key={f} className="flex flex-col gap-3 rounded-2xl bg-zinc-100 p-4 dark:bg-zinc-800">
              <div className="flex-1">
                <p className="font-semibold">{X.files[f].label}</p>
                <p className="text-sm text-zinc-500">{X.files[f].hint}</p>
              </div>
              <a href={`${base}/${f}.csv`} download className={buttonClass("secondary", "w-full")}>
                {X.download}
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">{X.jsonTitle}</h2>
          <p className="mt-1 text-sm text-zinc-500">{X.jsonHint}</p>
        </div>
        <p className="text-sm text-zinc-500">{X.importHint}</p>
        <a href={`${base}/sicherung.json`} download className={buttonClass("primary", "w-full sm:w-fit")}>
          {X.download}
        </a>
      </Card>

      <Alert kind="info">{X.privacy}</Alert>
    </div>
  );
}
