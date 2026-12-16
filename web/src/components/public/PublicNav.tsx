"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";
import { t } from "@/i18n/de";

const N = t.publicPage.nav;

export function PublicNav({ slug, published, hasTables, hasBracket }: { slug: string; published: boolean; hasTables: boolean; hasBracket: boolean }) {
  const path = usePathname();
  const base = `/t/${slug}`;
  const links = [
    { href: base, label: N.overview },
    ...(published
      ? [
          { href: `${base}/spielplan`, label: N.schedule },
          ...(hasTables ? [{ href: `${base}/tabellen`, label: N.standings }] : []),
          ...(hasBracket ? [{ href: `${base}/turnierbaum`, label: N.bracket }] : []),
          { href: `${base}/endstand`, label: N.final },
        ]
      : []),
  ];
  if (links.length < 2) return null;
  return (
    <nav className="mt-6 flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={cx(
            "rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
            path === l.href ? "bg-ink text-zinc-50 dark:bg-zinc-100 dark:text-ink" : "text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800",
          )}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
