"use server";

import { randomInt } from "node:crypto";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTournamentAccess } from "@/lib/auth/access";
import { db } from "@/lib/db";
import { GENDERS, LEFTOVER_MODES, LEVELS, TEAM_SIZE_MAX, TEAM_SIZE_MIN, drawTeams, type LeftoverMode, type PlayerLevel } from "@/lib/domain/playerDraw";
import { sendPlayerMail } from "@/lib/playerMail";
import { appOrigin } from "@/lib/print";
import { publishLive } from "@/lib/live";
import { t } from "@/i18n/de";

const E = t.players.manage.errors;
type Result = { error?: string };

const refresh = (id: string) => revalidatePath(`/dashboard/t/${id}`, "layout");

/** Stellt sicher, dass die Person zum Turnier gehört und das Konto Zugriff hat */
async function requirePlayer(tournamentId: string, playerId: string) {
  await requireTournamentAccess(tournamentId);
  const player = await db.player.findFirst({ where: { id: playerId, tournamentId } });
  if (!player) throw new Error("Person nicht gefunden");
  return player;
}

const playerSchema = z.object({
  name: z.string().trim().min(1, E.name).max(100),
  email: z.union([z.literal(""), z.email(t.auth.invalidEmail)]),
  gender: z.enum(GENDERS),
});
export type PlayerInput = z.input<typeof playerSchema>;

function parse(input: PlayerInput) {
  const p = playerSchema.safeParse({ ...input, email: String(input.email).trim() });
  if (!p.success) return { error: p.error.issues[0]?.message ?? E.name };
  return { data: { ...p.data, email: p.data.email.toLowerCase() || null } };
}

export async function addPlayerAction(tournamentId: string, input: PlayerInput, level: PlayerLevel | null): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const p = parse(input);
  if (!p.data) return { error: p.error };
  await db.player.create({ data: { ...p.data, tournamentId, level: level && LEVELS.includes(level) ? level : null } });
  refresh(tournamentId);
  return {};
}

export async function updatePlayerAction(tournamentId: string, playerId: string, input: PlayerInput): Promise<Result> {
  await requirePlayer(tournamentId, playerId);
  const p = parse(input);
  if (!p.data) return { error: p.error };
  await db.player.update({ where: { id: playerId }, data: p.data });
  refresh(tournamentId);
  return {};
}

export async function setLevelAction(tournamentId: string, playerId: string, level: PlayerLevel | null) {
  await requirePlayer(tournamentId, playerId);
  if (level !== null && !LEVELS.includes(level)) return;
  await db.player.update({ where: { id: playerId }, data: { level } });
  refresh(tournamentId);
}

export async function setPlayerStatusAction(tournamentId: string, playerId: string, status: "CONFIRMED" | "WAITLIST") {
  const player = await requirePlayer(tournamentId, playerId);
  if ((status !== "CONFIRMED" && status !== "WAITLIST") || player.status === status) return;
  await db.player.update({ where: { id: playerId }, data: { status, ...(status === "WAITLIST" ? { teamId: null } : {}) } });
  refresh(tournamentId);
  const origin = await appOrigin();
  after(() => sendPlayerMail(playerId, "changed", origin));
}

export async function setPlayerPaidAction(tournamentId: string, playerId: string, paid: boolean) {
  await requirePlayer(tournamentId, playerId);
  await db.player.update({ where: { id: playerId }, data: { paidAt: paid ? new Date() : null } });
  refresh(tournamentId);
}

export async function deletePlayerAction(tournamentId: string, playerId: string) {
  await requirePlayer(tournamentId, playerId);
  await db.player.delete({ where: { id: playerId } });
  refresh(tournamentId);
}

/** Person von Hand einem ausgelosten Team zuordnen (null = ohne Team) */
export async function setPlayerTeamAction(tournamentId: string, playerId: string, teamId: string | null) {
  const player = await requirePlayer(tournamentId, playerId);
  if (player.status !== "CONFIRMED") return;
  if (teamId && !(await db.team.findFirst({ where: { id: teamId, tournamentId, fromDraw: true } }))) return;
  await db.player.update({ where: { id: playerId }, data: { teamId } });
  refresh(tournamentId);
}

/** Vorschlag auslosen; gespeichert wird erst mit applyDrawAction */
export async function drawAction(tournamentId: string, teamSize: number, mode: LeftoverMode): Promise<{ error: string } | { teams: string[][]; bench: string[] }> {
  await requireTournamentAccess(tournamentId);
  if (!Number.isInteger(teamSize) || teamSize < TEAM_SIZE_MIN || teamSize > TEAM_SIZE_MAX || !LEFTOVER_MODES.includes(mode)) return { error: E.teamSize };
  const players = await db.player.findMany({
    where: { tournamentId, status: "CONFIRMED" },
    orderBy: [{ registeredAt: "asc" }, { id: "asc" }],
    select: { id: true, gender: true, level: true },
  });
  refresh(tournamentId); // zwischenzeitliche Anmeldungen auch in der Liste zeigen
  return drawTeams(players, teamSize, mode, randomInt) ?? { error: E.tooFew };
}

const drawSchema = z.array(z.array(z.string()).min(1).max(50)).min(2).max(500);

/** Turnier sperren und prüfen, dass noch kein Spiel begonnen hat; danach die alte Auslosung entfernen */
async function removeDraw(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], tournamentId: string): Promise<string | null> {
  await tx.$queryRaw`SELECT id FROM "Tournament" WHERE id = ${tournamentId} FOR UPDATE`;
  const played = await tx.match.count({ where: { stage: { tournamentId }, OR: [{ status: { not: "SCHEDULED" } }, { sets: { some: {} } }] } });
  if (played > 0) return E.locked;
  await tx.team.deleteMany({ where: { tournamentId, fromDraw: true } });
  return null;
}

/** Vorschlag übernehmen: Teams anlegen (ersetzt eine frühere Auslosung) */
export async function applyDrawAction(tournamentId: string, teams: string[][], teamSize: number): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const parsed = drawSchema.safeParse(teams);
  if (!parsed.success || !Number.isInteger(teamSize) || teamSize < TEAM_SIZE_MIN || teamSize > TEAM_SIZE_MAX) return { error: E.changed };
  const ids = parsed.data.flat();
  const error = await db.$transaction(
    async (tx) => {
      const locked = await removeDraw(tx, tournamentId);
      if (locked) return locked;
      const valid = await tx.player.count({ where: { tournamentId, status: "CONFIRMED", id: { in: ids } } });
      if (new Set(ids).size !== ids.length || valid !== ids.length) throw new DrawChanged();
      const taken = new Set((await tx.team.findMany({ where: { tournamentId }, select: { name: true } })).map((x) => x.name));
      let no = 0;
      for (const members of parsed.data) {
        do no++;
        while (taken.has(t.players.manage.teamName(no)));
        const team = await tx.team.create({ data: { tournamentId, name: t.players.manage.teamName(no), status: "CONFIRMED", fromDraw: true } });
        await tx.player.updateMany({ where: { id: { in: members } }, data: { teamId: team.id } });
      }
      await tx.tournament.update({ where: { id: tournamentId }, data: { teamSize } });
      return null;
    },
    { timeout: 30_000 },
  ).catch((e) => {
    // Ausnahme statt Rückgabe, damit auch das Entfernen der alten Auslosung zurückgerollt wird
    if (e instanceof DrawChanged) return E.changed;
    throw e;
  });
  refresh(tournamentId);
  if (error) return { error };
  publishLive(tournamentId, { type: "refresh" });
  return {};
}

class DrawChanged extends Error {}

/** Auslosung aufheben: ausgeloste Teams löschen, die Anmeldungen bleiben */
export async function clearDrawAction(tournamentId: string): Promise<Result> {
  await requireTournamentAccess(tournamentId);
  const error = await db.$transaction((tx) => removeDraw(tx, tournamentId));
  if (error) return { error };
  refresh(tournamentId);
  publishLive(tournamentId, { type: "refresh" });
  return {};
}
