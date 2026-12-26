import "server-only";
import { z } from "zod";
import { randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { loadStages } from "@/lib/stages";
import { reconcileDraw } from "@/lib/domain/draw";
import { buildStage } from "@/lib/domain/stages/build";
import { matchTitle } from "@/lib/domain/stages/names";
import { defaultMatchFormat, defaultScoring, matchFormatSchema, scoringSchema, type MatchFormat } from "@/lib/domain/settings";
import { evaluateResult, formatResult, maxSetCount, type SetInput } from "@/lib/domain/results/score";
import { applyLiveOp, newLiveState, parseLive, type LiveOp, type LiveSet, type LiveState } from "@/lib/domain/results/live";
import { computeRound, isSwiss, nextPairings, outdatedRound, parseSwissPairings } from "@/lib/domain/results/swiss";
import { newPin, pinOutdated, wrongPins } from "@/lib/domain/results/pin";
import { isLimited, recordHit, clearHits } from "@/lib/rateLimit";
import { publishLive } from "@/lib/live";
import { describeSource, entrantsOf, hasTable, tableGroups } from "@/lib/domain/stages/analyze";
import { finalRanking } from "@/lib/domain/results/final";
import type { StandingRow, Table } from "@/lib/domain/results/standings";
import { dateToLocalInput } from "@/lib/timezone";
import { formatDateTime } from "@/lib/format";
import { affectedByChange, resolveTournament, type MatchOutcome } from "@/lib/domain/results/resolve";
import { buildScheduleModel, matchId } from "@/lib/domain/schedule/model";
import { assignReferees, type Placement } from "@/lib/domain/schedule/plan";
import type { StagePlan } from "@/lib/domain/stages/types";
import { t } from "@/i18n/de";


const R = t.results;

export type ResultsContext = Awaited<ReturnType<typeof loadResultsContext>>;

/** Turnier mit Phasen, Spielen, Ergebnissen und aufgelösten Teams */
export async function loadResultsContext(tournamentId: string, tx: Tx = db) {
  const [tr, stageRows, matches, stages] = await Promise.all([
    tx.tournament.findUniqueOrThrow({
      where: { id: tournamentId },
      select: {
        id: true,
        name: true,
        slug: true,
        discipline: true,
        matchFormat: true,
        scoring: true,
        drawOrder: true,
        assignReferees: true,
        minRestSlots: true,
        resultEntryMode: true,
        resultCodeType: true,
        confirmWithPin: true,
        pinLength: true,
        finalOverride: true,
        courts: { orderBy: { order: "asc" }, select: { id: true, name: true, accessCode: true } },
        teams: { where: { status: "CONFIRMED" }, orderBy: { name: "asc" }, select: { id: true, name: true, accessCode: true } },
      },
    }),
    tx.stage.findMany({
      where: { tournamentId },
      select: { id: true, matchFormat: true, tieOrder: true, swissPairings: true, groups: { select: { order: true, tieOrder: true } } },
    }),
    tx.match.findMany({
      where: { stage: { tournamentId } },
      select: {
        id: true,
        stageId: true,
        key: true,
        number: true,
        timeSlot: true,
        courtId: true,
        scheduledAt: true,
        refereeTeamId: true,
        status: true,
        enteredBy: true,
        enteredAt: true,
        live: true,
        sets: { orderBy: { setNo: "asc" }, select: { pointsA: true, pointsB: true } },
      },
    }),
    loadStages(tournamentId, tx),
  ]);

  const plans = new Map<string, StagePlan>(stages.map((s) => [s.id, buildStage(s.id, s.def)]));
  const draw = reconcileDraw(Array.isArray(tr.drawOrder) ? (tr.drawOrder as string[]) : [], tr.teams.map((x) => x.id)).order;
  const scoring = scoringSchema.safeParse(tr.scoring).data ?? defaultScoring;
  const baseFormat = matchFormatSchema.safeParse(tr.matchFormat).data ?? defaultMatchFormat(tr.discipline);
  const formats = new Map<string, MatchFormat>(
    stageRows.map((s) => [s.id, (s.matchFormat && matchFormatSchema.safeParse(s.matchFormat).data) || baseFormat]),
  );
  const knockout = new Map(stages.map((s) => [s.id, !hasTable(s.def.type)]));
  const swiss = new Map(stageRows.map((s) => [s.id, parseSwissPairings(s.swissPairings)]));
  const ties = {
    groups: new Map(stageRows.flatMap((s) => s.groups.map((g) => [`${s.id}:${g.order}`, asIds(g.tieOrder)] as const))),
    stages: new Map(stageRows.map((s) => [s.id, asIds(s.tieOrder)])),
  };

  const byModelId = new Map(matches.map((m) => [matchId(m.stageId, m.key), m]));
  const sets = (m: (typeof matches)[number]): SetInput[] => m.sets.map((s) => ({ a: s.pointsA, b: s.pointsB }));
  const outcomes = new Map<string, MatchOutcome>();
  for (const m of matches) {
    if (m.status !== "FINISHED" || m.sets.length === 0) continue;
    const e = evaluateResult(formats.get(m.stageId)!, sets(m), knockout.get(m.stageId) ?? false);
    outcomes.set(matchId(m.stageId, m.key), { winner: e.winner, setsA: e.setsA, setsB: e.setsB, ballsA: e.ballsA, ballsB: e.ballsB });
  }
  const resolve = (o: Map<string, MatchOutcome>) => resolveTournament(stages, plans, draw, o, scoring, ties, swiss);
  const resolution = resolve(outcomes);
  const teamName = new Map(tr.teams.map((x) => [x.id, x.name]));

  return { tr, stages, plans, draw, scoring, formats, knockout, ties, swiss, matches, byModelId, sets, outcomes, resolve, resolution, teamName };
}

const asIds = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function titleOf(ctx: ResultsContext, m: { stageId: string; key: string; number: number | null }): string {
  const title = matchTitle(m.stageId, m.key, ctx.stages, ctx.plans);
  return m.number ? `${t.schedule.match(m.number)} · ${title}` : title;
}

/** needPins: Ergebnis ist in Ordnung, es fehlen nur noch die PINs beider Teams (Wert = Länge der PINs) */
export type ApplyResult = { ok?: true; error?: string; warnings?: string[]; affected?: string[]; needPins?: number };
export type Pins = { a: string; b: string };
type ApplyOptions = { by: string; force: boolean; confirmCascade: boolean; viaCode: boolean; pins?: Pins };

/**
 * Ergebnis speichern (sets) oder löschen (null).
 * - Fehler im Ergebnis → abgelehnt; ungewöhnliche Ergebnisse nur mit force.
 * - Ändern sich dadurch Teams in Folgespielen mit Ergebnis, werden diese nur mit confirmCascade zurückgesetzt
 *   (für Code-Eingaben gar nicht).
 * - Mit confirmWithPin zählen Code-Eingaben erst, wenn beide Teams mit ihrem PIN bestätigen.
 */
export async function applyResult(
  tournamentId: string,
  dbMatchId: string,
  sets: SetInput[] | null,
  opts: ApplyOptions,
): Promise<ApplyResult> {
  const res = await applyResultTx(tournamentId, dbMatchId, sets, opts);
  if (res.ok) {
    publishLive(tournamentId, { type: "score", matchId: dbMatchId, status: sets ? "FINISHED" : "SCHEDULED", sets: sets ?? [], at: Date.now() });
    publishLive(tournamentId, { type: "refresh" });
  }
  return res;
}

function applyResultTx(
  tournamentId: string,
  dbMatchId: string,
  sets: SetInput[] | null,
  opts: ApplyOptions,
): Promise<ApplyResult> {
  return db.$transaction(
    async (tx) => {
      // Eingaben eines Turniers nacheinander: Sie dürfen sich nicht überschreiben, und wer das letzte Ergebnis einer
      // Runde speichert, muss die anderen sehen (Schweizer System: nächste Runde paaren)
      await lockResults(tx, tournamentId);
      await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${dbMatchId} FOR UPDATE`;
      const ctx = await loadResultsContext(tournamentId, tx);
      const m = ctx.matches.find((x) => x.id === dbMatchId);
      if (!m) return { error: R.errors.invalid };
      const id = matchId(m.stageId, m.key);
      const teams = ctx.resolution.matchTeams.get(id);

      const after = new Map(ctx.outcomes);
      if (sets) {
        if (!teams || !teams[0] || !teams[1]) return { error: R.teamsUnknown };
        const e = evaluateResult(ctx.formats.get(m.stageId)!, sets, ctx.knockout.get(m.stageId) ?? false);
        if (e.errors.length) return { error: e.errors.join(" ") };
        if (e.warnings.length && !opts.force) return { warnings: e.warnings };
        after.set(id, { winner: e.winner, setsA: e.setsA, setsB: e.setsB, ballsA: e.ballsA, ballsB: e.ballsB });
      } else {
        after.delete(id);
      }

      const affected = affectedByChange(ctx.resolve, ctx.outcomes, after, id);
      if (affected.length) {
        if (opts.viaCode) return { error: R.cascadeCode };
        if (!opts.confirmCascade) return { affected: affected.map((a) => titleOf(ctx, ctx.byModelId.get(a)!)) };
      }

      let by = opts.by;
      if (sets && teams && opts.viaCode && ctx.tr.confirmWithPin) {
        if (!opts.pins) return { needPins: ctx.tr.pinLength };
        const error = await checkPins(tx, [teams[0]!, teams[1]!], opts.pins, ctx.tr.pinLength);
        if (error) return { error };
        by = R.pins.confirmedBy(by);
      }

      await tx.setScore.deleteMany({ where: { matchId: m.id } });
      if (sets) {
        await tx.setScore.createMany({ data: sets.map((s, i) => ({ matchId: m.id, setNo: i + 1, pointsA: s.a, pointsB: s.b })) });
        await tx.match.update({ where: { id: m.id }, data: { status: "FINISHED", enteredBy: by, enteredAt: new Date(), live: Prisma.DbNull } });
      } else {
        await tx.match.update({ where: { id: m.id }, data: { status: "SCHEDULED", enteredBy: null, enteredAt: null, live: Prisma.DbNull, startedAt: null } });
      }
      const resetIds = affected.map((a) => ctx.byModelId.get(a)!.id);
      if (resetIds.length) {
        await tx.setScore.deleteMany({ where: { matchId: { in: resetIds } } });
        await tx.match.updateMany({ where: { id: { in: resetIds } }, data: { status: "SCHEDULED", enteredBy: null, enteredAt: null } });
      }
      await syncResolution(tx, tournamentId);
      return { ok: true as const };
    },
    { timeout: 30_000 },
  );
}

const lockResults = (tx: Tx, tournamentId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${tournamentId}))`;

/** Hat das Spiel begonnen (läuft oder hat ein Ergebnis)? */
const startedIn = (ctx: ResultsContext, stageId: string) => (key: string) => {
  const m = ctx.byModelId.get(matchId(stageId, key));
  return Boolean(m && (m.status !== "SCHEDULED" || m.sets.length > 0));
};

/** Schweizer System: nächste Runde paaren, sobald die vorige fertig ist */
async function syncSwiss(tx: Tx, tournamentId: string) {
  const ctx = await loadResultsContext(tournamentId, tx);
  for (const st of ctx.stages.filter(isSwiss)) {
    const stored = ctx.swiss.get(st.id) ?? {};
    const next = nextPairings(ctx, st, stored, startedIn(ctx, st.id));
    if (JSON.stringify(next) !== JSON.stringify(stored)) await tx.stage.update({ where: { id: st.id }, data: { swissPairings: next } });
  }
}

/** Runden, deren Paarungen nach einer Korrektur nicht mehr zum Stand passen (noch kein Spiel begonnen) */
export function outdatedPairings(ctx: ResultsContext): { stageId: string; stage: string; round: number }[] {
  return ctx.stages.filter(isSwiss).flatMap((st) => {
    const round = outdatedRound(ctx, st, ctx.swiss.get(st.id) ?? {}, startedIn(ctx, st.id));
    return round === null ? [] : [{ stageId: st.id, stage: st.name, round }];
  });
}

/** Paarungen einer noch nicht begonnenen Runde aus dem aktuellen Stand neu paaren */
export async function repairRound(tournamentId: string, stageId: string, round: number): Promise<{ error?: string }> {
  return db.$transaction(
    async (tx) => {
      await lockResults(tx, tournamentId);
      const ctx = await loadResultsContext(tournamentId, tx);
      const st = ctx.stages.filter(isSwiss).find((s) => s.id === stageId);
      if (!st || outdatedPairings(ctx).find((x) => x.stageId === stageId)?.round !== round) return { error: R.swiss.notPossible };
      const pairs = computeRound(ctx, st, round);
      if (!pairs) return { error: R.swiss.notPossible };
      await tx.stage.update({ where: { id: stageId }, data: { swissPairings: { ...ctx.swiss.get(stageId), [round]: pairs } } });
      await syncResolution(tx, tournamentId);
      return {};
    },
    { timeout: 30_000 },
  );
}

/**
 * Nach einer Änderung: feststehende Teams in die Startplätze schreiben und
 * fehlende Schiedsrichter für Spiele einteilen, deren Teams jetzt feststehen.
 */
export async function syncResolution(tx: Tx, tournamentId: string) {
  await syncSwiss(tx, tournamentId);
  const ctx = await loadResultsContext(tournamentId, tx);
  const slots = await tx.slot.findMany({ where: { stage: { tournamentId } }, select: { id: true, stageId: true, key: true, teamId: true } });
  for (const s of slots) {
    const team = ctx.resolution.slotTeam.get(`${s.stageId}:${s.key}`) ?? null;
    if (team !== s.teamId) await tx.slot.update({ where: { id: s.id }, data: { teamId: team } });
  }

  if (!ctx.tr.assignReferees) return;
  const courtIndex = new Map(ctx.tr.courts.map((c, i) => [c.id, i]));
  const placements: Placement[] = ctx.matches
    .filter((m) => m.timeSlot !== null && m.courtId !== null && courtIndex.has(m.courtId))
    .map((m) => ({ matchId: matchId(m.stageId, m.key), slot: m.timeSlot!, court: courtIndex.get(m.courtId!)!, referee: m.refereeTeamId }));
  if (placements.length === 0) return;
  const model = buildScheduleModel(ctx.stages, ctx.draw, { minRestSlots: ctx.tr.minRestSlots, plans: ctx.plans, resolvedSlots: ctx.resolution.slotTeam });
  const before = new Map(placements.map((p) => [p.matchId, p.referee]));
  const done = new Set(ctx.matches.filter((m) => m.status !== "SCHEDULED").map((m) => matchId(m.stageId, m.key)));
  // Schiris offener Spiele neu einteilen, wenn die Teams nicht mehr feststehen oder der Schiri gleichzeitig selbst spielt
  const byId = new Map(model.map((m) => [m.id, m]));
  const playingAt = new Map<number, Set<string>>();
  for (const p of placements) {
    const set = playingAt.get(p.slot) ?? new Set<string>();
    byId.get(p.matchId)?.known.forEach((x) => set.add(x));
    playingAt.set(p.slot, set);
  }
  for (const p of placements) {
    if (!p.referee || done.has(p.matchId)) continue;
    // Teams stehen (wieder) nicht fest → Schiri erst eintragen, wenn sie bekannt sind
    if ((byId.get(p.matchId)?.known.length ?? 0) < 2 || playingAt.get(p.slot)?.has(p.referee)) p.referee = null;
  }
  assignReferees(model, placements, { keepExisting: true, skip: done });
  for (const p of placements) {
    if (p.referee !== before.get(p.matchId)) {
      await tx.match.update({ where: { id: ctx.byModelId.get(p.matchId)!.id }, data: { refereeTeamId: p.referee } });
    }
  }
}

// ---------- Zugangscodes ----------

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function generateCode(length = 8): string {
  return Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

/** Codes für Felder und bestätigte Teams vergeben (all = auch vorhandene ersetzen) */
export async function ensureCodes(tx: Tx, tournamentId: string, all: boolean) {
  const [courts, teams] = await Promise.all([
    tx.court.findMany({ where: { tournamentId, ...(all ? {} : { accessCode: null }) }, select: { id: true } }),
    tx.team.findMany({ where: { tournamentId, status: "CONFIRMED", ...(all ? {} : { accessCode: null }) }, select: { id: true } }),
  ]);
  for (const c of courts) await tx.court.update({ where: { id: c.id }, data: { accessCode: generateCode() } });
  for (const tm of teams) await tx.team.update({ where: { id: tm.id }, data: { accessCode: generateCode() } });
}

/** Ein Code und was man damit eintragen darf */
export async function findCode(code: string) {
  const clean = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(clean)) return null;
  const [court, team] = await Promise.all([
    db.court.findUnique({ where: { accessCode: clean }, select: { id: true, name: true, tournamentId: true } }),
    db.team.findUnique({ where: { accessCode: clean }, select: { id: true, name: true, tournamentId: true, status: true } }),
  ]);
  const tournamentId = court?.tournamentId ?? team?.tournamentId;
  if (!tournamentId) return null;
  const tr = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { resultEntryMode: true, resultCodeType: true } });
  if (tr.resultEntryMode !== "CODES") return null;
  if (court && tr.resultCodeType === "COURT") return { kind: "COURT" as const, id: court.id, name: court.name, tournamentId };
  if (team && team.status === "CONFIRMED" && tr.resultCodeType === "TEAM") return { kind: "TEAM" as const, id: team.id, name: team.name, tournamentId };
  return null;
}

// ---------- Bestätigungs-PINs ----------

const PIN_TRIES = 5;
const PIN_WINDOW = 15 * 60_000;

/** PINs beider Teams prüfen; je Team höchstens 5 Fehlversuche in 15 Minuten */
async function checkPins(tx: Tx, [idA, idB]: [string, string], pins: Pins, length: number): Promise<string | null> {
  const rows = await tx.team.findMany({ where: { id: { in: [idA, idB] } }, select: { id: true, name: true, resultPin: true } });
  const team = { a: rows.find((x) => x.id === idA)!, b: rows.find((x) => x.id === idB)! };
  const missing = [team.a, team.b].find((x) => pinOutdated(x.resultPin, length));
  if (missing) return R.pins.missing(missing.name);
  // ab hier ohne await, damit gleichzeitige Versuche die Sperre nicht umgehen
  const key = (id: string) => `pin:${id}`;
  if ([idA, idB].some((id) => isLimited(key(id), PIN_TRIES, PIN_WINDOW))) return R.pins.locked;
  const wrong = wrongPins(pins, { a: team.a.resultPin!, b: team.b.resultPin! });
  for (const s of wrong) recordHit(key(team[s].id), PIN_WINDOW);
  if (wrong.length) return R.pins.wrong(wrong.map((s) => team[s].name));
  clearHits(key(idA));
  clearHits(key(idB));
  return null;
}

/** Bestätigten Teams PINs geben, wenn sie fehlen oder die Länge nicht mehr stimmt (all = alle neu) */
export async function ensurePins(tournamentId: string, { all = false, tx = db }: { all?: boolean; tx?: Tx } = {}) {
  const tr = await tx.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: { confirmWithPin: true, pinLength: true, teams: { where: { status: "CONFIRMED" }, select: { id: true, resultPin: true } } },
  });
  if (!tr.confirmWithPin) return;
  const stale = tr.teams.filter((x) => all || pinOutdated(x.resultPin, tr.pinLength));
  const taken = new Set(tr.teams.flatMap((x) => (x.resultPin ? [x.resultPin] : [])));
  for (const x of stale) {
    const pin = newPin(tr.pinLength, taken, randomInt);
    taken.add(pin);
    // nur ersetzen, was wir gelesen haben: ein gleichzeitig vergebener PIN bleibt gültig
    await tx.team.updateMany({ where: { id: x.id, resultPin: x.resultPin }, data: { resultPin: pin } });
  }
}

/** Codes und PINs ergänzen, z. B. für Teams, die erst später bestätigt wurden */
export async function ensureEntryAccess(tournamentId: string) {
  const { resultEntryMode } = await db.tournament.findUniqueOrThrow({ where: { id: tournamentId }, select: { resultEntryMode: true } });
  if (resultEntryMode !== "CODES") return;
  await ensureCodes(db, tournamentId, false);
  await ensurePins(tournamentId);
}

/** PINs der bestätigten Teams, nur für die Turnierleitung */
export async function loadPins(tournamentId: string) {
  const teams = await db.team.findMany({ where: { tournamentId, status: "CONFIRMED" }, orderBy: { name: "asc" }, select: { id: true, name: true, resultPin: true } });
  return teams.map((x) => ({ id: x.id, name: x.name, pin: x.resultPin }));
}

// ---------- Anzeige ----------

export type MatchRow = {
  dbId: string;
  stageId: string;
  key: string;
  round: number;
  teamA: string | null;
  teamB: string | null;
  winner: "A" | "B" | null;
  /** gewonnene Sätze (bzw. Punkte bei Zeitspielen) und Satzergebnisse als Text */
  score: [number, number] | null;
  setDetail: string;
  number: number | null;
  slot: number | null;
  time: string | null; // "HH:mm" Ortszeit
  day: string | null; // "YYYY-MM-DD"
  courtId: string | null;
  court: string | null;
  title: string;
  a: string;
  b: string;
  teamsKnown: boolean;
  refereeId: string | null;
  referee: string | null;
  sets: SetInput[];
  result: string;
  finished: boolean;
  status: "SCHEDULED" | "LIVE" | "FINISHED";
  /** Live-Zählung (nur bei laufenden Spielen) */
  liveSets: LiveSet[] | null;
  enteredBy: string | null;
  enteredAt: string | null;
};

/** Spiele für Listen aufbereiten, sortiert nach Spielnummer (ungeplante zuletzt) */
export function matchRows(ctx: ResultsContext): MatchRow[] {
  const courtName = new Map(ctx.tr.courts.map((c) => [c.id, c.name]));
  const stageOrder = new Map(ctx.stages.map((s) => [s.id, s.order]));
  const rows = ctx.matches.map((m): MatchRow & { _sort: [number, number, number] } => {
    const id = matchId(m.stageId, m.key);
    const plan = ctx.plans.get(m.stageId);
    const pm = plan?.matches.find((x) => x.key === m.key);
    const teams = ctx.resolution.matchTeams.get(id) ?? [null, null];
    const side = (i: 0 | 1) => {
      if (teams[i]) return ctx.teamName.get(teams[i]!) ?? "?";
      const slot = plan?.slots.find((s) => s.key === (i === 0 ? pm?.slotA : pm?.slotB));
      return slot ? describeSource(slot.source, ctx.stages, ctx.plans, m.stageId) : "?";
    };
    const local = m.scheduledAt ? dateToLocalInput(m.scheduledAt) : null;
    const sets = ctx.sets(m);
    return {
      dbId: m.id,
      stageId: m.stageId,
      key: m.key,
      round: pm?.round ?? 0,
      teamA: teams[0],
      teamB: teams[1],
      winner: m.status === "FINISHED" ? (ctx.outcomes.get(id)?.winner ?? null) : null,
      score:
        m.status !== "FINISHED" || sets.length === 0
          ? null
          : ctx.formats.get(m.stageId)!.type === "TIMED"
            ? [sets[0].a, sets[0].b]
            : [sets.filter((x) => x.a > x.b).length, sets.filter((x) => x.b > x.a).length],
      setDetail: m.status === "FINISHED" && ctx.formats.get(m.stageId)!.type !== "TIMED" ? sets.map((x) => `${x.a}:${x.b}`).join(", ") : "",
      number: m.number,
      slot: m.timeSlot,
      time: local ? local.slice(11, 16) : null,
      day: local ? local.slice(0, 10) : null,
      courtId: m.courtId,
      court: m.courtId ? (courtName.get(m.courtId) ?? null) : null,
      title: matchTitle(m.stageId, m.key, ctx.stages, ctx.plans),
      a: side(0),
      b: side(1),
      teamsKnown: Boolean(teams[0] && teams[1]),
      refereeId: m.refereeTeamId,
      referee: m.refereeTeamId ? (ctx.teamName.get(m.refereeTeamId) ?? null) : null,
      sets,
      result: m.status === "FINISHED" ? formatResult(ctx.formats.get(m.stageId)!, sets) : "",
      finished: m.status === "FINISHED",
      status: m.status,
      liveSets: m.status === "LIVE" ? (parseLive(m.live)?.sets ?? null) : null,
      enteredBy: m.enteredBy,
      enteredAt: m.enteredAt ? formatDateTime(m.enteredAt) : null,
      _sort: [m.number ?? Infinity, stageOrder.get(m.stageId) ?? 0, pm?.round ?? 0],
    };
  });
  rows.sort((x, y) => x._sort[0] - y._sort[0] || x._sort[1] - y._sort[1] || x._sort[2] - y._sort[2]);
  return rows.map(({ _sort, ...r }) => (void _sort, r));
}

/** Spielmodus je Phase für das Eingabeformular */
export function stageFormats(ctx: ResultsContext): Record<string, { format: MatchFormat; knockout: boolean }> {
  return Object.fromEntries(ctx.stages.map((s) => [s.id, { format: ctx.formats.get(s.id)!, knockout: ctx.knockout.get(s.id) ?? false }]));
}

export type TableView = {
  key: string;
  stageId: string;
  groupIndex: number | null;
  title: string;
  complete: boolean;
  /** Schweizer System: spielfreie Teams je Runde */
  byes: { round: number; name: string }[];
  rows: (StandingRow & { name: string })[];
  unresolved: string[][];
  manual: string[][];
};
export type StageTablesView = { id: string; name: string; groups: TableView[]; ranking: TableView | null };

/** Gruppentabellen je Phase; Gesamtranking nur, wenn eine spätere Phase es verwendet */
export function standingsView(ctx: ResultsContext): StageTablesView[] {
  const name = (tid: string) => ctx.teamName.get(tid) ?? "?";
  // Gleichstände in Tabellenreihenfolge
  const view = (table: Table) => {
    const rank = new Map(table.rows.map((r) => [r.teamId, r.rank]));
    const sorted = (ties: string[][]) => ties.map((ids) => [...ids].sort((a, b) => rank.get(a)! - rank.get(b)!));
    return { rows: table.rows.map((r) => ({ ...r, name: name(r.teamId) })), unresolved: sorted(table.unresolvedTies), manual: sorted(table.manualTies) };
  };
  return ctx.stages.flatMap((s) => {
    if (!hasTable(s.def.type)) return [];
    const groups = tableGroups(s.def).map((g, gi): TableView => {
      const state = ctx.resolution.groups.get(`${s.id}:${gi}`)!;
      const rows = view(state.table);
      // Schweizer System: Gleichstände sind zwischen den Runden normal und erst am Ende zu klären
      if (s.def.type === "SWISS" && !state.complete) rows.unresolved = [];
      const byes = state.byes.map((b) => ({ round: b.round, name: name(b.teamId) }));
      return { key: `${s.id}:${gi}`, stageId: s.id, groupIndex: gi, title: g.name, complete: state.complete, byes, ...rows };
    });
    const used = ctx.stages.some((o) => entrantsOf(o.def).some((src) => src.type === "STAGE_RANK" && src.stageId === s.id));
    const ranking = used ? ctx.resolution.stageRankings.get(s.id) : undefined;
    return [
      {
        id: s.id,
        name: s.name,
        groups,
        ranking: ranking ? { key: s.id, stageId: s.id, groupIndex: null, title: s.name, complete: ranking.complete, byes: [], ...view(ranking.table) } : null,
      },
    ];
  });
}

// ---------- Endplatzierung ----------

export type FinalRow = { place: number | null; shared: boolean; teamId: string | null; name: string };
export type FinalView = { rows: FinalRow[]; complete: boolean; manual: boolean; differs: boolean; computed: FinalRow[] };

const overrideSchema = z.record(z.string(), z.number().int().min(1).max(999).nullable());

/** Berechnete (bzw. von der Leitung festgelegte) Endplatzierung für die Anzeige */
export function finalView(ctx: ResultsContext): FinalView {
  const name = (id: string) => ctx.teamName.get(id) ?? "?";
  const ranking = finalRanking(ctx.stages, ctx.plans, ctx.resolution, ctx.outcomes);
  const computed: FinalRow[] = ranking.blocks.flatMap((b) => [
    ...[...b.teams].sort((x, y) => name(x).localeCompare(name(y), "de")).map((id) => ({ place: b.place, shared: b.shared, teamId: id, name: name(id) })),
    ...Array.from({ length: b.open }, () => ({ place: b.place, shared: b.shared, teamId: null, name: "" })),
  ]);
  const parsed = overrideSchema.safeParse(ctx.tr.finalOverride);
  if (!ctx.tr.finalOverride || !parsed.success) return { rows: computed, complete: ranking.complete, manual: false, differs: false, computed };

  const override = parsed.data;
  const rows: FinalRow[] = ctx.tr.teams
    .map((x) => ({ teamId: x.id, name: x.name, place: override[x.id] ?? null }))
    .map((r, _, all) => ({ ...r, shared: r.place !== null && all.filter((o) => o.place === r.place).length > 1 }))
    .sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity) || a.name.localeCompare(b.name, "de"));
  const computedPlace = new Map(computed.filter((r) => r.teamId).map((r) => [r.teamId!, r.place]));
  const differs = ctx.tr.teams.some((x) => (override[x.id] ?? null) !== (computedPlace.get(x.id) ?? null));
  return { rows, complete: rows.every((r) => r.place !== null), manual: true, differs, computed };
}

// ---------- Live-Zählung ----------

export type LiveResponse = { error?: string; state?: LiveState };

/** Spiel als laufend markieren und Live-Zählung beginnen */
export async function startMatch(tournamentId: string, dbMatchId: string): Promise<LiveResponse> {
  const state = newLiveState();
  // gesperrt, damit die Teams nicht gleichzeitig durch ein neues Ergebnis oder neue Paarungen wechseln
  const error = await db.$transaction(async (tx) => {
    await lockResults(tx, tournamentId);
    const ctx = await loadResultsContext(tournamentId, tx);
    const m = ctx.matches.find((x) => x.id === dbMatchId);
    if (!m) return R.errors.invalid;
    const teams = ctx.resolution.matchTeams.get(matchId(m.stageId, m.key));
    if (!teams?.[0] || !teams[1]) return R.teamsUnknown;
    const updated = await tx.match.updateMany({
      where: { id: dbMatchId, status: "SCHEDULED" },
      data: { status: "LIVE", startedAt: new Date(), live: state },
    });
    return updated.count === 0 ? t.live.notStartable : null;
  });
  if (error) return { error };
  publishLive(tournamentId, { type: "score", matchId: dbMatchId, status: "LIVE", sets: state.sets, at: Date.now() });
  publishLive(tournamentId, { type: "refresh" });
  return { state };
}

/** Start zurücknehmen (versehentlich gestartet) */
export async function cancelMatchStart(tournamentId: string, dbMatchId: string): Promise<LiveResponse> {
  const updated = await db.match.updateMany({ where: { id: dbMatchId, status: "LIVE" }, data: { status: "SCHEDULED", startedAt: null, live: Prisma.DbNull } });
  if (updated.count === 0) return { error: t.live.notLive };
  publishLive(tournamentId, { type: "score", matchId: dbMatchId, status: "SCHEDULED", sets: [], at: Date.now() });
  publishLive(tournamentId, { type: "refresh" });
  return {};
}

/** Eine Zähl-Aktion (Punkt, neuer Satz, rückgängig) atomar anwenden */
export async function applyLive(tournamentId: string, dbMatchId: string, op: LiveOp): Promise<LiveResponse> {
  const res = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${dbMatchId} FOR UPDATE`;
    const m = await tx.match.findUnique({
      where: { id: dbMatchId },
      select: { status: true, live: true, stage: { select: { matchFormat: true, type: true, tournament: { select: { matchFormat: true, discipline: true } } } } },
    });
    if (!m || m.status !== "LIVE") return { error: t.live.notLive };
    const tr = m.stage.tournament;
    const format =
      (m.stage.matchFormat && matchFormatSchema.safeParse(m.stage.matchFormat).data) ||
      (matchFormatSchema.safeParse(tr.matchFormat).data ?? defaultMatchFormat(tr.discipline));
    const current = parseLive(m.live) ?? newLiveState();
    const next = applyLiveOp(current, op, maxSetCount(format, !hasTable(m.stage.type)));
    if (next !== current) await tx.match.update({ where: { id: dbMatchId }, data: { live: next } });
    return { state: next };
  });
  if (res.state) publishLive(tournamentId, { type: "score", matchId: dbMatchId, status: "LIVE", sets: res.state.sets, at: Date.now() });
  return res;
}
