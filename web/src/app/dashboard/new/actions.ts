"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { createTournamentSchema, type CreateTournamentInput } from "@/lib/domain/settings";
import { uniqueSlug } from "@/lib/slug";
import { localInputToDate } from "@/lib/timezone";
import { t } from "@/i18n/de";

export async function createTournamentAction(input: CreateTournamentInput): Promise<{ error: string } | void> {
  const user = await requireUser();
  const parsed = createTournamentSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue?.path[0] === "name" ? t.wizard.errors.name : (issue?.message ?? t.wizard.errors.generic) };
  }
  const d = parsed.data;
  const tournament = await db.tournament.create({
    data: {
      slug: await uniqueSlug(d.name),
      name: d.name,
      discipline: d.discipline,
      startsAt: d.startsAt ? localInputToDate(d.startsAt) : null,
      location: d.location || null,
      status: d.registrationEnabled ? "REGISTRATION" : "DRAFT",
      matchFormat: d.matchFormat,
      scoring: d.scoring,
      // Zeitspiel: Zeitfenster = Spielzeit, die Pause steht in breakMinutes
      matchSlotMinutes: d.matchFormat.type === "TIMED" ? d.matchFormat.minutes : d.matchSlotMinutes,
      breakMinutes: d.breakMinutes,
      minRestSlots: d.minRestSlots,
      assignReferees: d.assignReferees,
      resultEntryMode: d.resultEntryMode,
      registrationEnabled: d.registrationEnabled,
      registrationOpensAt: d.registrationOpensAt ? localInputToDate(d.registrationOpensAt) : null,
      registrationClosesAt: d.registrationClosesAt ? localInputToDate(d.registrationClosesAt) : null,
      registrationMode: d.registrationMode,
      teamSize: d.teamSize,
      maxPlayers: d.maxPlayers,
      maxTeams: d.maxTeams,
      waitlistEnabled: d.waitlistEnabled,
      registrationNeedsApproval: d.registrationNeedsApproval,
      showTeamList: d.showTeamList,
      members: { create: { userId: user.id, role: "OWNER" } },
      courts: { create: d.courts.map((name, order) => ({ name, order })) },
    },
  });
  redirect(`/dashboard/t/${tournament.id}`);
}
