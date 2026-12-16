import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "./session";

/**
 * Prüft, ob das eingeloggte Konto zur Turnierleitung gehört.
 * ownerOnly: nur der Ersteller (Löschen, Co-Leitung verwalten).
 */
export async function requireTournamentAccess(tournamentId: string, opts: { ownerOnly?: boolean } = {}) {
  const user = await requireUser();
  const member = await db.tournamentMember.findUnique({
    where: { tournamentId_userId: { tournamentId, userId: user.id } },
  });
  if (!member || (opts.ownerOnly && member.role !== "OWNER")) notFound();
  return { user, role: member.role };
}
