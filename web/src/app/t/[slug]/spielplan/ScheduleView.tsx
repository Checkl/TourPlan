"use client";

import { Card, cx } from "@/components/ui";
import { MatchLine } from "@/components/public/MatchLine";
import { TeamPicker, useMyTeam } from "@/components/public/MyTeam";
import type { PublicMatch } from "@/lib/public";
import { t } from "@/i18n/de";

const P = t.publicPage;

export type DayView = { day: string; label: string; slots: { time: string; matches: PublicMatch[] }[] };
export type CourtColumn = { id: string | null; name: string };

export function ScheduleView({
  slug,
  days,
  teams,
  courts,
  showDays,
}: {
  slug: string;
  days: DayView[];
  teams: { id: string; name: string }[];
  courts: CourtColumn[];
  showDays: boolean;
}) {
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
            <SlotGrid slots={d.slots} courts={courts} me={me} />
          </div>
        ))}
      </section>
    </div>
  );
}

/** Ein Zeitfenster pro Zeile, die gleichzeitig laufenden Spiele nebeneinander (eine Spalte pro Feld) */
function SlotGrid({ slots, courts, me }: { slots: DayView["slots"]; courts: CourtColumn[]; me: string | null }) {
  const cols = { "--cols": courts.length } as React.CSSProperties;
  const grid = "grid gap-x-4 sm:grid-cols-[3.5rem_repeat(var(--cols),minmax(0,1fr))]";
  return (
    <Card className="p-0">
      <div className={cx(grid, "hidden border-b border-zinc-200 px-4 py-2 text-xs font-semibold text-zinc-500 sm:grid dark:border-zinc-800")} style={cols}>
        <div>{P.time}</div>
        {courts.map((c) => (
          <div key={c.id ?? "-"} className="truncate">
            {c.name}
          </div>
        ))}
      </div>
      <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {slots.map((s) => (
          <div key={s.time} className={cx(grid, "items-start px-4 py-1")} style={cols}>
            <div className="pt-2 font-display tabular-nums text-sm font-semibold">{s.time}</div>
            {courts.map((c) => {
              const m = s.matches.find((x) => x.courtId === c.id);
              if (!m) {
                return (
                  <div key={c.id ?? "-"} className="hidden py-2 text-zinc-300 sm:block dark:text-zinc-700">
                    –
                  </div>
                );
              }
              return (
                <div key={c.id ?? "-"} className="min-w-0">
                  <div className="pt-2 text-xs font-medium text-zinc-500 sm:hidden">{c.name}</div>
                  <MatchLine m={m} me={me} showTime={false} showCourt={false} className="sm:pt-2" />
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Card>
  );
}
