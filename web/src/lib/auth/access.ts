import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "./session";

/**
 * Prüft, ob das eingeloggte Konto zur Turnierleitung gehört. Admins dürfen in jedem Turnier dasselbe wie eine Co-Leitung.
 * ownerOnly: nur der Ersteller (Löschen, Co-Leitung verwalten) – gilt auch für Admins.
 */
export async function requireTournamentAccess(tournamentId: string, opts: { ownerOnly?: boolean } = {}) {
  const user = await requireUser();
  const member = await db.tournamentMember.findUnique({
    where: { tournamentId_userId: { tournamentId, userId: user.id } },
  });
  const role = member?.role ?? (user.isAdmin ? "ADMIN" : null);
  if (!role || (opts.ownerOnly && role !== "OWNER")) notFound();
  return { user, role };
}
