"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { mailConfigured, sendMail } from "@/lib/mail";
import { appOrigin } from "@/lib/print";
import { formatDateTime } from "@/lib/format";
import { usesPin } from "@/lib/teamMailTexts";
import { ensurePins } from "@/lib/results";
import { buildBroadcastMail, sendBroadcast } from "@/lib/teamMail";
import { t } from "@/i18n/de";
import { paymentReference } from "@/lib/payment";
import { paymentMailParts } from "@/lib/paymentMail";

const T = t.messages;

const inputSchema = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(10000),
  audience: z.array(z.enum(["CONFIRMED", "PENDING", "WAITLIST"])).min(1),
  withLink: z.boolean(),
  onlyUnpaid: z.boolean().default(false),
  withPayment: z.boolean().default(false),
});
export type MessageInput = z.input<typeof inputSchema>;
type Result = { error?: string; ok?: string };

async function context(tournamentId: string) {
  const { user } = await requireTournamentAccess(tournamentId);
  const tr = await withPaymentAccount(await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: {
      name: true,
      slug: true,
      startsAt: true,
      location: true,
      organizerEmail: true,
      entryFeeCents: true, paymentMode: true,
      paymentOwnAccount: true, paymentHolder: true,
      paymentIban: true,
      paymentBic: true,
      paymentNote: true,
      resultEntryMode: true, confirmWithPin: true, pinLength: true,
    },
  }));
  return { user, tr, replyTo: tr.organizerEmail ?? user.email };
}

function parse(input: MessageInput) {
  const parsed = inputSchema.safeParse(input);
  if (parsed.success) return { data: parsed.data };
  const path = parsed.error.issues[0]?.path[0];
  return { error: path === "audience" ? T.noRecipients : T.empty };
}

/** {pin} geht nur, wenn PINs aktiv sind, und nur an bestätigte Teams (andere haben keinen) */
function pinError(data: z.output<typeof inputSchema>, tr: { resultEntryMode: string; confirmWithPin: boolean }) {
  if (!usesPin(data.subject, data.body)) return null;
  if (!tr.confirmWithPin || tr.resultEntryMode !== "CODES") return T.pinOff;
  return data.audience.some((a) => a !== "CONFIRMED") ? T.pinOnlyConfirmed : null;
}

/** Testmail an das eigene Konto, mit Beispieldaten des ersten passenden Teams */
export async function sendTestMessageAction(tournamentId: string, input: MessageInput): Promise<Result> {
  const { user, tr, replyTo } = await context(tournamentId);
  if (!(await mailConfigured())) return { error: T.mailOff };
  const p = parse(input);
  if (!p.data) return { error: p.error };
  const pinProblem = pinError(p.data, tr);
  if (pinProblem) return { error: pinProblem };
  const sample = await db.team.findFirst({
    where: { tournamentId, status: { in: p.data.audience }, contactEmail: { not: null }, ...(p.data.onlyUnpaid ? { paidAt: null } : {}) },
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
    verwendungszweck: paymentReference(tr.slug, sample?.name ?? t.teamMail.example.team),
    pin: T.examplePin(tr.pinLength), // nie der echte PIN eines Teams
  };
  const pay = p.data.withPayment ? await paymentMailParts(tr, tr.slug, vars.team, { url: `${await appOrigin()}/t/${tr.slug}`, until: null }) : null;
  const mail = buildBroadcastMail(p.data, vars, tr, await appOrigin(), pay);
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
  const { user, tr, replyTo } = await context(tournamentId);
  if (!(await mailConfigured())) return { error: T.mailOff };
  const p = parse(input);
  if (!p.data) return { error: p.error };
  const pinProblem = pinError(p.data, tr);
  if (pinProblem) return { error: pinProblem };
  if (usesPin(p.data.subject, p.data.body)) await ensurePins(tournamentId);

  // Schutz gegen versehentliches Mehrfach-Senden und Missbrauch: höchstens 10 Rundmails je Stunde und Turnier
  const lastHour = await db.tournamentMessage.count({ where: { tournamentId, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (lastHour >= 10) return { error: T.tooMany };

  const teams = await db.team.findMany({
    where: { tournamentId, status: { in: p.data.audience }, contactEmail: { not: null }, ...(p.data.onlyUnpaid ? { paidAt: null } : {}) },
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
  const opts = { withLink: p.data.withLink, withPayment: p.data.withPayment };
  after(() => sendBroadcast(msg.id, ids, opts, replyTo, origin));
  revalidatePath(`/dashboard/t/${tournamentId}/messages`);
  return { ok: T.sending(teams.length) };
}
