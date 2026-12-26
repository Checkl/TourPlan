import { z } from "zod";

// ---------- Zusatzfelder im Anmeldeformular ----------

export const FIELD_TYPES = ["TEXT", "TEXTAREA", "SELECT", "CHECKBOX"] as const;

export const registrationFieldSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(100),
  type: z.enum(FIELD_TYPES),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(100)).max(50), // nur bei SELECT
});
export type RegistrationField = z.infer<typeof registrationFieldSchema>;

export const registrationFieldsSchema = z
  .array(registrationFieldSchema)
  .max(20)
  .refine((fields) => fields.every((f) => f.type !== "SELECT" || f.options.length > 0), {
    message: "Auswahlfelder brauchen mindestens eine Option.",
  });

export function parseFields(json: unknown): RegistrationField[] {
  const r = registrationFieldsSchema.safeParse(json);
  return r.success ? r.data : [];
}

export type FieldValues = Record<string, string | boolean>;

/** Prüft Antworten gegen die Felddefinitionen; gibt bereinigte Werte oder Fehlermeldung zurück */
export function validateFieldValues(
  fields: RegistrationField[],
  raw: Record<string, unknown>,
): { values: FieldValues } | { error: string } {
  const values: FieldValues = {};
  for (const f of fields) {
    const v = raw[f.id];
    if (f.type === "CHECKBOX") {
      const checked = v === true || v === "on" || v === "true";
      if (f.required && !checked) return { error: `„${plainLabel(f.label)}“ muss bestätigt werden.` };
      values[f.id] = checked;
      continue;
    }
    const text = typeof v === "string" ? v.trim().slice(0, f.type === "TEXTAREA" ? 2000 : 200) : "";
    if (f.required && !text) return { error: `Bitte „${plainLabel(f.label)}“ ausfüllen.` };
    if (f.type === "SELECT" && text && !f.options.includes(text)) {
      return { error: `Ungültige Auswahl bei „${plainLabel(f.label)}“.` };
    }
    if (text) values[f.id] = text;
  }
  return { values };
}

/** Beschriftung ohne Link-Syntax: „[Datenschutz](https://…)“ → „Datenschutz“ */
export function plainLabel(label: string): string {
  return label.replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1");
}

// ---------- Anmeldestatus ----------

export type RegistrationState =
  | "DISABLED" // kein öffentliches Formular
  | "NOT_YET_OPEN"
  | "OPEN" // freie Plätze
  | "WAITLIST_ONLY" // voll, Anmeldung landet auf Warteliste
  | "FULL" // voll, keine Warteliste
  | "CLOSED"; // Anmeldeschluss vorbei

export type RegistrationConfig = {
  registrationEnabled: boolean;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date | null;
  maxTeams: number | null;
  waitlistEnabled: boolean;
  registrationNeedsApproval: boolean;
};

/** Obergrenze je nach Anmeldeart: Teams oder einzelne Personen (dann steht maxPlayers in maxTeams) */
export function withCapacity<T extends { registrationMode: string; maxTeams: number | null; maxPlayers: number | null }>(tr: T): T {
  return tr.registrationMode === "PLAYERS" ? { ...tr, maxTeams: tr.maxPlayers } : tr;
}

/** Zahl der Teams, die einen Platz belegen: bestätigt, auf Bestätigung wartend oder für die Zahlung reserviert */
export function occupiedSlots(teams: { status: string; reservedUntil: Date | null }[], now = new Date()): number {
  return teams.filter((x) => holdsSlot(x, now)).length;
}

/** So lange ist ein Platz nach der Anmeldung für die Online-Zahlung reserviert */
export const RESERVATION_MINUTES = 30;

/** Belegt das Team einen Platz? Abgelaufene Reservierungen zählen nicht mehr. */
export function holdsSlot(team: { status: string; reservedUntil: Date | null }, now = new Date()): boolean {
  if (team.reservedUntil) return team.reservedUntil > now;
  return team.status === "CONFIRMED" || team.status === "PENDING";
}

/** Status nach der Zahlung: fest dabei, außer die Reservierung war abgelaufen und der Platz ist inzwischen weg */
export function statusAfterPayment(
  team: { status: "PENDING" | "CONFIRMED" | "WAITLIST"; reservedUntil: Date | null },
  maxTeams: number | null,
  occupiedByOthers: number,
  now = new Date(),
): "PENDING" | "CONFIRMED" | "WAITLIST" {
  if (!team.reservedUntil) return team.status;
  return team.reservedUntil <= now && maxTeams !== null && occupiedByOthers >= maxTeams ? "WAITLIST" : "CONFIRMED";
}

export function registrationState(cfg: RegistrationConfig, occupied: number, now = new Date()): RegistrationState {
  if (!cfg.registrationEnabled) return "DISABLED";
  if (cfg.registrationOpensAt && now < cfg.registrationOpensAt) return "NOT_YET_OPEN";
  if (cfg.registrationClosesAt && now >= cfg.registrationClosesAt) return "CLOSED";
  if (cfg.maxTeams !== null && occupied >= cfg.maxTeams) return cfg.waitlistEnabled ? "WAITLIST_ONLY" : "FULL";
  return "OPEN";
}

/** Status, den eine neue Anmeldung bekommt (null = Anmeldung nicht möglich) */
export function statusForNewRegistration(
  cfg: RegistrationConfig,
  occupied: number,
  now = new Date(),
): "CONFIRMED" | "PENDING" | "WAITLIST" | null {
  const state = registrationState(cfg, occupied, now);
  if (state === "OPEN") return cfg.registrationNeedsApproval ? "PENDING" : "CONFIRMED";
  if (state === "WAITLIST_ONLY") return "WAITLIST";
  return null;
}

/** Freie Plätze (null = unbegrenzt) */
export function freeSlots(maxTeams: number | null, occupied: number): number | null {
  return maxTeams === null ? null : Math.max(0, maxTeams - occupied);
}
