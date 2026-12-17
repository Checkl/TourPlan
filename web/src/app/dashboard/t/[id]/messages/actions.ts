"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { mailConfigured, sendMail } from "@/lib/mail";
import { appOrigin } from "@/lib/print";
import { formatDateTime } from "@/lib/format";
import { buildBroadcastMail, sendBroadcast } from "@/lib/teamMail";
import { t } from "@/i18n/de";

const T = t.messages;

const inputSchema = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(10000),
  audience: z.array(z.enum(["CONFIRMED", "PENDING", "WAITLIST"])).min(1),
  withLink: z.boolean(),
});
export type MessageInput = z.input<typeof inputSchema>;
type Result = { error?: string; ok?: string };

async function context(tournamentId: string) {
  const { user } = await requireTournamentAccess(tournamentId);
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: { name: true, slug: true, startsAt: true, location: true, organizerEmail: true },
  });
  return { user, tr, replyTo: tr.organizerEmail ?? user.email };
}

function parse(input: MessageInput) {
  const parsed = inputSchema.safeParse(input);
  if (parsed.success) return { data: parsed.data };
  const path = parsed.error.issues[0]?.path[0];
  return { error: path === "audience" ? T.noRecipients : T.empty };
}

/** Testmail an das eigene Konto, mit Beispieldaten des ersten passenden Teams */
export async function sendTestMessageAction(tournamentId: string, input: MessageInput): Promise<Result> {
  const { user, tr, replyTo } = await context(tournamentId);
  if (!mailConfigured()) return { error: T.mailOff };
  const p = parse(input);
  if (!p.data) return { error: p.error };
  const sample = await db.team.findFirst({
    where: { tournamentId, status: { in: p.data.audience }, contactEmail: { not: null } },
    orderBy: { registeredAt: "asc" },
    select: { name: true, contactName: true },
  });
  const vars = {
    name: sample?.contactName || sample?.name || t.teamMail.example.name,
    team: sample?.name ?? t.teamMail.example.team,
    turnier: tr.name,
    platz: "",
    datum: tr.startsAt ? formatDateTime(tr.startsAt) : "",
    ort: tr.location ?? "",
  };
  const mail = buildBroadcastMail(p.data, vars, tr, await appOrigin());
  try {
    await sendMail({ to: user.email, replyTo, ...mail, subject: T.testPrefix + mail.subject });
    return { ok: T.testSent(user.email) };
  } catch (e) {
    console.error("Testmail fehlgeschlagen", e);
    return { error: T.testFailed };
  }
}

/** Nachricht an alle ausgewählten Teams mit E-Mail-Adresse schicken */
export async function sendMessageAction(tournamentId: string, input: MessageInput): Promise<Result> {
  const { user, replyTo } = await context(tournamentId);
  if (!mailConfigured()) return { error: T.mailOff };
  const p = parse(input);
  if (!p.data) return { error: p.error };

  // Schutz gegen versehentliches Mehrfach-Senden und Missbrauch: höchstens 10 Rundmails je Stunde und Turnier
  const lastHour = await db.tournamentMessage.count({ where: { tournamentId, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (lastHour >= 10) return { error: T.tooMany };

  const teams = await db.team.findMany({
    where: { tournamentId, status: { in: p.data.audience }, contactEmail: { not: null } },
    select: { id: true },
  });
  if (teams.length === 0) return { error: T.noRecipients };

  const msg = await db.tournamentMessage.create({
    data: {
      tournamentId,
      subject: p.data.subject,
      body: p.data.body,
      audience: p.data.audience,
      sentById: user.id,
      recipients: teams.length,
    },
  });
  const origin = await appOrigin();
  const ids = teams.map((x) => x.id);
  after(() => sendBroadcast(msg.id, ids, p.data.withLink, replyTo, origin));
  revalidatePath(`/dashboard/t/${tournamentId}/messages`);
  return { ok: T.sending(teams.length) };
}
