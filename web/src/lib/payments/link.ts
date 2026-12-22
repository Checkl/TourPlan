import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";

export const newPayToken = () => randomBytes(24).toString("base64url");
export const payPath = (slug: string, token: string) => `/t/${slug}/zahlung/${token}`;

/** Geheimer Teil des Zahlungslinks; wird beim ersten Bedarf vergeben */
export async function ensurePayToken(teamId: string): Promise<string> {
  await db.team.updateMany({ where: { id: teamId, payToken: null }, data: { payToken: newPayToken() } });
  const team = await db.team.findUniqueOrThrow({ where: { id: teamId }, select: { payToken: true } });
  return team.payToken!;
}
