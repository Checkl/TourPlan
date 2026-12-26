"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { cx } from "@/components/ui";
import { t } from "@/i18n/de";

const T = t.tournament.tabs;
const G = t.tournament.tabGroups;

// Reiter des Turnier-Dashboards: auf großen Bildschirmen als Seitenleiste mit Gruppen,
// auf kleinen als waagerecht scrollbare Leiste
// slug: Links zu den öffentlichen Ansichten (öffnen in neuem Tab)
export function TournamentNav({ players = false, slug, bracket = false }: { players?: boolean; slug?: string; bracket?: boolean }) {
  const pathname = usePathname();
  const { id } = useParams<{ id: string }>();
  const base = `/dashboard/t/${id}`;
  const groups: { label: string; tabs: { href: string; label: string; external?: boolean }[] }[] = [
    {
      label: G.prepare,
      tabs: [
        { href: base, label: T.overview },
        { href: `${base}/settings`, label: T.settings },
        { href: `${base}/registration`, label: T.registration },
        ...(players ? [{ href: `${base}/players`, label: T.players }] : []),
        { href: `${base}/teams`, label: T.teams },
        { href: `${base}/phases`, label: T.phases },
        { href: `${base}/schedule`, label: T.schedule },
      ],
    },
    {
      label: G.play,
      tabs: [
        { href: `${base}/results`, label: T.results },
        { href: `${base}/standings`, label: T.standings },
        { href: `${base}/final`, label: T.final },
      ],
    },
    {
      label: G.share,
      tabs: [
        { href: `${base}/messages`, label: T.messages },
        { href: `${base}/print`, label: T.print },
        { href: `${base}/export`, label: T.export },
        ...(slug ? [{ href: `/t/${slug}/beamer`, label: T.beamer, external: true }] : []),
        ...(slug && bracket ? [{ href: `/t/${slug}/turnierbaum`, label: T.bracket, external: true }] : []),
      ],
    },
  ];
  const navRef = useRef<HTMLElement>(null);
  // Auf dem Handy (waagerechte Leiste) den aktiven Reiter sichtbar machen
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !el || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2, behavior: "smooth" });
  }, [pathname]);
  const isActive = (href: string) => (href === base ? pathname === base : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <nav
      ref={navRef}
      aria-label={t.nav.menu}
      className="relative mb-6 flex gap-1 overflow-x-auto [scrollbar-width:none] lg:sticky lg:top-6 lg:mb-0 lg:flex-col lg:gap-5 lg:overflow-visible"
    >
      {groups.map((g) => (
        <div key={g.label} className="flex gap-1 lg:flex-col lg:gap-0.5">
          <span className="hidden px-3 pb-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase lg:block">{g.label}</span>
          {g.tabs.map((tab) => {
            const active = isActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                target={tab.external ? "_blank" : undefined}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors lg:rounded-xl lg:px-3",
                  active
                    ? "bg-ink text-zinc-50 dark:bg-zinc-100 dark:text-ink"
                    : "text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800",
                )}
              >
                {tab.label}
                {tab.external && " ↗"}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
