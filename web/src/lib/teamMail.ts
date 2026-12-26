import "server-only";
import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { mailConfigured, mailLayout, sendMail } from "@/lib/mail";
import { t } from "@/i18n/de";
import { paymentMailParts } from "@/lib/paymentMail";
import { formatEuro, paymentReference } from "@/lib/payment";
import { ensurePayToken, payPath } from "@/lib/payments/link";
import { occupiedSlots } from "@/lib/domain/registration";
import { fillPlaceholders, parseMailTexts, resolveMailText, toParagraphs, type MailKind } from "@/lib/teamMailTexts";

// Mails rund um die Team-Anmeldung. Alle Funktionen werfen nie: Fehler landen nur im Log,
// damit eine Anmeldung oder Statusänderung nie am Mailversand scheitert.

const M = t.teamMail;
type Kind = "received" | "confirmed" | "waitlist" | "paymentDue" | "paymentReceived";

async function load(teamId: string) {
  return db.team.findUnique({
    where: { id: teamId },
    select: {
      id: true,
      name: true,
      contactName: true,
      contactEmail: true,
      status: true,
      registeredAt: true,
      paidAt: true,
      reservedUntil: true,
      payments: { where: { status: "PAID", refundedAt: null }, orderBy: { paidAt: "desc" }, take: 1 },
      tournament: {
        select: {
          id: true,
          name: true,
          slug: true,
          startsAt: true,
          location: true,
          organizerEmail: true,
          teamMailsEnabled: true,
          teamMailTexts: true,
          entryFeeCents: true,
          paymentMode: true,
          paymentOwnAccount: true, paymentHolder: true,
          paymentIban: true,
          paymentBic: true,
          paymentNote: true,
          members: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } },
        },
      },
    },
  });
}

/** Zahlungslink des Teams, wenn das Turnier Online-Zahlung nutzt */
async function onlineLink(tr: { slug: string; paymentMode: string }, team: { id: string; reservedUntil: Date | null }, origin: string) {
  return tr.paymentMode === "ONLINE" ? { url: `${origin}${payPath(tr.slug, await ensurePayToken(team.id))}`, until: team.reservedUntil } : null;
}

/** Kasten „Startgeld bezahlt“ nach einer Online-Zahlung */
function paidOnlineParts(p?: { amountCents: number; provider: keyof typeof t.onlinePayment.provider; transactionCode: string | null }) {
  if (!p) return null;
  const O = t.onlinePayment;
  const title = O.mail.paidTitle(formatEuro(p.amountCents));
  const line = O.mail.paidLine(O.provider[p.provider], p.transactionCode);
  return { box: { title, lines: [line] }, text: [title, line], attachments: [] };
}

/** Mail an die Ansprechperson des Teams: Anmeldung eingegangen, bestätigt oder auf die Warteliste gesetzt */
export async function sendTeamMail(teamId: string, kind: Kind, origin: string): Promise<void> {
  if (!(await mailConfigured())) return;
  try {
    const team = await load(teamId);
    if (!team?.contactEmail || !team.tournament.teamMailsEnabled) return;
    const tr = await withPaymentAccount(team.tournament);

    const mailKind: MailKind =
      kind === "received"
        ? team.status === "CONFIRMED"
          ? "receivedConfirmed"
          : team.status === "PENDING"
            ? "receivedPending"
            : "receivedWaitlist"
        : kind;
    const pos =
      team.status === "WAITLIST"
        ? await db.team.count({ where: { tournamentId: tr.id, status: "WAITLIST", registeredAt: { lte: team.registeredAt } } })
        : 0;
    const vars = {
      name: team.contactName || team.name,
      team: team.name,
      turnier: tr.name,
      platz: pos ? String(pos) : "",
      datum: tr.startsAt ? formatDateTime(tr.startsAt) : "",
      ort: tr.location ?? "",
    };
    const text = resolveMailText(parseMailTexts(tr.teamMailTexts), mailKind);
    const subject = fillPlaceholders(text.subject, vars).replace(/\s+/g, " ").trim();
    const facts = [tr.startsAt ? M.when(vars.datum) : null, tr.location ? M.where(tr.location) : null].filter((x): x is string => !!x);
    const body = toParagraphs(fillPlaceholders(text.body, vars));
    const paragraphs = [...body, ...facts];
    const footer = tr.organizerEmail ? M.footerReply : M.footer;
    const url = `${origin}/t/${tr.slug}`;
    // Zahlungsinfos nur, wenn der Platz sicher ist und noch nicht bezahlt wurde
    const pay =
      !team.paidAt && (mailKind === "receivedConfirmed" || mailKind === "confirmed" || mailKind === "paymentDue")
        ? await paymentMailParts(tr, tr.slug, team.name, await onlineLink(tr, team, origin))
        : paidOnlineParts(team.paidAt ? team.payments[0] : undefined);
    await sendMail({
      to: team.contactEmail,
      subject,
      text: [body.join("\n\n"), "", ...facts, ...(pay ? ["", ...pay.text] : []), "", `${M.button}: ${url}`, "", footer].join("\n"),
      html: mailLayout({ title: tr.name, paragraphs, box: pay?.box, button: { label: M.button, url }, footer }),
      replyTo: tr.organizerEmail ?? undefined,
      attachments: pay?.attachments,
    });
  } catch (e) {
    console.error("Team-Mail fehlgeschlagen", e);
  }
}

/** Mail an die Turnierleitung: neue Anmeldung über das Formular */
export async function sendOrganizerNotice(teamId: string, origin: string): Promise<void> {
  if (!(await mailConfigured())) return;
  try {
    const team = await load(teamId);
    if (!team) return;
    const tr = team.tournament;
    const to = tr.organizerEmail ?? tr.members[0]?.user.email;
    if (!to) return;
    const occupied = occupiedSlots(await db.team.findMany({ where: { tournamentId: tr.id }, select: { status: true, reservedUntil: true } }));
    const paragraphs = [
      M.notice.body(team.name, tr.name),
      M.notice.contact([team.contactName, team.contactEmail].filter(Boolean).join(", ")),
      M.notice.status(t.teams.status[team.status]),
      M.notice.count(occupied),
    ];
    const url = `${origin}/dashboard/t/${tr.id}/teams`;
    await sendMail({
      to,
      subject: M.notice.subject(team.name, tr.name),
      text: [...paragraphs, "", `${M.notice.button}: ${url}`].join("\n"),
      html: mailLayout({ title: M.notice.title, paragraphs, button: { label: M.notice.button, url }, footer: M.notice.footer }),
      replyTo: team.contactEmail ?? undefined,
    });
  } catch (e) {
    console.error("Benachrichtigung an die Turnierleitung fehlgeschlagen", e);
  }
}

export type BroadcastVars = { name: string; team: string; turnier: string; platz: string; datum: string; ort: string; verwendungszweck: string; pin?: string; mitspieler?: string };

/** Empfänger einer Rundmail: Ansprechperson eines Teams oder einzeln angemeldete Person */
type Recipient = { email: string; vars: Pick<BroadcastVars, "name" | "team" | "pin" | "mitspieler">; payName: string; unpaid: boolean; link: () => ReturnType<typeof onlineLink> };

/** Eine Rundmail bauen (auch für die Testmail) */
export function buildBroadcastMail(
  msg: { subject: string; body: string; withLink: boolean },
  vars: BroadcastVars,
  tr: { name: string; slug: string },
  origin: string,
  pay?: Awaited<ReturnType<typeof paymentMailParts>>,
) {
  const subject = fillPlaceholders(msg.subject, vars).replace(/\s+/g, " ").trim();
  const paragraphs = toParagraphs(fillPlaceholders(msg.body, vars));
  const url = `${origin}/t/${tr.slug}`;
  const footer = t.messages.footer(tr.name);
  return {
    subject,
    text: [paragraphs.join("\n\n"), ...(pay ? ["", ...pay.text] : []), ...(msg.withLink ? ["", `${M.button}: ${url}`] : []), "", footer].join("\n"),
    html: mailLayout({ title: tr.name, paragraphs, box: pay?.box, button: msg.withLink ? { label: M.button, url } : undefined, footer }),
    attachments: pay?.attachments,
  };
}

async function teamRecipients(ids: string[], tr: { slug: string; paymentMode: string }, origin: string): Promise<Recipient[]> {
  const teams = await db.team.findMany({ where: { id: { in: ids }, contactEmail: { not: null } }, select: { id: true, name: true, status: true, contactName: true, contactEmail: true, paidAt: true, reservedUntil: true, resultPin: true } });
  return teams.map((team) => ({
    email: team.contactEmail!,
    vars: { name: team.contactName || team.name, team: team.name, pin: team.resultPin ?? undefined },
    payName: team.name,
    unpaid: !team.paidAt,
    // Zahlungslink nur für Teams mit (reserviertem) Platz
    link: async () => (team.status === "CONFIRMED" || team.reservedUntil ? onlineLink(tr, team, origin) : null),
  }));
}

async function playerRecipients(ids: string[]): Promise<Recipient[]> {
  const players = await db.player.findMany({
    where: { id: { in: ids }, email: { not: null } },
    select: { id: true, name: true, email: true, paidAt: true, team: { select: { name: true, resultPin: true, players: { orderBy: { name: "asc" }, select: { id: true, name: true } } } } },
  });
  return players.map((x) => ({
    email: x.email!,
    vars: {
      name: x.name,
      team: x.team?.name ?? t.messages.noTeam,
      mitspieler: x.team?.players.filter((y) => y.id !== x.id).map((y) => y.name).join(", ") || "–",
      pin: x.team?.resultPin ?? "–",
    },
    payName: x.name,
    unpaid: !x.paidAt,
    link: async () => null,
  }));
}

/** Rundmail an alle Empfänger verschicken (nacheinander) und Zähler im Verlauf mitschreiben */
export async function sendBroadcast(
  messageId: string,
  ids: string[],
  opts: { withLink: boolean; withPayment: boolean; players: boolean },
  replyTo: string,
  origin: string,
): Promise<void> {
  const msg = await db.tournamentMessage.findUnique({
    where: { id: messageId },
    select: {
      subject: true,
      body: true,
      tournament: {
        select: {
          name: true,
          slug: true,
          startsAt: true,
          location: true,
          entryFeeCents: true,
          paymentMode: true,
          paymentOwnAccount: true, paymentHolder: true,
          paymentIban: true,
          paymentBic: true,
          paymentNote: true,
        },
      },
    },
  });
  if (!msg) return;
  const tr = await withPaymentAccount(msg.tournament);
  const recipients = opts.players ? await playerRecipients(ids) : await teamRecipients(ids, tr, origin);
  let sent = 0;
  let failed = 0;
  for (const [i, to] of recipients.entries()) {
    const vars = {
      ...to.vars,
      turnier: tr.name,
      platz: "",
      datum: tr.startsAt ? formatDateTime(tr.startsAt) : "",
      ort: tr.location ?? "",
      verwendungszweck: paymentReference(tr.slug, to.payName),
    };
    try {
      const pay = opts.withPayment && to.unpaid ? await paymentMailParts(tr, tr.slug, to.payName, await to.link()) : null;
      await sendMail({ to: to.email, replyTo, ...buildBroadcastMail({ ...msg, withLink: opts.withLink }, vars, tr, origin, pay) });
      sent++;
    } catch (e) {
      failed++;
      console.error("Rundmail an einen Empfänger fehlgeschlagen", e);
    }
    // Fortschritt gelegentlich speichern, damit die Seite ihn anzeigen kann
    if (i % 10 === 9) await db.tournamentMessage.update({ where: { id: messageId }, data: { sent, failed } });
  }
  await db.tournamentMessage.update({ where: { id: messageId }, data: { sent, failed } });
}
