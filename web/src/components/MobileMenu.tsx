"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { t } from "@/i18n/de";

/** Aufklappmenü für schmale Bildschirme; schließt sich beim Seitenwechsel (neuer key) */
export function MobileMenu({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <details key={pathname} className="relative md:hidden">
      <summary
        aria-label={t.nav.menu}
        title={t.nav.menu}
        className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-zinc-300 dark:border-zinc-700 [&::-webkit-details-marker]:hidden"
      >
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </summary>
      <div className="absolute top-full right-0 z-50 mt-2 flex w-64 flex-col gap-1 rounded-2xl border-2 border-ink bg-paper p-3 text-base shadow-[4px_4px_0_var(--color-ink)] dark:border-zinc-700 dark:bg-zinc-900 dark:shadow-[4px_4px_0_#000]">
        {children}
      </div>
    </details>
  );
}
