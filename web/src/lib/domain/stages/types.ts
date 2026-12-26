import { z } from "zod";

// ---------- Quellen: woher kommt das Team auf einem Startplatz? ----------
// Verweise auf andere Phasen laufen über stabile Schlüssel (Phasen-ID, Gruppen-Index, Spiel-Schlüssel),
// damit eine Phase neu erzeugt werden kann, ohne spätere Phasen zu zerstören.

export const sourceSchema = z.discriminatedUnion("type", [
  // n-tes Team der Auslosung/Setzliste (nur in der ersten Phase sinnvoll)
  z.object({ type: z.literal("SEED"), rank: z.number().int().min(1) }),
  // Platz x der Gruppe g einer früheren Phase
  z.object({ type: z.literal("GROUP_RANK"), stageId: z.string(), group: z.number().int().min(0), rank: z.number().int().min(1) }),
  // Platz x im Gesamtranking einer früheren Phase (über alle Gruppen, Quotient pro Spiel)
  z.object({ type: z.literal("STAGE_RANK"), stageId: z.string(), rank: z.number().int().min(1) }),
  z.object({ type: z.literal("MATCH_WINNER"), stageId: z.string(), matchKey: z.string() }),
  z.object({ type: z.literal("MATCH_LOSER"), stageId: z.string(), matchKey: z.string() }),
]);
export type Source = z.infer<typeof sourceSchema>;

// ---------- Definition einer Phase (gespeichert in Stage.config) ----------

export const KO_PLACEMENTS = ["ALL", "THIRD", "NONE"] as const;
export type KoPlacement = (typeof KO_PLACEMENTS)[number];

export const roundRobinDefSchema = z.object({
  type: z.literal("ROUND_ROBIN"),
  legs: z.union([z.literal(1), z.literal(2)]), // Hin- bzw. Hin- und Rückrunde
  groups: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        entrants: z.array(sourceSchema).min(2).max(32),
        // Um welche Endplätze spielt diese Gruppe? (z. B. 5 für „Plätze 5–8“; fehlt = Platz wird nicht ausgespielt)
        firstPlace: z.number().int().min(1).max(500).optional(),
      }),
    )
    .min(1)
    .max(32),
});

export const knockoutDefSchema = z.object({
  type: z.literal("KNOCKOUT"),
  // SEEDED: Startplätze sind Setzplätze (1 gegen n …), Freilose für die Besten
  // AS_LISTED: je zwei aufeinanderfolgende Startplätze bilden ein Spiel der 1. Runde
  pairing: z.enum(["SEEDED", "AS_LISTED"]),
  placement: z.enum(KO_PLACEMENTS),
  // Um welche Endplätze spielt dieser Baum? (z. B. 9 für den Baum der Plätze 9–16) – nur für Bezeichnungen
  firstPlace: z.number().int().min(1).max(500).optional(),
  entrants: z.array(sourceSchema).min(2).max(64),
});

export const pairingsDefSchema = z.object({
  type: z.literal("PAIRINGS"), // einzelne Spiele, z. B. Kreuzspiele
  pairs: z.array(z.object({ a: sourceSchema, b: sourceSchema })).min(1).max(64),
});

export const SWISS_MAX_ROUNDS = 20;

export const swissDefSchema = z.object({
  type: z.literal("SWISS"), // eine Tabelle, jede Runde werden Tabellennachbarn gepaart
  rounds: z.number().int().min(1).max(SWISS_MAX_ROUNDS),
  // Um welche Endplätze wird gespielt? (fehlt = Platz wird nicht ausgespielt)
  firstPlace: z.number().int().min(1).max(500).optional(),
  entrants: z.array(sourceSchema).min(2).max(64),
});

export const stageDefSchema = z.discriminatedUnion("type", [roundRobinDefSchema, knockoutDefSchema, pairingsDefSchema, swissDefSchema]);
export type StageDef = z.infer<typeof stageDefSchema>;
export type RoundRobinDef = z.infer<typeof roundRobinDefSchema>;
export type KnockoutDef = z.infer<typeof knockoutDefSchema>;
export type PairingsDef = z.infer<typeof pairingsDefSchema>;
export type SwissDef = z.infer<typeof swissDefSchema>;

// ---------- Erzeugte Struktur einer Phase ----------

/** Seite eines Spiels im Schweizer System: das Team steht erst nach der vorigen Runde fest (side 0 = A, 1 = B) */
export type SwissSource = { type: "SWISS_PAIRING"; stageId: string; round: number; match: number; side: 0 | 1 };

export type PlannedSlot = {
  key: string; // eindeutig innerhalb der Phase
  groupIndex: number | null;
  position: number;
  source: Source | SwissSource;
};

export type PlannedMatch = {
  key: string; // eindeutig innerhalb der Phase, stabil bei Neuerzeugung
  round: number; // 1-basiert, innerhalb der Phase
  groupIndex: number | null;
  slotA: string; // Slot-Schlüssel
  slotB: string;
  label: string | null;
  placementWinner: number | null; // Platz innerhalb der Phase, den der Sieger sicher hat
  placementLoser: number | null;
  /** Endplätze, die Sieger bzw. Verlierer erreichen, wenn sie danach nicht mehr spielen (nur K.-o.) */
  winnerPlaces: [number, number] | null;
  loserPlaces: [number, number] | null;
};

export type StagePlan = {
  groups: { index: number; name: string }[];
  slots: PlannedSlot[];
  matches: PlannedMatch[];
};

/** Eine Phase mit ID und Definition, wie sie gespeichert ist */
export type StageRef = { id: string; order: number; name: string; def: StageDef };
