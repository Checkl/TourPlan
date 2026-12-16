"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";

const textSchema = z.object({
  organizer: z.string().trim().max(200),
  signer: z.string().trim().max(100),
  orientation: z.enum(["LANDSCAPE", "PORTRAIT"]),
});

/** Texte und Ausrichtung für die Urkunden speichern */
export async function savePrintTextsAction(
  tournamentId: string,
  organizer: string,
  signer: string,
  orientation: "LANDSCAPE" | "PORTRAIT",
): Promise<{ ok?: true; error?: string }> {
  await requireTournamentAccess(tournamentId);
  const p = textSchema.safeParse({ organizer, signer, orientation });
  if (!p.success) return { error: p.error.issues[0]?.message };
  await db.tournament.update({
    where: { id: tournamentId },
    data: { printOrganizer: p.data.organizer || null, printSigner: p.data.signer || null, certOrientation: p.data.orientation },
  });
  revalidatePath(`/dashboard/t/${tournamentId}/print`);
  return { ok: true };
}
