"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";
import { t } from "@/i18n/de";

const T = t.admin.tabs;

const TABS = [
  { href: "/admin", label: T.accounts },
  { href: "/admin/anmeldung", label: T.registration },
  { href: "/admin/mailversand", label: T.mail },
];

/** Reiter der Verwaltung */
export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label={t.admin.title} className="mb-6 flex flex-wrap gap-1">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={path === tab.href ? "page" : undefined}
          className={cx(
            "rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
            path === tab.href ? "bg-ink text-zinc-50 dark:bg-zinc-100 dark:text-ink" : "text-zinc-700 hover:bg-zinc-200/70 dark:text-zinc-300 dark:hover:bg-zinc-800",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
