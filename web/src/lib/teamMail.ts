import "server-only";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { mailConfigured, mailLayout, sendMail } from "@/lib/mail";
import { t } from "@/i18n/de";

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
    if (!team?.contactEmail) return;
    const tr = team.tournament;

    let body: string;
    if (kind === "received") {
      body =
        team.status === "CONFIRMED"
          ? M.receivedConfirmed
          : team.status === "PENDING"
            ? M.receivedPending
            : M.receivedWaitlist(
                await db.team.count({
                  where: { tournamentId: tr.id, status: "WAITLIST", registeredAt: { lte: team.registeredAt } },
                }),
              );
    } else body = kind === "confirmed" ? M.confirmed : M.waitlist;

    const facts = [tr.startsAt ? M.when(formatDateTime(tr.startsAt)) : null, tr.location ? M.where(tr.location) : null].filter(
      (x): x is string => !!x,
    );
    const paragraphs = [M.hello(team.contactName || team.name), body.replaceAll("{team}", team.name).replaceAll("{tournament}", tr.name), ...facts];
    const footer = tr.organizerEmail ? M.footerReply : M.footer;
    const url = `${origin}/t/${tr.slug}`;
    await sendMail({
      to: team.contactEmail,
      subject: M.subject[kind === "received" ? team.status : kind === "confirmed" ? "CONFIRMED" : "WAITLIST"](tr.name),
      text: [...paragraphs, "", `${M.button}: ${url}`, "", footer].join("\n"),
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
