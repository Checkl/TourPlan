"use client";

import { cx } from "@/components/ui";
import { LiveBadge, useLiveMatch } from "@/components/public/Live";
import { liveSummary } from "@/lib/domain/results/live";
import type { PublicMatch } from "@/lib/public";
import { t } from "@/i18n/de";

const P = t.publicPage;

/** Ein Spiel mit Teams, Ergebnis und Schiri; das eigene Team wird hervorgehoben */
export function MatchLine({
  m,
  me,
  showTime = true,
  showCourt = true,
  markRow = true,
  className,
}: {
  m: PublicMatch;
  me: string | null;
  showTime?: boolean;
  showCourt?: boolean;
  markRow?: boolean;
  className?: string;
}) {
  const live = useLiveMatch(m);
  const mine = me !== null && (m.teamA === me || m.teamB === me);
  const refs = me !== null && m.refereeId === me;
  const side = (name: string, id: string | null, won: boolean) => (
    <span className={cx(won && "font-semibold", id && id === me && "rounded bg-brand-100 px-1 dark:bg-brand-950")}>{name}</span>
  );
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2", markRow && (mine || refs) && "-mx-2 rounded-md bg-brand-50 px-2 dark:bg-brand-950/40", className)}>
      <div className="min-w-0">
        <div className="text-xs text-zinc-500">
          {[showTime ? m.time : null, showCourt ? m.court : null, m.title].filter(Boolean).join(" · ")}
          {refs && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-900 dark:bg-amber-900 dark:text-amber-100">{P.refDuty}</span>}
        </div>
        <div className={cx(!m.teamsKnown && "text-zinc-500")}>
          {side(m.a, m.teamA, m.winner === "A")} <span className="text-zinc-400">{t.schedule.vs}</span> {side(m.b, m.teamB, m.winner === "B")}
        </div>
        {m.referee && <div className="text-xs text-zinc-500">{t.results.referee(m.referee)}</div>}
      </div>
      {live.status === "LIVE" ? (
        <span className="flex items-center gap-2 whitespace-nowrap">
          <LiveBadge />
          {live.sets.length > 0 && <LiveScore sets={live.sets} />}
        </span>
      ) : (
        m.result && <span className="font-display tabular-nums text-sm font-semibold whitespace-nowrap">{m.result}</span>
      )}
    </div>
  );
}

/** Live-Stand kompakt: gewonnene Sätze und laufender Satz */
export function LiveScore({ sets, className }: { sets: { a: number; b: number }[]; className?: string }) {
  const { wonA, wonB, current } = liveSummary(sets);
  return (
    <span className={cx("font-display tabular-nums text-sm font-semibold tabular-nums", className)}>
      {sets.length > 1 && `${wonA}:${wonB} · `}
      {current.a}:{current.b}
    </span>
  );
}
