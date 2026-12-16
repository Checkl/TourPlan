import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { finalView, loadResultsContext, matchRows, standingsView, type MatchRow } from "@/lib/results";
import { occupiedSlots, parseFields, registrationState } from "@/lib/domain/registration";

/** Öffentliche Turnierdaten inkl. Anmeldestatus (ohne Kontaktdaten) */
export async function getPublicTournament(slug: string) {
  const tr = await db.tournament.findUnique({
    where: { slug },
    include: {
      teams: {
        select: { id: true, name: true, status: true, registeredAt: true },
        orderBy: { registeredAt: "asc" },
      },
    },
  });
  if (!tr) notFound();
  const counts = {
    CONFIRMED: tr.teams.filter((x) => x.status === "CONFIRMED").length,
    PENDING: tr.teams.filter((x) => x.status === "PENDING").length,
  };
  const occupied = occupiedSlots(counts);
  return {
    tournament: tr,
    fields: parseFields(tr.registrationFields),
    occupied,
    state: registrationState(tr, occupied),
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
      themePrimary: true,
      heroImageType: true,
      updatedAt: true,
      stages: { select: { type: true } },
    },
  });
  if (!tr) notFound();
  const hasBracket = tr.stages.some((s) => s.type !== "ROUND_ROBIN");
  const hasTables = tr.stages.some((s) => s.type === "ROUND_ROBIN");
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
    .filter((s) => s.def.type !== "ROUND_ROBIN")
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
