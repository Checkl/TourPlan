import { describe, expect, it } from "vitest";
import {
  holdsSlot,
  occupiedSlots,
  registrationState,
  statusAfterPayment,
  statusForNewRegistration,
  validateFieldValues,
  type RegistrationConfig,
  type RegistrationField,
} from "./registration";
import { dateToLocalInput, localInputToDate } from "../timezone";

const base: RegistrationConfig = {
  registrationEnabled: true,
  registrationOpensAt: new Date("2027-01-01T10:00:00Z"),
  registrationClosesAt: new Date("2027-02-01T10:00:00Z"),
  maxTeams: 4,
  waitlistEnabled: true,
  registrationNeedsApproval: false,
};
const during = new Date("2027-01-15T12:00:00Z");

describe("registrationState", () => {
  it("ist deaktiviert ohne Formular", () => {
    expect(registrationState({ ...base, registrationEnabled: false }, 0, during)).toBe("DISABLED");
  });
  it("respektiert Öffnungszeitpunkt und Anmeldeschluss", () => {
    expect(registrationState(base, 0, new Date("2026-12-31T10:00:00Z"))).toBe("NOT_YET_OPEN");
    expect(registrationState(base, 0, base.registrationOpensAt!)).toBe("OPEN");
    expect(registrationState(base, 0, base.registrationClosesAt!)).toBe("CLOSED");
  });
  it("wechselt bei voller Teilnehmerzahl auf Warteliste oder voll", () => {
    expect(registrationState(base, 3, during)).toBe("OPEN");
    expect(registrationState(base, 4, during)).toBe("WAITLIST_ONLY");
    expect(registrationState({ ...base, waitlistEnabled: false }, 4, during)).toBe("FULL");
  });
  it("ohne Obergrenze immer offen", () => {
    expect(registrationState({ ...base, maxTeams: null }, 500, during)).toBe("OPEN");
  });
});

describe("statusForNewRegistration", () => {
  it("bestätigt direkt oder wartet auf Bestätigung", () => {
    expect(statusForNewRegistration(base, 0, during)).toBe("CONFIRMED");
    expect(statusForNewRegistration({ ...base, registrationNeedsApproval: true }, 0, during)).toBe("PENDING");
  });
  it("setzt auf Warteliste, wenn voll", () => {
    expect(statusForNewRegistration({ ...base, registrationNeedsApproval: true }, 4, during)).toBe("WAITLIST");
  });
  it("lehnt ab, wenn geschlossen", () => {
    expect(statusForNewRegistration(base, 0, new Date("2027-03-01T00:00:00Z"))).toBeNull();
  });
});

describe("Reservierung für die Online-Zahlung", () => {
  const later = new Date(during.getTime() + 60_000);
  const before = new Date(during.getTime() - 60_000);
  it("belegt einen Platz nur bis zum Ablauf", () => {
    expect(holdsSlot({ status: "PENDING", reservedUntil: later }, during)).toBe(true);
    expect(holdsSlot({ status: "PENDING", reservedUntil: before }, during)).toBe(false);
    expect(
      occupiedSlots([{ status: "CONFIRMED", reservedUntil: null }, { status: "PENDING", reservedUntil: null }, { status: "WAITLIST", reservedUntil: null }, { status: "PENDING", reservedUntil: before }], during),
    ).toBe(2);
  });
  it("bestätigt nach der Zahlung, auch verspätet, solange Platz ist", () => {
    expect(statusAfterPayment({ status: "PENDING", reservedUntil: later }, 4, 4, during)).toBe("CONFIRMED");
    expect(statusAfterPayment({ status: "PENDING", reservedUntil: before }, 4, 3, during)).toBe("CONFIRMED");
    expect(statusAfterPayment({ status: "PENDING", reservedUntil: before }, null, 99, during)).toBe("CONFIRMED");
  });
  it("setzt bei verspäteter Zahlung ohne freien Platz auf die Warteliste", () => {
    expect(statusAfterPayment({ status: "PENDING", reservedUntil: before }, 4, 4, during)).toBe("WAITLIST");
  });
  it("ändert den Status ohne Reservierung nicht", () => {
    expect(statusAfterPayment({ status: "CONFIRMED", reservedUntil: null }, 4, 9, during)).toBe("CONFIRMED");
  });
});

describe("validateFieldValues", () => {
  const fields: RegistrationField[] = [
    { id: "a", label: "Verein", type: "TEXT", required: true, options: [] },
    { id: "b", label: "Klasse", type: "SELECT", required: false, options: ["A", "B"] },
    { id: "c", label: "Datenschutz", type: "CHECKBOX", required: true, options: [] },
  ];
  it("akzeptiert gültige Werte", () => {
    expect(validateFieldValues(fields, { a: " SV ", b: "B", c: "on" })).toEqual({
      values: { a: "SV", b: "B", c: true },
    });
  });
  it("meldet fehlende Pflichtfelder und ungültige Auswahl", () => {
    expect(validateFieldValues(fields, { c: "on" })).toHaveProperty("error");
    expect(validateFieldValues(fields, { a: "x", b: "Z", c: "on" })).toHaveProperty("error");
    expect(validateFieldValues(fields, { a: "x" })).toHaveProperty("error");
  });
});

describe("timezone", () => {
  it("rechnet Berliner Ortszeit korrekt um (Winter und Sommer)", () => {
    expect(localInputToDate("2027-01-15T10:00", "Europe/Berlin").toISOString()).toBe("2027-01-15T09:00:00.000Z");
    expect(localInputToDate("2027-07-15T10:00", "Europe/Berlin").toISOString()).toBe("2027-07-15T08:00:00.000Z");
    expect(dateToLocalInput(new Date("2027-07-15T08:00:00Z"), "Europe/Berlin")).toBe("2027-07-15T10:00");
  });
});
