"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { t } from "@/i18n/de";

export async function addMemberAction(tournamentId: string, email: string): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId, { ownerOnly: true });
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user) return { error: t.tournament.memberNotFound };
  const existing = await db.tournamentMember.findUnique({
    where: { tournamentId_userId: { tournamentId, userId: user.id } },
  });
  if (existing) return { error: t.tournament.memberExists };
  await db.tournamentMember.create({ data: { tournamentId, userId: user.id, role: "CO_ORGANIZER" } });
  revalidatePath(`/dashboard/t/${tournamentId}`);
  return {};
}

export async function removeMemberAction(tournamentId: string, userId: string) {
  await requireTournamentAccess(tournamentId, { ownerOnly: true });
  // Der Ersteller kann nicht entfernt werden
  await db.tournamentMember.deleteMany({ where: { tournamentId, userId, role: "CO_ORGANIZER" } });
  revalidatePath(`/dashboard/t/${tournamentId}`);
}

export async function deleteTournamentAction(tournamentId: string, confirmName: string): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId, { ownerOnly: true });
  const tr = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { name: true } });
  if (confirmName.trim() !== tr.name) return { error: t.tournament.deleteNameMismatch };
  await db.tournament.delete({ where: { id: tournamentId } });
  redirect("/dashboard");
}
