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
    { href: `${base}/messages`, label: t.tournament.tabs.messages },
    { href: `${base}/print`, label: t.tournament.tabs.print },
    { href: `${base}/export`, label: t.tournament.tabs.export },
  ];
  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cx(
              "rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
              active ? "bg-ink text-zinc-50 dark:bg-zinc-100 dark:text-ink" : "text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
