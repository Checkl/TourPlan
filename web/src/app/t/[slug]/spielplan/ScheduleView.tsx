"use client";

import { Card } from "@/components/ui";
import { MatchLine } from "@/components/public/MatchLine";
import { TeamPicker, useMyTeam } from "@/components/public/MyTeam";
import type { PublicMatch } from "@/lib/public";
import { t } from "@/i18n/de";

const P = t.publicPage;

export type DayView = { day: string; label: string; slots: { time: string; matches: PublicMatch[] }[] };

export function ScheduleView({ slug, days, teams, showDays }: { slug: string; days: DayView[]; teams: { id: string; name: string }[]; showDays: boolean }) {
  const [me, setMe] = useMyTeam(slug, teams);
  const all = days.flatMap((d) => d.slots.flatMap((s) => s.matches));
  const mine = me ? all.filter((m) => m.teamA === me || m.teamB === me || m.refereeId === me) : [];

  return (
    <div className="flex flex-col gap-6">
      <TeamPicker value={me} onChange={setMe} teams={teams} />

      {me && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{P.myMatches}</h2>
          <Card className="divide-y divide-zinc-100 py-1 dark:divide-zinc-800">
            {mine.length === 0 ? (
              <p className="py-2 text-sm text-zinc-500">{P.noMyMatches}</p>
            ) : (
              mine.map((m) => <MatchLine key={m.id} m={m} me={me} markRow={false} />)
            )}
          </Card>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">{P.allMatches}</h2>
        {all.length === 0 && <p className="text-sm text-zinc-500">{P.noMatches}</p>}
        {days.map((d) => (
          <div key={d.day} className="flex flex-col gap-3">
            {showDays && <h3 className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">{d.label}</h3>}
            {d.slots.map((s) => (
              <Card key={s.time} className="flex gap-4 py-2">
                <div className="w-12 shrink-0 pt-2 font-mono text-sm font-semibold">{s.time}</div>
                <div className="min-w-0 flex-1 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {s.matches.map((m) => (
                    <MatchLine key={m.id} m={m} me={me} showTime={false} />
                  ))}
                </div>
              </Card>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
