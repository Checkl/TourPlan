import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ensureCodes, ensurePins } from "@/lib/results";
import { uniqueSlug } from "@/lib/slug";

// Import einer Sicherung aus lib/export.ts (format „tourplan-export“, Version 1).
// Das Turnier wird als NEUES Turnier angelegt: alle IDs werden neu vergeben (auch in JSON-Feldern wie
// Auslosung, Phasen-Konfiguration oder manueller Endplatzierung), die importierende Person wird Erstellerin.

type Row = Record<string, unknown>;
const rows = z.array(z.record(z.string(), z.unknown()));

const backupSchema = z.object({
  format: z.literal("tourplan-export"),
  version: z.literal(1),
  tournament: z
    .object({
      id: z.string(),
      name: z.string().min(1),
      slug: z.string(),
      courts: rows,
      teams: rows,
      players: rows.default([]), // ältere Sicherungen kennen keine Einzelanmeldung
      stages: z.array(
        z.object({ id: z.string(), groups: rows, slots: rows, matches: z.array(z.object({ id: z.string(), sets: rows }).passthrough()) }).passthrough(),
      ),
    })
    .passthrough(),
});

export type ImportError = "format" | "version" | "invalid";

/** Datei lesen und prüfen; Fehlerart für die Meldung */
export function parseBackup(json: unknown): { data: z.infer<typeof backupSchema> } | { error: ImportError } {
  if (!json || typeof json !== "object" || (json as Row).format !== "tourplan-export") return { error: "format" };
  if ((json as Row).version !== 1) return { error: "version" };
  const p = backupSchema.safeParse(json);
  return p.success ? { data: p.data } : { error: "invalid" };
}

/** nur die Spalten des Modells übernehmen (Beziehungen und Unbekanntes fallen weg) */
function pick(row: Row, fields: Record<string, string>, drop: string[] = []): Row {
  const out: Row = {};
  for (const f of Object.values(fields)) if (f in row && !drop.includes(f)) out[f] = row[f];
  return out;
}

/** JSON-Werte für Prisma: null in Json-Spalten als DbNull */
function jsonNulls(row: Row, keys: string[]): Row {
  for (const k of keys) if (k in row && row[k] === null) row[k] = Prisma.DbNull;
  return row;
}

/** Alle bekannten alten IDs (als Wert oder Objektschlüssel) durch neue ersetzen */
function remap<T>(value: T, ids: Map<string, string>): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return ids.get(v) ?? v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [ids.get(k) ?? k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

const newId = () => `c${randomUUID().replace(/-/g, "").slice(0, 24)}`;
const bytes = (v: unknown) => (typeof v === "string" && v ? new Uint8Array(Buffer.from(v, "base64")) : null);

/** Sicherung als neues Turnier anlegen; gibt die neue ID zurück */
export async function importTournament(backup: z.infer<typeof backupSchema>, userId: string): Promise<string> {
  const src = backup.tournament;

  // alte → neue IDs
  const ids = new Map<string, string>();
  const add = (r: { id?: unknown }) => typeof r.id === "string" && ids.set(r.id, newId());
  add(src);
  src.courts.forEach(add);
  src.teams.forEach(add);
  src.players.forEach(add);
  for (const s of src.stages) {
    add(s);
    s.groups.forEach(add);
    s.slots.forEach(add);
    s.matches.forEach((m) => {
      add(m);
      m.sets.forEach(add);
    });
  }
  const tr = remap(src, ids);
  const slug = await uniqueSlug(tr.name, tr.slug);

  const S = Prisma;
  const tournament = jsonNulls(pick(tr, S.TournamentScalarFieldEnum, ["createdAt", "updatedAt"]), ["finalOverride"]);
  tournament.slug = slug;
  // ältere Sicherungen kennen den Standardtext noch nicht: eigener Text gilt weiter allein
  if (!tr.registrationNotesMode && tr.registrationNotes) tournament.registrationNotesMode = "REPLACE";
  // ebenso bei der Bankverbindung: eine eingetragene bleibt die des Turniers
  if (tr.paymentOwnAccount === undefined && tr.paymentIban) tournament.paymentOwnAccount = true;
  tournament.printLogo = bytes(tr.printLogo);
  tournament.certBackground = bytes(tr.certBackground);
  tournament.heroImage = bytes(tr.heroImage);

  const stages = tr.stages;
  await db.$transaction(
    async (tx) => {
      await tx.tournament.create({ data: { ...(tournament as Prisma.TournamentUncheckedCreateInput), members: { create: { userId, role: "OWNER" } } } });
      const many = async <K extends "court" | "team" | "player" | "stage" | "group" | "slot" | "match" | "setScore">(model: K, data: Row[]) => {
        if (data.length === 0) return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Daten sind auf die Modellspalten reduziert
        await (tx[model] as any).createMany({ data });
      };
      await many("court", tr.courts.map((c) => pick(c, S.CourtScalarFieldEnum, ["accessCode"])));
      await many("team", tr.teams.map((x) => pick(x, S.TeamScalarFieldEnum, ["accessCode", "resultPin", "payToken", "reservedUntil", "reservedByOrganizer"])));
      await many("player", tr.players.map((x) => pick(x, S.PlayerScalarFieldEnum)));
      await many("stage", stages.map((s) => jsonNulls(pick(s, S.StageScalarFieldEnum), ["matchFormat"])));
      await many("group", stages.flatMap((s) => s.groups.map((g) => pick(g, S.GroupScalarFieldEnum))));
      await many("slot", stages.flatMap((s) => s.slots.map((x) => pick(x, S.SlotScalarFieldEnum))));
      await many("match", stages.flatMap((s) => s.matches.map((m) => jsonNulls(pick(m, S.MatchScalarFieldEnum), ["live"]))));
      await many("setScore", stages.flatMap((s) => s.matches.flatMap((m) => m.sets.map((x) => pick(x, S.SetScoreScalarFieldEnum)))));
      // Zugangscodes wurden nicht exportiert: bei Code-Eingabe neu vergeben
      if (tournament.resultEntryMode === "CODES") {
        await ensureCodes(tx, tournament.id as string, true);
        await ensurePins(tournament.id as string, { tx });
      }
    },
    { timeout: 30_000 },
  );
  return tournament.id as string;
}
