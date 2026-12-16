"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { cx } from "@/components/ui";
import { t } from "@/i18n/de";

export function TournamentNav() {
  const pathname = usePathname();
  const { id } = useParams<{ id: string }>();
  const base = `/dashboard/t/${id}`;
  const tabs = [
    { href: base, label: t.tournament.tabs.overview },
    { href: `${base}/settings`, label: t.tournament.tabs.settings },
    { href: `${base}/teams`, label: t.tournament.tabs.teams },
    { href: `${base}/registration`, label: t.tournament.tabs.registration },
    { href: `${base}/phases`, label: t.tournament.tabs.phases },
    { href: `${base}/schedule`, label: t.tournament.tabs.schedule },
    { href: `${base}/results`, label: t.tournament.tabs.results },
    { href: `${base}/standings`, label: t.tournament.tabs.standings },
    { href: `${base}/final`, label: t.tournament.tabs.final },
    { href: `${base}/print`, label: t.tournament.tabs.print },
  ];
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-zinc-200 [scrollbar-width:none] dark:border-zinc-800">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cx(
              "-mb-px border-b-2 px-4 py-2 text-sm whitespace-nowrap",
              active
                ? "border-brand-700 font-medium text-brand-800 dark:text-brand-400"
                : "border-transparent text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
