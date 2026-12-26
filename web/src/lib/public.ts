import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { hasTable } from "@/lib/domain/stages/analyze";
import { shortName } from "@/lib/domain/playerDraw";
import { finalView, loadResultsContext, matchRows, standingsView, type MatchRow } from "@/lib/results";
import { occupiedSlots, parseFields, registrationState, withCapacity } from "@/lib/domain/registration";

/**
 * Darf die aktuelle Person die öffentlichen Seiten sehen? Entwürfe nur die Turnierleitung und Admins (als Vorschau).
 * Ergebnis: "public", "preview" (Entwurf, eingeloggte Leitung) oder null (nicht sichtbar).
 */
export async function publicVisibility(tr: { id: string; status: string } | null): Promise<"public" | "preview" | null> {
  if (!tr) return null;
  if (tr.status !== "DRAFT") return "public";
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.isAdmin) return "preview";
  const member = await db.tournamentMember.findUnique({ where: { tournamentId_userId: { tournamentId: tr.id, userId: user.id } } });
  return member ? "preview" : null;
}

/** Öffentliche Turnierdaten inkl. Anmeldestatus (ohne Kontaktdaten) */
export async function getPublicTournament(slug: string) {
  const tr = await db.tournament.findUnique({
    where: { slug },
    include: {
      teams: {
        select: { id: true, name: true, status: true, registeredAt: true, reservedUntil: true },
        orderBy: { registeredAt: "asc" },
      },
      players: { select: { name: true, status: true, teamId: true }, orderBy: { registeredAt: "asc" } },
    },
  });
  // Entwürfe nur für die Turnierleitung (die Prüfung muss hier sitzen: Seiten rendern parallel zum Layout)
  if (!tr || !(await publicVisibility(tr))) notFound();
  const byPlayer = tr.registrationMode === "PLAYERS";
  const occupied = byPlayer ? tr.players.filter((x) => x.status !== "WAITLIST").length : occupiedSlots(tr.teams);
  const { players, ...rest } = tr;
  return {
    // Bei Einzelanmeldung steht in maxTeams die Obergrenze für Personen
    tournament: withCapacity(rest),
    // öffentlich nur Vorname und Anfangsbuchstabe
    players: byPlayer ? players.map((x) => ({ ...x, name: shortName(x.name) })) : null,
    fields: parseFields(tr.registrationFields),
    occupied,
    state: registrationState(withCapacity(tr), occupied),
  };
}

export type PublicMatch = Omit<MatchRow, "enteredBy" | "enteredAt" | "sets" | "dbId"> & { id: string };
export type PublicBracket = { id: string; name: string; knockout: boolean; rounds: { round: number; matches: PublicMatch[] }[] };

/**
 * Öffentliche Kopfdaten des Turniers inkl. Veröffentlichungsstatus und Vorhandensein einer K.-o.-Ansicht
 */
export async function getPublicHeader(slug: string) {
  const tr = await db.tournament.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      discipline: true,
      startsAt: true,
      location: true,
      schedulePublished: true,
      status: true,
      themePrimary: true,
      heroImageType: true,
      updatedAt: true,
      stages: { select: { type: true } },
    },
  });
  if (!tr || !(await publicVisibility(tr))) notFound();
  const hasBracket = tr.stages.some((s) => !hasTable(s.type));
  const hasTables = tr.stages.some((s) => hasTable(s.type));
  const { heroImageType, updatedAt, ...rest } = tr;
  // Herobild-URL mit Version, damit ein neues Bild sofort erscheint
  const heroUrl = heroImageType ? `/t/${tr.slug}/hero?v=${updatedAt.getTime()}` : null;
  return { ...rest, hasBracket, hasTables, heroUrl };
}

/** Spielplan, Tabellen und K.-o.-Bäume für die öffentliche Seite (null = nicht veröffentlicht) */
export async function getPublicResults(tournamentId: string) {
  const ctx = await loadResultsContext(tournamentId);
  const matches: PublicMatch[] = matchRows(ctx)
    .filter((r) => r.slot !== null)
    .map(({ enteredBy: _a, enteredAt: _b, sets: _c, dbId, ...r }) => (void [_a, _b, _c], { ...r, id: dbId }));
  const brackets: PublicBracket[] = ctx.stages
    .filter((s) => !hasTable(s.def.type))
    .map((s) => {
      const own = matchRows(ctx)
        .filter((r) => r.stageId === s.id)
        .map(({ enteredBy: _a, enteredAt: _b, sets: _c, dbId, ...r }) => (void [_a, _b, _c], { ...r, id: dbId }));
      const rounds = [...new Set(own.map((m) => m.round))].sort((a, b) => a - b);
      return { id: s.id, name: s.name, knockout: s.def.type === "KNOCKOUT", rounds: rounds.map((round) => ({ round, matches: own.filter((m) => m.round === round) })) };
    });
  const teams = ctx.tr.teams.map((x) => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const courts = ctx.tr.courts.map((c) => ({ id: c.id, name: c.name }));
  return { matches, brackets, tables: standingsView(ctx), teams, courts, final: finalView(ctx), renderedAt: Date.now() };
}

/** Endplatzierung für die öffentliche Seite (ohne den Vergleich zur berechneten Fassung) */
export async function getPublicFinal(tournamentId: string) {
  const ctx = await loadResultsContext(tournamentId);
  const { rows, complete } = finalView(ctx);
  const teams = ctx.tr.teams.map((x) => ({ id: x.id, name: x.name })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  return { view: { rows, complete }, teams, renderedAt: Date.now() };
}
