"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";
import type { LiveSet } from "@/lib/domain/results/live";
import { t } from "@/i18n/de";

type Status = "SCHEDULED" | "LIVE" | "FINISHED";
type Score = { status: Status; sets: LiveSet[]; at: number };
type Ctx = { scores: Record<string, Score>; renderedAt: number; connected: boolean };

const LiveContext = createContext<Ctx>({ scores: {}, renderedAt: 0, connected: true });

/**
 * Verbindung zu den Live-Ereignissen des Turniers. Spielstände werden direkt übernommen,
 * bei geänderten Ergebnissen lädt die Seite ihre Daten neu (mit kleiner Zufallsverzögerung,
 * damit nicht alle Zuschauer gleichzeitig laden). Ohne Verbindung: alle 30 s neu laden.
 */
export function LiveProvider({ slug, renderedAt, children }: { slug: string; renderedAt: number; children: ReactNode }) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, Score>>({});
  const [connected, setConnected] = useState(true);

  useEffect(() => {
    let opened = false;
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => router.refresh(), 300 + Math.random() * 1200);
    };
    const es = new EventSource(`/t/${slug}/live`);
    es.addEventListener("hello", () => {
      setConnected(true);
      if (opened) refresh(); // nach Unterbrechung Verpasstes nachholen
      opened = true;
    });
    es.addEventListener("score", (e) => {
      const d = JSON.parse((e as MessageEvent<string>).data) as Score & { matchId: string };
      setScores((s) => ({ ...s, [d.matchId]: { status: d.status, sets: d.sets, at: d.at } }));
    });
    es.addEventListener("refresh", refresh);
    es.onerror = () => setConnected(false);
    const poll = window.setInterval(() => {
      if (es.readyState !== EventSource.OPEN && document.visibilityState === "visible") router.refresh();
    }, 30_000);
    return () => {
      es.close();
      window.clearInterval(poll);
      window.clearTimeout(timer);
    };
  }, [slug, router]);

  return <LiveContext.Provider value={{ scores, renderedAt, connected }}>{children}</LiveContext.Provider>;
}

/** Aktueller Status und Live-Stand eines Spiels (Live-Ereignis, falls neuer als die Serverdaten) */
export function useLiveMatch(m: { id: string; status: Status; liveSets: LiveSet[] | null }): { status: Status; sets: LiveSet[] } {
  const ctx = useContext(LiveContext);
  const s = ctx.scores[m.id];
  if (s && s.at > ctx.renderedAt) return { status: s.status, sets: s.sets };
  return { status: m.status, sets: m.liveSets ?? [] };
}

/** Wie useLiveMatch, aber als Funktion für Listen */
export function useLiveResolver(): (m: { id: string; status: Status; liveSets: LiveSet[] | null }) => { status: Status; sets: LiveSet[] } {
  const ctx = useContext(LiveContext);
  return (m) => {
    const s = ctx.scores[m.id];
    if (s && s.at > ctx.renderedAt) return { status: s.status, sets: s.sets };
    return { status: m.status, sets: m.liveSets ?? [] };
  };
}

export function LiveHint() {
  const { connected } = useContext(LiveContext);
  return (
    <p className={cx("mt-2 flex items-center gap-1.5 text-xs", connected ? "text-zinc-500" : "text-amber-700 dark:text-amber-400")}>
      <span className={cx("inline-block size-2 rounded-full", connected ? "bg-green-500" : "bg-amber-500")} />
      {connected ? t.live.liveHint : t.live.offline}
    </p>
  );
}

export function LiveBadge({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full bg-ink px-2.5 py-0.5 text-xs font-bold tracking-wide text-zinc-50 uppercase dark:bg-zinc-100 dark:text-ink", className)}>
      <span className="inline-block size-2 animate-pulse rounded-full bg-coral" />
      {t.live.badge}
    </span>
  );
}
