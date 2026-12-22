import "server-only";
import type { Payment, PaymentProvider } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { RESERVATION_MINUTES, holdsSlot, statusAfterPayment } from "@/lib/domain/registration";
import { onlineActive } from "@/lib/payment";
import { sendOrganizerNotice, sendTeamMail } from "@/lib/teamMail";
import { payPath } from "./link";
import { availableProviders, paymentOrigin, providerAdapter } from "./providers";
import type { RemotePayment } from "./types";

// Ablauf der Online-Zahlung: Reservierung → Checkout beim Anbieter → Bestätigung.
// Als bezahlt gilt nur, was der Anbieter auf direkte Nachfrage bestätigt – nie die Rückleitung im Browser.

/** So lange darf das Anlegen eines Checkouts dauern, bevor er als gescheitert gilt */
const CREATING_MS = 60_000;
/** Bezahlseite nur wiederverwenden, solange sie sicher noch gültig ist (SumUp: 30 Minuten) */
const REUSE_MS = 25 * 60_000;

type PaymentState = "OPEN" | "PROCESSING" | "FAILED" | "PAID" | "CLOSED";

const minutes = (n: number) => new Date(Date.now() + n * 60_000);

/** Geldeingang verbuchen; mehrfaches Aufrufen ist unschädlich */
async function settle(payment: Payment, remote: RemotePayment): Promise<PaymentState> {
  if (remote.amountCents !== payment.amountCents || remote.currency !== "EUR") {
    console.error(`Zahlung ${payment.id}: Betrag beim Anbieter weicht ab, bitte von Hand prüfen`);
    return "OPEN";
  }
  const result = await db.$transaction(async (tx) => {
    // gleiche Sperre wie bei der Anmeldung, damit Plätze nicht doppelt vergeben werden
    await tx.$queryRaw`SELECT id FROM "Tournament" WHERE id = ${payment.tournamentId} FOR UPDATE`;
    const now = new Date();
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: { not: "PAID" } },
      data: { status: "PAID", paidAt: now, transactionCode: remote.transactionCode },
    });
    if (claimed.count === 0) return null;
    const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id }, select: { teamId: true } });
    const team = current.teamId ? await tx.team.findUnique({ where: { id: current.teamId } }) : null;
    if (!team || team.paidAt) return null; // ohne Team oder doppelt bezahlt: erscheint in der Teamliste unter „Zahlungen prüfen“
    const tr = await tx.tournament.findUniqueOrThrow({
      where: { id: payment.tournamentId },
      select: { maxTeams: true, teams: { where: { id: { not: team.id } }, select: { status: true, reservedUntil: true } } },
    });
    const status = statusAfterPayment(team, tr.maxTeams, tr.teams.filter((x) => holdsSlot(x, now)).length, now);
    await tx.team.update({ where: { id: team.id }, data: { paidAt: now, status, reservedUntil: null, reservedByOrganizer: false } });
    return { teamId: team.id, status, isNew: !!team.reservedUntil && !team.reservedByOrganizer };
  });
  if (result) {
    const origin = paymentOrigin();
    await sendTeamMail(result.teamId, result.status === "WAITLIST" ? "waitlist" : "paymentReceived", origin);
    if (result.isNew || result.status === "WAITLIST") await sendOrganizerNotice(result.teamId, origin);
  }
  return "PAID";
}

async function apply(payment: Payment, remote: RemotePayment | { state: "EXPIRED" }): Promise<PaymentState> {
  if (remote.state === "PAID") return settle(payment, remote);
  if (remote.state === "EXPIRED") {
    await db.payment.updateMany({ where: { id: payment.id, status: "OPEN" }, data: { status: "CLOSED" } });
    return "CLOSED";
  }
  // APPROVED kommt hier nur an, wenn nicht eingezogen werden soll: für uns weiter offen
  return remote.state === "APPROVED" ? "OPEN" : remote.state;
}

/**
 * Freigegebene Zahlung einziehen – nur, solange der Platz noch für das Team gehalten wird.
 * Sonst wird der Vorgang geschlossen, ohne dass Geld fließt.
 */
async function captureApproved(payment: Payment): Promise<PaymentState> {
  const adapter = providerAdapter(payment.provider);
  const team = payment.teamId ? await db.team.findUnique({ where: { id: payment.teamId } }) : null;
  const current = await db.payment.findUnique({ where: { id: payment.id }, select: { status: true } });
  if (!adapter.capture || !team || !canPay(team) || current?.status !== "OPEN") return apply(payment, { state: "EXPIRED" });
  const remote = await adapter.capture(payment.providerId!, payment.id);
  const state = await apply(payment, remote);
  // abgelehnter Einzug: nicht automatisch wiederholen, das Team startet selbst einen neuen Versuch
  if (state === "FAILED") await apply(payment, { state: "EXPIRED" });
  return state;
}

/** Status beim Anbieter abfragen und übernehmen; freigegebene Zahlungen werden dabei eingezogen */
async function refresh(payment: Payment): Promise<PaymentState> {
  if (payment.status === "PAID") return "PAID";
  if (!payment.providerId) return "OPEN";
  const remote = await providerAdapter(payment.provider).fetch(payment.providerId);
  return remote.state === "APPROVED" ? captureApproved(payment) : apply(payment, remote);
}

/** Vorgang beim Anbieter schließen; „OPEN“ heißt: läuft gerade noch, später erneut versuchen */
async function close(payment: Payment): Promise<PaymentState> {
  if (!payment.providerId) {
    if (Date.now() - payment.createdAt.getTime() < CREATING_MS) return "OPEN";
    return apply(payment, { state: "EXPIRED" });
  }
  const remote = await providerAdapter(payment.provider).cancel(payment.providerId);
  // ein gescheiterter Versuch, der sich nicht mehr schließen lässt, ist beendet
  return apply(payment, remote.state === "FAILED" ? { state: "EXPIRED" } : remote);
}

/** Alle offenen Vorgänge eines Teams schließen */
export async function closeOpenPayments(teamId: string): Promise<"OPEN" | "PAID" | "CLOSED"> {
  let result: "OPEN" | "PAID" | "CLOSED" = "CLOSED";
  for (const p of await db.payment.findMany({ where: { teamId, status: "OPEN" } })) {
    const state = await close(p);
    if (state === "PAID") result = "PAID";
    else if (state !== "CLOSED" && result !== "PAID") result = "OPEN";
  }
  return result;
}

/** Wie closeOpenPayments, aber ohne Fehler nach außen (z. B. wenn der Anbieter nicht erreichbar ist) */
export async function tryCloseOpenPayments(teamId: string) {
  try {
    return await closeOpenPayments(teamId);
  } catch (e) {
    console.error("Offene Zahlung konnte nicht geschlossen werden", e);
    return "OPEN" as const;
  }
}

/** Meldung des Anbieters: der Inhalt ist nicht vertrauenswürdig, deshalb nur nachfragen */
export async function handleProviderEvent(provider: PaymentProvider, providerId: string): Promise<void> {
  const payment = await db.payment.findUnique({ where: { provider_providerId: { provider, providerId } } });
  if (payment) await refresh(payment);
}

const teamForPayment = (token: string) => db.team.findUnique({ where: { payToken: token }, include: { tournament: true } });

/** Darf dieses Team gerade online bezahlen? */
export function canPay(team: { paidAt: Date | null; status: string; reservedUntil: Date | null }, now = new Date()): boolean {
  return !team.paidAt && (team.reservedUntil ? team.reservedUntil > now : team.status === "CONFIRMED");
}

export type StartError = "expired" | "paid" | "busy" | "unavailable";

/** Bezahlvorgang starten oder den laufenden wiederverwenden; gibt die Adresse der Bezahlseite zurück */
export async function startPayment(token: string, provider: PaymentProvider): Promise<{ url: string } | { error: StartError }> {
  const team = await teamForPayment(token);
  if (!team) return { error: "expired" };
  if (team.paidAt) return { error: "paid" };
  if (!canPay(team)) return { error: "expired" };
  const tr = team.tournament;
  if (!onlineActive(tr) || !availableProviders().includes(provider)) return { error: "unavailable" };
  const amountCents = tr.entryFeeCents;

  try {
    // laufenden Vorgang weiterverwenden, sonst vor einem neuen schließen – so kann nicht doppelt bezahlt werden
    for (const p of await db.payment.findMany({ where: { teamId: team.id, status: "OPEN" }, orderBy: { createdAt: "desc" } })) {
      const fresh = p.provider === provider && p.amountCents === amountCents && Date.now() - p.createdAt.getTime() < REUSE_MS;
      if (fresh && p.checkoutUrl) {
        const state = await refresh(p);
        if (state === "PAID") return { error: "paid" };
        if (state === "OPEN") return { url: p.checkoutUrl };
        if (state === "PROCESSING") return { error: "busy" };
        if (state === "CLOSED") continue;
      }
      const state = await close(p);
      if (state === "PAID") return { error: "paid" };
      if (state !== "CLOSED") return { error: "busy" };
    }

    // Zeile unter Sperre anlegen: bei zwei gleichzeitigen Klicks gewinnt einer
    const payment = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Team" WHERE id = ${team.id} FOR UPDATE`;
      const now = await tx.team.findUnique({ where: { id: team.id } });
      if (!now || !canPay(now) || (await tx.payment.count({ where: { teamId: team.id, status: "OPEN" } })) > 0) return null;
      return tx.payment.create({ data: { tournamentId: tr.id, teamId: team.id, teamName: team.name, provider, amountCents } });
    });
    if (!payment) return { error: "busy" };

    const origin = paymentOrigin();
    const latest = minutes(RESERVATION_MINUTES);
    try {
      const checkout = await providerAdapter(provider).create({
        reference: payment.id,
        amountCents,
        description: `Startgeld ${tr.name}: ${team.name}`.slice(0, 200),
        returnUrl: `${origin}${payPath(tr.slug, token)}?zurueck=1`,
        cancelUrl: `${origin}${payPath(tr.slug, token)}`,
        webhookUrl: origin.startsWith("https://") ? `${origin}/api/payments/${provider.toLowerCase()}` : null,
        validUntil: team.reservedUntil && team.reservedUntil < latest ? team.reservedUntil : latest,
      });
      await db.payment.update({ where: { id: payment.id }, data: checkout });
      return { url: checkout.checkoutUrl };
    } catch (e) {
      await db.payment.update({ where: { id: payment.id }, data: { status: "CLOSED" } });
      throw e;
    }
  } catch (e) {
    console.error("Online-Zahlung konnte nicht gestartet werden", e);
    return { error: "unavailable" };
  }
}

/** Für die Zahlungsseite: offene Vorgänge abfragen und den aktuellen Stand melden */
export async function checkPayment(token: string): Promise<"NONE" | "OPEN" | "PROCESSING" | "FAILED" | "PAID" | "GONE"> {
  const team = await db.team.findUnique({ where: { payToken: token }, select: { id: true, paidAt: true } });
  if (!team) return "GONE";
  if (team.paidAt) return "PAID";
  let result: "NONE" | "OPEN" | "PROCESSING" | "FAILED" = "NONE";
  for (const p of await db.payment.findMany({ where: { teamId: team.id, status: "OPEN" } })) {
    try {
      const state = await refresh(p);
      if (state === "PAID") return "PAID";
      if (state !== "CLOSED") result = state;
    } catch (e) {
      console.error("Zahlungsstatus konnte nicht abgefragt werden", e);
      result = "OPEN";
    }
  }
  return result;
}

/**
 * Abgelaufene Reservierungen freigeben: selbst angemeldete Teams werden gelöscht, von der Leitung
 * bestätigte kommen (zurück) auf die Warteliste. Vorher wird der Vorgang beim Anbieter geschlossen.
 */
export async function releaseExpired(tournamentId?: string): Promise<void> {
  const teams = await db.team.findMany({
    where: { reservedUntil: { lt: new Date() }, paidAt: null, ...(tournamentId ? { tournamentId } : {}) },
    select: { id: true, reservedByOrganizer: true },
  });
  for (const team of teams) {
    if ((await tryCloseOpenPayments(team.id)) !== "CLOSED") continue; // bezahlt oder noch in Arbeit
    const where = { id: team.id, reservedUntil: { lt: new Date() }, paidAt: null };
    if (team.reservedByOrganizer) {
      await db.team.updateMany({ where, data: { status: "WAITLIST", reservedUntil: null, reservedByOrganizer: false, seed: null } });
    } else await db.team.deleteMany({ where });
  }
}

/** Regelmäßige Prüfung, falls eine Meldung des Anbieters verloren ging oder niemand die Seite aufruft */
export async function sweepPayments(): Promise<void> {
  // alte Vorgänge ohne laufende Reservierung (z. B. bestätigte Teams, die die Bezahlseite verlassen haben)
  const stale = await db.payment.findMany({ where: { status: "OPEN", createdAt: { lt: minutes(-2) } }, take: 100 });
  for (const p of stale) {
    try {
      const old = Date.now() - p.createdAt.getTime() > (RESERVATION_MINUTES + 5) * 60_000;
      await (old || !p.providerId ? close(p) : refresh(p));
    } catch (e) {
      console.error("Zahlungsprüfung fehlgeschlagen", e);
    }
  }
  await releaseExpired();
}
