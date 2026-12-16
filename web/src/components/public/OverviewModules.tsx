"use client";

import Link from "next/link";
import { Card, Select, cx } from "@/components/ui";
import { LiveBadge, useLiveResolver } from "@/components/public/Live";
import { LiveScore } from "@/components/public/MatchLine";
import { useMyTeam } from "@/components/public/MyTeam";
import type { PublicMatch } from "@/lib/public";
import type { FinalView, StageTablesView, TableView } from "@/lib/results";
import { t } from "@/i18n/de";

const P = t.publicPage;
const O = P.overview;

type Status = "SCHEDULED" | "LIVE" | "FINISHED";
type Resolved = { m: PublicMatch; status: Status; sets: { a: number; b: number }[] };

/** Reihenfolge im Zeitplan (Tag, Uhrzeit, Spielnummer) */
const order = (m: PublicMatch) => `${m.day ?? ""} ${m.time ?? ""} ${String(m.number ?? 0).padStart(4, "0")}`;

/**
 * Module der öffentlichen Übersicht, sobald der Spielplan veröffentlicht ist:
 * Felder (live/als Nächstes), Fortschritt, eigenes Team, letzte Ergebnisse, Tabellenspitze bzw. Siegerpodest.
 */
export function OverviewModules({
  slug,
  matches,
  courts,
  teams,
  tables,
  final,
}: {
  slug: string;
  matches: PublicMatch[];
  courts: { id: string; name: string }[];
  teams: { id: string; name: string }[];
  tables: StageTablesView[];
  final: Pick<FinalView, "rows" | "complete">;
}) {
  const resolve = useLiveResolver();
  const all: Resolved[] = [...matches].sort((a, b) => order(a).localeCompare(order(b))).map((m) => ({ m, ...resolve(m) }));
  const open = all.some((r) => r.status !== "FINISHED");
  const podium = final.complete && final.rows.some((r) => r.place === 1 && r.teamId);
  const onCourts = courtView(all, courts);
  const shown = new Set(onCourts.flatMap((c) => [c.main?.m.id, c.then?.m.id]));

  return (
    <div className="flex flex-col gap-8">
      {open && <Courts all={all} courts={onCourts} />}
      {/* nach dem Turnier steht das Podest ganz oben */}
      {podium && !open && <Podium rows={final.rows} slug={slug} />}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6">
          <Progress all={all} teams={teams.length} courts={courts.length} />
          {open && <MyNext slug={slug} all={all} teams={teams} />}
        </div>
        <Recent all={all} skip={shown} slug={slug} className="lg:col-span-2" />
      </div>

      {podium ? open && <Podium rows={final.rows} slug={slug} /> : <Leaders tables={tables} slug={slug} />}
    </div>
  );
}

function SectionTitle({ title, href }: { title: string; href?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {href && (
        <Link href={href} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400">
          {O.all} →
        </Link>
      )}
    </div>
  );
}

// ---------- Felder ----------

type CourtView = { id: string; name: string; main: Resolved | null; then: Resolved | null };

/** je Feld: laufendes (sonst nächstes) Spiel und das danach */
function courtView(all: Resolved[], courts: { id: string; name: string }[]): CourtView[] {
  return courts.map((c) => {
    const own = all.filter((r) => r.m.courtId === c.id);
    const live = own.find((r) => r.status === "LIVE");
    const waiting = own.filter((r) => r.status === "SCHEDULED");
    return { ...c, main: live ?? waiting[0] ?? null, then: (live ? waiting[0] : waiting[1]) ?? null };
  });
}

function Courts({ all, courts }: { all: Resolved[]; courts: CourtView[] }) {
  // ohne Felder: die nächsten offenen Spiele als Karten
  if (courts.length === 0) {
    const next = all.filter((r) => r.status !== "FINISHED").slice(0, 4);
    return (
      <section>
        <SectionTitle title={O.upNext} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {next.map((r) => (
            <CourtCard key={r.m.id} name={r.m.time ?? ""} main={r} then={null} />
          ))}
        </div>
      </section>
    );
  }
  return (
    <section>
      <SectionTitle title={O.courts} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {courts.map((c) => (
          <CourtCard key={c.id} name={c.name} main={c.main} then={c.then} />
        ))}
      </div>
    </section>
  );
}

function CourtCard({ name, main, then }: { name: string; main: Resolved | null; then: Resolved | null | undefined }) {
  const live = main?.status === "LIVE";
  return (
    <div
      className={cx(
        "flex flex-col gap-3 rounded-3xl border-2 bg-paper p-5 dark:bg-zinc-900",
        live ? "border-ink shadow-[4px_4px_0_var(--color-ink)] dark:border-zinc-100 dark:shadow-[4px_4px_0_var(--color-zinc-100)]" : "border-transparent",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-lg font-extrabold">{name}</span>
        {live ? <LiveBadge /> : main && <span className="text-xs font-semibold text-zinc-500">{O.upNext}</span>}
      </div>
      {main ? (
        <>
          <div className="text-xs text-zinc-500">{[main.m.time, main.m.title].filter(Boolean).join(" · ")}</div>
          <div className="flex items-center justify-between gap-3">
            <div className={cx("min-w-0 text-base leading-snug font-semibold", !main.m.teamsKnown && "text-zinc-500")}>
              <div className="truncate">{main.m.a}</div>
              <div className="truncate">{main.m.b}</div>
            </div>
            {live && main.sets.length > 0 && <LiveScore sets={main.sets} className="text-2xl" />}
          </div>
          {main.m.referee && <div className="text-xs text-zinc-500">{t.results.referee(main.m.referee)}</div>}
        </>
      ) : (
        <p className="text-sm text-zinc-500">{O.courtFree}</p>
      )}
      {then && (
        <div className="mt-auto border-t border-zinc-200 pt-2 text-xs text-zinc-500 dark:border-zinc-800">
          {t.live.then}: {then.m.time} · {then.m.a} {t.schedule.vs} {then.m.b}
        </div>
      )}
    </div>
  );
}

// ---------- Fortschritt ----------

function Progress({ all, teams, courts }: { all: Resolved[]; teams: number; courts: number }) {
  const done = all.filter((r) => r.status === "FINISHED").length;
  const live = all.filter((r) => r.status === "LIVE").length;
  const pct = all.length ? Math.round((done / all.length) * 100) : 0;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{O.progress}</h2>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display text-4xl font-extrabold tabular-nums">{pct} %</span>
          <span className="text-right text-sm text-zinc-500">{O.played(done, all.length)}</span>
        </div>
        <div
          className="mt-2 h-3 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <Stat value={teams} label={O.teams} />
        <Stat value={courts} label={O.courtsCount} />
        <Stat value={live} label={O.liveNow} highlight={live > 0} />
      </dl>
    </Card>
  );
}

function Stat({ value, label, highlight }: { value: number; label: string; highlight?: boolean }) {
  return (
    <div className={cx("rounded-2xl px-2 py-3", highlight ? "bg-sun text-ink" : "bg-zinc-100 dark:bg-zinc-800")}>
      <dd className="font-display text-2xl font-extrabold tabular-nums">{value}</dd>
      <dt className={cx("text-xs", highlight ? "text-ink" : "text-zinc-500")}>{label}</dt>
    </div>
  );
}

// ---------- Eigenes Team ----------

function MyNext({ slug, all, teams }: { slug: string; all: Resolved[]; teams: { id: string; name: string }[] }) {
  const [me, setMe] = useMyTeam(slug, teams);
  const next = me ? all.find((r) => r.status !== "FINISHED" && (r.m.teamA === me || r.m.teamB === me || r.m.refereeId === me)) : undefined;
  const refs = next && next.m.refereeId === me && next.m.teamA !== me && next.m.teamB !== me;
  const opponent = next && !refs ? (next.m.teamA === me ? next.m.b : next.m.a) : null;

  return (
    <Card className="flex flex-col gap-3 border-2 border-brand-500 bg-brand-50 dark:border-brand-700 dark:bg-brand-950/40">
      <h2 className="text-xl font-semibold">{O.myNext}</h2>
      <Select aria-label={P.myTeam} value={me ?? ""} onChange={(e) => setMe(e.target.value || null)}>
        <option value="">{P.noTeam}</option>
        {teams.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </Select>
      {!me ? (
        <p className="text-sm text-zinc-500">{O.myNextHint}</p>
      ) : !next ? (
        <p className="text-sm text-zinc-500">{O.myNone}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="font-display text-3xl font-extrabold tabular-nums">{next.m.time ?? "–"}</span>
            {next.status === "LIVE" && <LiveBadge />}
          </div>
          <div className="text-sm text-zinc-600 dark:text-zinc-400">{[next.m.court, next.m.title].filter(Boolean).join(" · ")}</div>
          {refs ? (
            <p className="mt-1 font-semibold">
              <span className="mr-2 rounded-full bg-sun px-2 py-0.5 text-xs font-bold text-ink">{O.myRef}</span>
              {next.m.a} {t.schedule.vs} {next.m.b}
            </p>
          ) : (
            <p className="mt-1 font-semibold">{O.against(opponent ?? "")}</p>
          )}
        </div>
      )}
    </Card>
  );
}

// ---------- Letzte Ergebnisse ----------

function Recent({ all, skip, slug, className }: { all: Resolved[]; skip: Set<string | undefined>; slug: string; className?: string }) {
  const done = all.filter((r) => r.status === "FINISHED" && r.m.result).reverse().slice(0, 6);
  // vor dem ersten Ergebnis: stattdessen die kommenden Spiele
  const upcoming = done.length === 0;
  const list = upcoming ? all.filter((r) => r.status === "SCHEDULED" && !skip.has(r.m.id)).slice(0, 6) : done;
  return (
    <section className={className}>
      <SectionTitle title={upcoming ? O.upNext : O.recent} href={`/t/${slug}/spielplan`} />
      <Card className="divide-y divide-zinc-100 py-2 dark:divide-zinc-800">
        {list.length === 0 ? (
          <p className="py-2 text-sm text-zinc-500">{O.noRecent}</p>
        ) : (
          list.map(({ m }) => (
            <div key={m.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <div className="text-xs text-zinc-500">{[m.time, m.court, m.title].filter(Boolean).join(" · ")}</div>
                <div className={cx("truncate", !m.teamsKnown && "text-zinc-500")}>
                  <span className={cx(m.winner === "A" && "font-bold")}>{m.a}</span> <span className="text-zinc-400">{t.schedule.vs}</span>{" "}
                  <span className={cx(m.winner === "B" && "font-bold")}>{m.b}</span>
                </div>
              </div>
              {upcoming ? (
                <span className="shrink-0 font-display text-xl font-extrabold tabular-nums">{m.time}</span>
              ) : (
                <div className="shrink-0 text-right">
                  <div className="font-display text-xl font-extrabold tabular-nums">{m.score ? `${m.score[0]}:${m.score[1]}` : m.result}</div>
                  {m.setDetail && <div className="text-xs text-zinc-500 tabular-nums">{m.setDetail}</div>}
                </div>
              )}
            </div>
          ))
        )}
      </Card>
    </section>
  );
}

// ---------- Tabellenspitze / Podest ----------

function Leaders({ tables, slug }: { tables: StageTablesView[]; slug: string }) {
  // jüngste Phase, in der schon gespielt wurde (sonst die erste)
  const played = (g: TableView) => g.rows.some((r) => r.played > 0);
  const stage = [...tables].reverse().find((s) => s.groups.some(played)) ?? tables[0];
  if (!stage || stage.groups.length === 0) return null;
  return (
    <section>
      <SectionTitle title={tables.length > 1 ? `${O.leaders} · ${stage.name}` : O.leaders} href={`/t/${slug}/tabellen`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stage.groups.map((g) => (
          <Card key={g.key} className="flex flex-col gap-2">
            <h3 className="font-semibold">{g.title}</h3>
            <ol className="flex flex-col gap-1.5">
              {g.rows.slice(0, 3).map((r) => (
                <li key={r.teamId} className="flex items-center gap-3">
                  <span
                    className={cx(
                      "flex size-7 shrink-0 items-center justify-center rounded-full font-display text-sm font-extrabold text-ink",
                      r.rank === 1 ? "bg-gold" : r.rank === 2 ? "bg-silver" : r.rank === 3 ? "bg-bronze" : "bg-zinc-200",
                    )}
                  >
                    {r.rank}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="text-sm text-zinc-500 tabular-nums">{r.played > 0 ? O.points(r.points) : ""}</span>
                </li>
              ))}
            </ol>
          </Card>
        ))}
      </div>
    </section>
  );
}

function Podium({ rows, slug }: { rows: FinalView["rows"]; slug: string }) {
  const at = (place: number) => rows.filter((r) => r.place === place && r.teamId);
  // Reihenfolge auf dem Podest: 2 – 1 – 3
  const steps = [
    { place: 2, color: "bg-silver", height: "h-24 sm:h-28" },
    { place: 1, color: "bg-gold", height: "h-32 sm:h-40" },
    { place: 3, color: "bg-bronze", height: "h-16 sm:h-20" },
  ];
  return (
    <section>
      <SectionTitle title={O.podium} href={`/t/${slug}/endstand`} />
      <div className="mx-auto grid w-full max-w-4xl grid-cols-3 items-end gap-2 sm:gap-4">
        {steps.map((s) => (
          <div key={s.place} className="flex min-w-0 flex-col items-center gap-2 text-center">
            <div className="flex min-h-12 flex-col justify-end">
              {at(s.place).map((r) => (
                <span key={r.teamId} className="font-display text-sm leading-tight font-extrabold break-words sm:text-xl">
                  {r.name}
                </span>
              ))}
            </div>
            <div className={cx("flex w-full items-start justify-center rounded-t-2xl border-2 border-ink pt-2", s.color, s.height)}>
              <span className="font-display text-3xl font-extrabold text-ink sm:text-5xl">{s.place}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
