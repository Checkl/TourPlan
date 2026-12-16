"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { FinalTable } from "@/components/FinalTable";
import { StandingsTable } from "@/components/StandingsTable";
import { LiveBadge, useLiveResolver } from "@/components/public/Live";
import { liveSummary } from "@/lib/domain/results/live";
import type { PublicBracket, PublicMatch } from "@/lib/public";
import type { FinalView, StageTablesView, TableView } from "@/lib/results";
import { t } from "@/i18n/de";
import { BracketBoard } from "../turnierbaum/BracketView";
import type { BeamerViewId } from "./views";


const L = t.live;
const N = t.publicPage.nav;
const ROTATE_MS = 20_000;

type Page = { title: string; kind: "tables"; tables: TableView[] } | { title: string; kind: "bracket"; bracket: PublicBracket } | { title: string; kind: "final" };

const useClock = () =>
  useSyncExternalStore(
    (cb) => {
      const id = window.setInterval(cb, 5_000);
      return () => window.clearInterval(id);
    },
    () => new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }),
    () => "",
  );

export function BeamerView({
  name,
  views,
  courts,
  matches,
  tables,
  brackets,
  final,
}: {
  name: string;
  views: BeamerViewId[];
  courts: { id: string; name: string }[];
  matches: PublicMatch[];
  tables: StageTablesView[];
  brackets: PublicBracket[];
  final: Pick<FinalView, "rows" | "complete">;
}) {
  const clock = useClock();

  // Seiten für den Wechselbereich: Tabellen in Vierergruppen, je K.-o.-Baum eine Seite, Endstand sobald etwas feststeht
  const pages: Page[] = [];
  if (views.includes("tabellen")) {
    for (const st of tables) {
      for (let i = 0; i < st.groups.length; i += 4) {
        pages.push({ title: tables.length > 1 ? st.name : N.standings, kind: "tables", tables: st.groups.slice(i, i + 4) });
      }
    }
  }
  if (views.includes("baum")) for (const b of brackets) pages.push({ title: b.name, kind: "bracket", bracket: b });
  if (views.includes("endstand") && final.rows.some((r) => r.teamId)) pages.push({ title: final.complete ? t.final.complete : N.final, kind: "final" });

  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (pages.length < 2) return;
    const id = window.setInterval(() => setIndex((i) => i + 1), ROTATE_MS);
    return () => window.clearInterval(id);
  }, [pages.length]);
  const page = pages.length ? pages[index % pages.length] : null;
  const showCourts = views.includes("felder");

  return (
    <div className="fixed inset-0 z-50 flex flex-col gap-[1.2vw] overflow-hidden bg-zinc-950 p-[1.5vw] text-zinc-100" style={{ fontSize: "clamp(14px, 1.15vw, 30px)" }}>
      <header className="flex items-baseline justify-between">
        <h1 className="text-[2em] font-bold tracking-tight">{name}</h1>
        <span className="font-display tabular-nums text-[2em] tabular-nums">{clock}</span>
      </header>

      {showCourts && (
        <section className={cx("flex flex-col gap-[0.6em]", !page && "flex-1")}>
          <h2 className="text-[0.9em] font-semibold tracking-wide text-zinc-400 uppercase">{L.now}</h2>
          <div className="grid gap-[1vw]" style={{ gridTemplateColumns: `repeat(${Math.min(courts.length, 4) || 1}, minmax(0, 1fr))` }}>
            {courts.map((c) => (
              <CourtCard key={c.id} name={c.name} matches={matches.filter((m) => m.courtId === c.id)} large={!page} />
            ))}
          </div>
        </section>
      )}

      {page && (
        <section className="flex min-h-0 flex-1 flex-col gap-[0.6em]">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[1.3em] font-semibold">{page.title}</h2>
            {pages.length > 1 && (
              <div className="flex gap-1.5">
                {pages.map((_, i) => (
                  <span key={i} className={cx("size-2 rounded-full", i === index % pages.length ? "bg-brand-500" : "bg-zinc-700")} />
                ))}
              </div>
            )}
          </div>
          <FitBox key={index % pages.length}>
            {page.kind === "tables" && (
              <div className="grid grid-cols-2 gap-4">
                {page.tables.map((tb) => (
                  <div key={tb.key} className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                    <h3 className="mb-1 font-semibold">{tb.title}</h3>
                    <StandingsTable table={tb} />
                  </div>
                ))}
              </div>
            )}
            {page.kind === "bracket" && <BracketBoard brackets={[{ ...page.bracket, name: "" }]} me={null} />}
            {page.kind === "final" && <FinalColumns rows={final.rows} />}
          </FitBox>
        </section>
      )}
    </div>
  );
}

function CourtCard({ name, matches, large }: { name: string; matches: PublicMatch[]; large: boolean }) {
  const resolve = useLiveResolver();
  const states = matches.map((m) => ({ m, ...resolve(m) }));
  const live = states.find((s) => s.status === "LIVE");
  const open = states.filter((s) => s.status === "SCHEDULED");
  const main = live ?? open[0];
  const then = live ? open[0] : open[1];

  return (
    <div className={cx("flex flex-col gap-[0.5em] rounded-xl border bg-zinc-900 p-[0.9em]", live ? "border-red-600" : "border-zinc-800")}>
      <div className="flex items-center justify-between">
        <span className="text-[1.1em] font-bold">{name}</span>
        {live ? <LiveBadge className="text-[0.8em]" /> : main && <span className="text-[0.85em] text-zinc-400">{L.next}</span>}
      </div>
      {main ? (
        <>
          <div className="text-[0.8em] text-zinc-400">{[main.m.time, main.m.title].filter(Boolean).join(" · ")}</div>
          <div className="flex items-center justify-between gap-3">
            <div className={cx("min-w-0 font-semibold", large ? "text-[1.6em]" : "text-[1.2em]")}>
              <div className="truncate">{main.m.a}</div>
              <div className="truncate">{main.m.b}</div>
            </div>
            {live && live.sets.length > 0 && <BigScore sets={live.sets} large={large} />}
          </div>
        </>
      ) : (
        <div className="text-zinc-500">{L.idle}</div>
      )}
      {then && (
        <div className="border-t border-zinc-800 pt-[0.4em] text-[0.8em] text-zinc-400">
          {L.then}: {then.m.time} · {then.m.a} {t.schedule.vs} {then.m.b}
        </div>
      )}
    </div>
  );
}

function BigScore({ sets, large }: { sets: { a: number; b: number }[]; large: boolean }) {
  const { wonA, wonB, current } = liveSummary(sets);
  return (
    <div className="flex items-center gap-[0.6em] font-display tabular-nums">
      {sets.length > 1 && (
        <div className="flex flex-col text-[1em] text-zinc-400">
          <span>{wonA}</span>
          <span>{wonB}</span>
        </div>
      )}
      <div className={cx("flex flex-col text-right font-bold", large ? "text-[2.2em] leading-tight" : "text-[1.5em] leading-tight")}>
        <span>{current.a}</span>
        <span>{current.b}</span>
      </div>
    </div>
  );
}

function FinalColumns({ rows }: { rows: FinalView["rows"] }) {
  const half = Math.ceil(rows.length / 2);
  const cols = rows.length > 12 ? [rows.slice(0, half), rows.slice(half)] : [rows];
  return (
    <div className="grid grid-cols-2 gap-8">
      {cols.map((c, i) => (
        <FinalTable key={i} rows={c} />
      ))}
    </div>
  );
}

/** Inhalt so skalieren, dass er die verfügbare Fläche füllt, ohne überzulaufen (zwischen 0,4- und 2,5-fach) */
function FitBox({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      // natürliche Größe bei Skalierung 1 messen
      const w = i.scrollWidth;
      const h = i.scrollHeight;
      if (!w || !h) return;
      setScale(Math.max(0.4, Math.min(2.5, o.clientWidth / w, o.clientHeight / h)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} className="relative min-h-0 flex-1 overflow-hidden">
      <div ref={inner} className="absolute top-0 left-0 w-[1100px] origin-top-left" style={{ transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}
