import "server-only";
import { withPaymentAccount } from "@/lib/appSettings";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { mailConfigured, mailLayout, sendMail } from "@/lib/mail";
import { paymentMailParts } from "@/lib/paymentMail";
import { t } from "@/i18n/de";

// Mails an einzeln angemeldete Spieler:innen. Wie bei den Team-Mails: werfen nie, Fehler landen nur im Log.

const M = t.players.mail;

async function load(playerId: string) {
  return db.player.findUnique({
    where: { id: playerId },
    include: { tournament: { include: { members: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } } } } },
  });
}

/** Anmeldung eingegangen (received) oder Status von der Leitung geändert */
export async function sendPlayerMail(playerId: string, kind: "received" | "changed", origin: string): Promise<void> {
  if (!(await mailConfigured())) return;
  try {
    const player = await load(playerId);
    if (!player?.email || !player.tournament.teamMailsEnabled) return;
    const tr = await withPaymentAccount(player.tournament);
    const pos =
      player.status === "WAITLIST" ? await db.player.count({ where: { tournamentId: tr.id, status: "WAITLIST", registeredAt: { lte: player.registeredAt } } }) : 0;
    const text: { subject: (tr: string) => string; body: (tr: string, pos: number) => string } = kind === "changed" && player.status === "CONFIRMED" ? M.promoted : M.status[player.status];
    const facts = [tr.startsAt ? t.teamMail.when(formatDateTime(tr.startsAt)) : null, tr.location ? t.teamMail.where(tr.location) : null].filter((x): x is string => !!x);
    const body = [M.hello(player.name), text.body(tr.name, pos), ...(player.status === "CONFIRMED" ? [M.drawHint] : [])];
    const footer = tr.organizerEmail ? t.teamMail.footerReply : M.footer;
    const url = `${origin}/t/${tr.slug}`;
    const pay = player.status === "CONFIRMED" && !player.paidAt ? await paymentMailParts(tr, tr.slug, player.name) : null;
    await sendMail({
      to: player.email,
      subject: text.subject(tr.name),
      text: [body.join("\n\n"), "", ...facts, ...(pay ? ["", ...pay.text] : []), "", `${t.teamMail.button}: ${url}`, "", footer].join("\n"),
      html: mailLayout({ title: tr.name, paragraphs: [...body, ...facts], box: pay?.box, button: { label: t.teamMail.button, url }, footer }),
      replyTo: tr.organizerEmail ?? undefined,
      attachments: pay?.attachments,
    });
  } catch (e) {
    console.error("Mail an eine angemeldete Person fehlgeschlagen", e);
  }
}

/** Hinweis an die Turnierleitung: neue Einzelanmeldung über das Formular */
export async function sendPlayerNotice(playerId: string, origin: string): Promise<void> {
  if (!(await mailConfigured())) return;
  try {
    const player = await load(playerId);
    const tr = player?.tournament;
    const to = tr?.organizerEmail ?? tr?.members[0]?.user.email;
    if (!player || !tr || !to) return;
    const N = t.teamMail.notice;
    const count = await db.player.count({ where: { tournamentId: tr.id, status: { not: "WAITLIST" } } });
    const paragraphs = [N.body(player.name, tr.name), N.contact(player.email ?? "–"), N.status(t.teams.status[player.status]), N.count(count)];
    const url = `${origin}/dashboard/t/${tr.id}/players`;
    await sendMail({
      to,
      subject: N.subject(player.name, tr.name),
      text: [...paragraphs, "", `${M.noticeButton}: ${url}`].join("\n"),
      html: mailLayout({ title: N.title, paragraphs, button: { label: M.noticeButton, url }, footer: M.noticeFooter }),
      replyTo: player.email ?? undefined,
    });
  } catch (e) {
    console.error("Benachrichtigung an die Turnierleitung fehlgeschlagen", e);
  }
}
