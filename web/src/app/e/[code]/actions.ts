"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { applyLive, applyResult, cancelMatchStart, findCode, startMatch, type ApplyResult, type LiveResponse, type Pins } from "@/lib/results";
import type { LiveOp } from "@/lib/domain/results/live";
import { t } from "@/i18n/de";

const R = t.results;
const setsSchema = z.array(z.object({ a: z.number().int().min(0).max(999), b: z.number().int().min(0).max(999) })).min(1).max(9);
const pinsSchema = z.object({ a: z.string().max(20), b: z.string().max(20) }).optional();
const opSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("point"), side: z.enum(["a", "b"]), delta: z.union([z.literal(1), z.literal(-1)]) }),
  z.object({ type: z.literal("nextSet") }),
  z.object({ type: z.literal("undo") }),
]);

/** Code prüfen: nur Spiele des eigenen Feldes bzw. Spiele, die das Team pfeift */
async function authorize(code: string, matchId: string) {
  const access = await findCode(code);
  if (!access) return { error: R.entry.invalid };
  const match = await db.match.findFirst({
    where: {
      id: matchId,
      stage: { tournamentId: access.tournamentId },
      ...(access.kind === "COURT" ? { courtId: access.id } : { refereeTeamId: access.id }),
    },
    select: { id: true },
  });
  if (!match) return { error: R.errors.notAllowed };
  return { access, matchId: match.id };
}

/** Ergebnis über einen Feld- oder Team-Code eintragen */
export async function submitCodeResultAction(code: string, matchId: string, sets: { a: number; b: number }[], force: boolean, pins?: Pins): Promise<ApplyResult> {
  const auth = await authorize(code, matchId);
  if ("error" in auth) return { error: auth.error };
  if (!setsSchema.safeParse(sets).success) return { error: R.validation.invalidNumber };
  if (!pinsSchema.safeParse(pins).success) return { error: R.errors.invalid };
  const { access } = auth;
  const by = access.kind === "COURT" ? R.byCourt(access.name) : R.byTeam(access.name);
  const res = await applyResult(access.tournamentId, auth.matchId, sets, { by, force, confirmCascade: false, viaCode: true, pins });
  if (res.ok) {
    revalidatePath(`/e/${code}`);
    revalidatePath(`/dashboard/t/${access.tournamentId}`, "layout");
  }
  return res;
}

export async function startMatchAction(code: string, matchId: string): Promise<LiveResponse> {
  const auth = await authorize(code, matchId);
  if ("error" in auth) return { error: auth.error };
  const res = await startMatch(auth.access.tournamentId, auth.matchId);
  revalidatePath(`/e/${code}`);
  return res;
}

export async function cancelStartAction(code: string, matchId: string): Promise<LiveResponse> {
  const auth = await authorize(code, matchId);
  if ("error" in auth) return { error: auth.error };
  const res = await cancelMatchStart(auth.access.tournamentId, auth.matchId);
  revalidatePath(`/e/${code}`);
  return res;
}

export async function liveOpAction(code: string, matchId: string, op: LiveOp): Promise<LiveResponse> {
  const parsed = opSchema.safeParse(op);
  if (!parsed.success) return { error: R.errors.invalid };
  const auth = await authorize(code, matchId);
  if ("error" in auth) return { error: auth.error };
  return applyLive(auth.access.tournamentId, auth.matchId, parsed.data);
}
