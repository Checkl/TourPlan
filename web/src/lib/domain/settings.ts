import { z } from "zod";
import { TEAM_SIZE_MAX, TEAM_SIZE_MIN } from "./playerDraw";
import { LOCAL_INPUT_RE } from "@/lib/timezone";

/** Ortszeit des Turniers im Format YYYY-MM-DDTHH:mm */
export const localDateTime = z.string().regex(LOCAL_INPUT_RE);

// ---------- Spielmodus eines Spiels ----------

export const setsFormatSchema = z.object({
  type: z.literal("SETS"),
  // FIXED: alle Sätze werden gespielt (z. B. 2 Sätze → 1:1 möglich)
  // BEST_OF: gespielt wird, bis ein Team die Mehrheit der Sätze hat
  mode: z.enum(["FIXED", "BEST_OF"]),
  sets: z.number().int().min(1).max(7),
  pointsPerSet: z.number().int().min(1).max(99),
  // Abweichende Punktzahl im letzten Satz (z. B. 15), null = wie die anderen
  decidingSetPoints: z.number().int().min(1).max(99).nullable(),
  winByTwo: z.boolean(),
  // Höchstpunktzahl trotz 2-Punkte-Regel (z. B. 27), null = keine Grenze
  pointCap: z.number().int().min(1).max(99).nullable(),
});

export const timedFormatSchema = z.object({
  type: z.literal("TIMED"),
  minutes: z.number().int().min(1).max(180),
});

export const matchFormatSchema = z.discriminatedUnion("type", [setsFormatSchema, timedFormatSchema]);
export type MatchFormat = z.infer<typeof matchFormatSchema>;

export function defaultMatchFormat(discipline: "INDOOR" | "BEACH"): MatchFormat {
  return {
    type: "SETS",
    mode: "FIXED",
    sets: 2,
    pointsPerSet: discipline === "BEACH" ? 21 : 25,
    decidingSetPoints: null,
    winByTwo: true,
    pointCap: null,
  };
}

// ---------- Wertung / Tabelle ----------

export const TIE_BREAKERS = [
  "MATCH_POINTS", // Tabellenpunkte (Sieg/Remis/Niederlage)
  "SETS_WON", // gewonnene Sätze
  "SET_DIFF", // Satzdifferenz
  "SET_QUOTIENT", // Satzquotient
  "BALL_DIFF", // Ballpunktdifferenz
  "BALL_QUOTIENT", // Ballpunktquotient
  "BALLS_WON", // erzielte Ballpunkte
  "HEAD_TO_HEAD", // direkter Vergleich
] as const;
export type TieBreaker = (typeof TIE_BREAKERS)[number];

export const scoringSchema = z.object({
  pointsWin: z.number().int().min(0).max(10),
  pointsDraw: z.number().int().min(0).max(10),
  pointsLoss: z.number().int().min(0).max(10),
  // Reihenfolge, in der Gleichstände aufgelöst werden
  tieBreakers: z.array(z.enum(TIE_BREAKERS)).min(1),
});
export type Scoring = z.infer<typeof scoringSchema>;

export const defaultScoring: Scoring = {
  pointsWin: 2,
  pointsDraw: 1,
  pointsLoss: 0,
  tieBreakers: ["MATCH_POINTS", "SET_DIFF", "BALL_DIFF", "HEAD_TO_HEAD"],
};

// ---------- Turnier anlegen (Assistent) ----------

const teamSizeError = `Die Teamgröße muss zwischen ${TEAM_SIZE_MIN} und ${TEAM_SIZE_MAX} liegen.`;

export const createTournamentSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    discipline: z.enum(["INDOOR", "BEACH"]),
    startsAt: localDateTime.nullable(),
    location: z.string().trim().max(200).nullable(),

    matchFormat: matchFormatSchema,
    scoring: scoringSchema,

    courts: z.array(z.string().trim().min(1).max(40)).min(1).max(50),
    matchSlotMinutes: z.number().int().min(1).max(240),
    breakMinutes: z.number().int().min(0).max(120),
    minRestSlots: z.number().int().min(0).max(10),
    assignReferees: z.boolean(),

    resultEntryMode: z.enum(["ADMIN_ONLY", "CODES", "LIVE"]),

    registrationEnabled: z.boolean(),
    registrationOpensAt: localDateTime.nullable(),
    registrationClosesAt: localDateTime.nullable(),
    registrationMode: z.enum(["TEAMS", "PLAYERS"]).default("TEAMS"),
    teamSize: z.number(teamSizeError).int(teamSizeError).min(TEAM_SIZE_MIN, teamSizeError).max(TEAM_SIZE_MAX, teamSizeError).default(4),
    maxPlayers: z.number().int().min(4).max(1000).nullable().default(null),
    maxTeams: z.number().int().min(2).max(500).nullable(),
    waitlistEnabled: z.boolean(),
    registrationNeedsApproval: z.boolean(),
    showTeamList: z.boolean(),
  })
  .refine(
    (d) =>
      !d.registrationOpensAt ||
      !d.registrationClosesAt ||
      d.registrationOpensAt < d.registrationClosesAt,
    { path: ["registrationClosesAt"], message: "Anmeldeschluss muss nach dem Öffnungszeitpunkt liegen." },
  );

export type CreateTournamentInput = z.infer<typeof createTournamentSchema>;
