import { db } from "@/lib/db";
import { finalView, loadResultsContext, matchRows, standingsView } from "@/lib/results";
import { parseFields, plainLabel } from "@/lib/domain/registration";
import { formatDate, formatDateTime } from "@/lib/format";
import { t } from "@/i18n/de";

const X = t.export;
const C = X.cols;

export const CSV_FILES = ["teams", "spieler", "spielplan", "tabellen", "endstand"] as const;
export type CsvFile = (typeof CSV_FILES)[number];

// ---------- CSV ----------

/** Ein Feld für CSV mit Semikolon (deutsches Excel) maskieren */
function cell(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV mit BOM, damit Excel UTF-8 (Umlaute) erkennt */
export function toCsv(header: string[], rows: unknown[][]): string {
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}

export async function buildCsv(tournamentId: string, file: CsvFile): Promise<string> {
  switch (file) {
    case "teams":
      return teamsCsv(tournamentId);
    case "spieler":
      return playersCsv(tournamentId);
    case "spielplan": {
      const ctx = await loadResultsContext(tournamentId);
      const rows = matchRows(ctx).map((m) => [
        m.number,
        m.day ? formatDate(m.day) : "",
        m.time,
        m.court,
        m.title,
        m.a,
        m.b,
        m.score ? `${m.score[0]}:${m.score[1]}` : "",
        m.setDetail,
        m.winner === "A" ? m.a : m.winner === "B" ? m.b : "",
        m.referee,
        X.matchStatus[m.status],
      ]);
      return toCsv([C.number, C.day, C.time, C.court, C.match, C.teamA, C.teamB, C.result, C.sets, C.winner, C.referee, C.status], rows);
    }
    case "tabellen": {
      const ctx = await loadResultsContext(tournamentId);
      const rows = standingsView(ctx).flatMap((st) =>
        [...st.groups, ...(st.ranking ? [st.ranking] : [])].flatMap((g) =>
          g.rows.map((r) => [
            st.name,
            g.title,
            r.rank,
            r.name,
            r.played,
            r.won,
            r.drawn,
            r.lost,
            r.points,
            `${r.setsWon}:${r.setsLost}`,
            `${r.ballsWon}:${r.ballsLost}`,
          ]),
        ),
      );
      return toCsv([C.stage, C.group, C.rank, C.team, C.played, C.won, C.drawn, C.lost, C.points, C.setsWonLost, C.balls], rows);
    }
    case "endstand": {
      const ctx = await loadResultsContext(tournamentId);
      const rows = finalView(ctx)
        .rows.filter((r) => r.teamId)
        .map((r) => [r.place ?? "", r.name]);
      return toCsv([C.place, C.team], rows);
    }
  }
}

async function teamsCsv(tournamentId: string): Promise<string> {
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: {
      registrationFields: true,
      teams: {
        orderBy: [{ status: "asc" }, { registeredAt: "asc" }],
        select: { name: true, status: true, seed: true, contactName: true, contactEmail: true, registeredAt: true, viaForm: true, extraFields: true, paidAt: true },
      },
    },
  });
  const fields = parseFields(tr.registrationFields);
  const rows = tr.teams.map((x) => {
    const extra = (x.extraFields ?? {}) as Record<string, string | boolean>;
    return [
      x.name,
      t.teams.status[x.status],
      x.seed,
      x.contactName,
      x.contactEmail,
      formatDateTime(x.registeredAt),
      x.viaForm ? t.common.yes : t.common.no,
      x.paidAt ? formatDateTime(x.paidAt) : "",
      ...fields.map((f) => {
        const v = extra[f.id];
        return typeof v === "boolean" ? (v ? t.common.yes : t.common.no) : (v ?? "");
      }),
    ];
  });
  return toCsv([C.team, C.status, C.seed, C.contact, C.email, C.registeredAt, C.viaForm, t.payment.csvPaid, ...fields.map((f) => plainLabel(f.label))], rows);
}

async function playersCsv(tournamentId: string): Promise<string> {
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    select: { registrationFields: true, players: { orderBy: [{ status: "asc" }, { registeredAt: "asc" }], include: { team: { select: { name: true } } } } },
  });
  const fields = parseFields(tr.registrationFields);
  const P = t.players;
  const rows = tr.players.map((x) => {
    const extra = (x.extraFields ?? {}) as Record<string, string | boolean>;
    return [
      x.name,
      P.gender[x.gender],
      x.level ? P.level[x.level] : "",
      x.team?.name ?? "",
      t.teams.status[x.status],
      x.email,
      formatDateTime(x.registeredAt),
      x.paidAt ? formatDateTime(x.paidAt) : "",
      ...fields.map((f) => {
        const v = extra[f.id];
        return typeof v === "boolean" ? (v ? t.common.yes : t.common.no) : (v ?? "");
      }),
    ];
  });
  return toCsv([P.manage.name, P.manage.gender, P.levelLabel, C.team, C.status, C.email, C.registeredAt, t.payment.csvPaid, ...fields.map((f) => plainLabel(f.label))], rows);
}

// ---------- JSON-Sicherung ----------

const b64 = (b: Uint8Array | null) => (b ? Buffer.from(b).toString("base64") : null);

/** Vollständige Sicherung eines Turniers (ohne Zugangscodes, PINs und Konten) */
export async function buildBackup(tournamentId: string) {
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id: tournamentId },
    omit: { printLogo: false, certBackground: false, heroImage: false },
    include: {
      courts: { orderBy: { order: "asc" }, omit: { accessCode: true } },
      teams: { orderBy: { registeredAt: "asc" }, omit: { accessCode: true, resultPin: true, payToken: true, reservedUntil: true, reservedByOrganizer: true } },
      players: { orderBy: { registeredAt: "asc" } },
      stages: {
        orderBy: { order: "asc" },
        include: {
          groups: { orderBy: { order: "asc" } },
          slots: { orderBy: [{ groupId: "asc" }, { position: "asc" }] },
          matches: { orderBy: [{ number: "asc" }, { key: "asc" }], include: { sets: { orderBy: { setNo: "asc" } } } },
        },
      },
    },
  });
  const ctx = await loadResultsContext(tournamentId);
  const { printLogo, certBackground, heroImage, ...rest } = tr;
  return {
    format: "tourplan-export",
    version: 1,
    exportedAt: new Date().toISOString(),
    tournament: {
      ...rest,
      printLogo: b64(printLogo),
      certBackground: b64(certBackground),
      heroImage: b64(heroImage),
    },
    // berechnete Sicht zum Nachlesen ohne TourPlan
    computed: { standings: standingsView(ctx), final: finalView(ctx).rows },
  };
}

/** Dateiname aus dem Slug, z. B. „beach-cup-2027-spielplan-2026-12-16.csv“ */
export function exportFileName(slug: string, part: string, ext: string): string {
  const date = new Date().toISOString().slice(0, 10);
  return `${slug}-${part}-${date}.${ext}`;
}
