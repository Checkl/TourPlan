import "server-only";
import { EventEmitter } from "node:events";
import type { LiveSet } from "@/lib/domain/results/live";

/**
 * Live-Ereignisse je Turnier. Läuft im Serverprozess (ein Container); für mehrere Instanzen
 * müsste das z. B. auf Postgres LISTEN/NOTIFY umgestellt werden.
 */
export type LiveEvent =
  | { type: "refresh" } // Ergebnisse/Spielplan geändert → Seite neu laden
  | { type: "score"; matchId: string; status: "SCHEDULED" | "LIVE" | "FINISHED"; sets: LiveSet[]; at: number };

const g = globalThis as unknown as { __tourplanLive?: EventEmitter };
const bus = (g.__tourplanLive ??= new EventEmitter().setMaxListeners(0));

export function publishLive(tournamentId: string, event: LiveEvent) {
  bus.emit(tournamentId, event);
}

export function subscribeLive(tournamentId: string, fn: (e: LiveEvent) => void): () => void {
  bus.on(tournamentId, fn);
  return () => bus.off(tournamentId, fn);
}
