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
    <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-zinc-200 [scrollbar-width:none] dark:border-zinc-800">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={cx(
            "-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap",
            path === l.href
              ? "border-brand-500 font-medium text-brand-700 dark:text-brand-400"
              : "border-transparent text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100",
          )}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
