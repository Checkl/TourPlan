"use client";

import { Card, cx } from "@/components/ui";
import { TeamPicker, useMyTeam } from "@/components/public/MyTeam";
import { LiveBadge, useLiveMatch } from "@/components/public/Live";
import { LiveScore } from "@/components/public/MatchLine";
import type { PublicBracket, PublicMatch } from "@/lib/public";
import { t } from "@/i18n/de";

export function BracketView({ slug, brackets, teams }: { slug: string; brackets: PublicBracket[]; teams: { id: string; name: string }[] }) {
  const [me, setMe] = useMyTeam(slug, teams);
  return (
    <div className="flex flex-col gap-8">
      <TeamPicker value={me} onChange={setMe} teams={teams} />
      <BracketBoard brackets={brackets} me={me} />
    </div>
  );
}

/** Alle K.-o.-Bäume nebeneinander je Runde */
export function BracketBoard({ brackets, me }: { brackets: PublicBracket[]; me: string | null }) {
  return (
    <div className="flex flex-col gap-8">
      {brackets.map((b) => (
        <section key={b.id} className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{b.name}</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {b.rounds.map((r) => (
              <div key={r.round} className="flex w-64 shrink-0 flex-col justify-around gap-3">
                {b.knockout && b.rounds.length > 1 && <h3 className="text-xs font-semibold text-zinc-500 uppercase">{t.phases.round(r.round)}</h3>}
                {r.matches.map((m) => (
                  <BracketCard key={m.id} m={m} me={me} />
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function BracketCard({ m, me }: { m: PublicMatch; me: string | null }) {
  const live = useLiveMatch(m);
  const row = (name: string, id: string | null, won: boolean, score: number | undefined) => (
    <div className={cx("flex items-center justify-between gap-2 px-2 py-1", id && id === me && "bg-brand-100 dark:bg-brand-950", !id && "text-zinc-500")}>
      <span className={cx("truncate", won && "font-semibold")}>{name}</span>
      {m.score && <span className={cx("font-display tabular-nums", won && "font-semibold")}>{score}</span>}
    </div>
  );
  return (
    <Card className="overflow-hidden p-0 text-sm">
      <div className="border-b border-zinc-100 px-2 py-1 text-xs text-zinc-500 dark:border-zinc-800">
        {[m.title, m.time, m.court].filter(Boolean).join(" · ")}
        {live.status === "LIVE" && <LiveBadge className="ml-2" />}
      </div>
      {row(m.a, m.teamA, m.winner === "A", m.score?.[0])}
      {row(m.b, m.teamB, m.winner === "B", m.score?.[1])}
      {live.status === "LIVE" && live.sets.length > 0 && (
        <div className="border-t border-zinc-100 px-2 py-1 text-right dark:border-zinc-800">
          <LiveScore sets={live.sets} className="text-xs" />
        </div>
      )}
      {m.setDetail && (
        <div className="border-t border-zinc-100 px-2 py-1 text-right font-display tabular-nums text-xs text-zinc-500 dark:border-zinc-800">{m.setDetail}</div>
      )}
    </Card>
  );
}
