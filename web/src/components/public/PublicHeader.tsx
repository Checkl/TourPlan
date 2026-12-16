import { formatDateTime } from "@/lib/format";
import type { getPublicHeader } from "@/lib/public";
import { t } from "@/i18n/de";
import { PublicNav } from "./PublicNav";

/** Titel, Eckdaten und Reiter der öffentlichen Turnierseiten */
export function PublicHeader({ tr }: { tr: Awaited<ReturnType<typeof getPublicHeader>> }) {
  return (
    <header>
      <h1 className="text-3xl font-bold tracking-tight">{tr.name}</h1>
      <p className="mt-1 text-zinc-600 dark:text-zinc-400">
        {[t.tournament.discipline[tr.discipline], tr.startsAt && formatDateTime(tr.startsAt), tr.location].filter(Boolean).join(" · ")}
      </p>
      <PublicNav slug={tr.slug} published={tr.schedulePublished} hasTables={tr.hasTables} hasBracket={tr.hasBracket} />
    </header>
  );
}
