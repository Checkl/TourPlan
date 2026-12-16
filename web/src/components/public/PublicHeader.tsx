import { formatDateTime } from "@/lib/format";
import type { getPublicHeader } from "@/lib/public";
import { t } from "@/i18n/de";
import { PublicNav } from "./PublicNav";

/** Titel, Eckdaten und Reiter der öffentlichen Turnierseiten */
export function PublicHeader({ tr }: { tr: Awaited<ReturnType<typeof getPublicHeader>> }) {
  const meta = [t.tournament.discipline[tr.discipline], tr.startsAt && formatDateTime(tr.startsAt), tr.location].filter(Boolean);
  return (
    <header>
      {/* Türkise Bühne mit Sonne und Welle (Styleguide „Grafische Elemente“) */}
      <div className="relative overflow-hidden rounded-[2rem] bg-brand-500 px-6 pt-8 pb-16 text-white sm:px-10 sm:pt-10 sm:pb-20 lg:px-12 lg:pt-12 lg:pb-24">
        <svg className="absolute -top-16 -right-12 size-56 sm:-top-20 sm:-right-10 sm:size-72" viewBox="0 0 360 360" aria-hidden="true">
          <circle cx="180" cy="180" r="150" fill="var(--color-sun)" />
          <circle cx="180" cy="180" r="176" fill="none" stroke="var(--color-sun)" strokeWidth="4" strokeDasharray="2 18" strokeLinecap="round" />
        </svg>
        <svg className="absolute inset-x-0 bottom-0 h-12 w-full sm:h-16" viewBox="0 0 1200 72" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 40 C 150 10 300 70 450 40 S 750 10 900 40 S 1100 70 1200 36 V72 H0Z" className="fill-zinc-50 dark:fill-zinc-950" />
          <path d="M0 28 C 150 -2 300 58 450 28 S 750 -2 900 28 S 1100 58 1200 24" fill="none" stroke="var(--color-ink)" strokeWidth="2" opacity="0.35" />
        </svg>
        {meta.length > 0 && (
          <p className="relative inline-flex rounded-full bg-paper px-3.5 py-1.5 text-sm font-semibold text-ink">{meta.join(" · ")}</p>
        )}
        <h1 className="relative mt-4 max-w-2xl text-4xl leading-[0.95] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-7xl">{tr.name}</h1>
      </div>
      <PublicNav slug={tr.slug} published={tr.schedulePublished} hasTables={tr.hasTables} hasBracket={tr.hasBracket} />
    </header>
  );
}
