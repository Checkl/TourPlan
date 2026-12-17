import "server-only";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { mailConfigured, mailLayout, sendMail } from "@/lib/mail";
import { t } from "@/i18n/de";
import { fillPlaceholders, parseMailTexts, resolveMailText, toParagraphs, type MailKind } from "@/lib/teamMailTexts";

// Mails rund um die Team-Anmeldung. Alle Funktionen werfen nie: Fehler landen nur im Log,
// damit eine Anmeldung oder Statusänderung nie am Mailversand scheitert.

const M = t.teamMail;
type Kind = "received" | "confirmed" | "waitlist";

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
          members: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } },
        },
      },
    },
  });
}

/** Mail an die Ansprechperson des Teams: Anmeldung eingegangen, bestätigt oder auf die Warteliste gesetzt */
export async function sendTeamMail(teamId: string, kind: Kind, origin: string): Promise<void> {
  if (!mailConfigured()) return;
  try {
    const team = await load(teamId);
    if (!team?.contactEmail || !team.tournament.teamMailsEnabled) return;
    const tr = team.tournament;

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
    await sendMail({
      to: team.contactEmail,
      subject,
      text: [body.join("\n\n"), "", ...facts, "", `${M.button}: ${url}`, "", footer].join("\n"),
      html: mailLayout({ title: tr.name, paragraphs, button: { label: M.button, url }, footer }),
      replyTo: tr.organizerEmail ?? undefined,
    });
  } catch (e) {
    console.error("Team-Mail fehlgeschlagen", e);
  }
}

/** Mail an die Turnierleitung: neue Anmeldung über das Formular */
export async function sendOrganizerNotice(teamId: string, origin: string): Promise<void> {
  if (!mailConfigured()) return;
  try {
    const team = await load(teamId);
    if (!team) return;
    const tr = team.tournament;
    const to = tr.organizerEmail ?? tr.members[0]?.user.email;
    if (!to) return;
    const occupied = await db.team.count({ where: { tournamentId: tr.id, status: { in: ["CONFIRMED", "PENDING"] } } });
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
