import { describe, expect, it } from "vitest";
import { buildTemplate, resolveTemplateRefs } from "@/lib/domain/stages/templates";
import type { StageRef } from "@/lib/domain/stages/types";
import { buildScheduleModel, type SchedMatch } from "./model";
import { planSchedule, type Placement } from "./plan";
import { checkSchedule } from "./check";
import { slotStarts } from "./times";

const teams = (n: number) => Array.from({ length: n }, (_, i) => `T${i + 1}`);

function fromTemplate(...args: Parameters<typeof buildTemplate>): StageRef[] {
  const tpl = buildTemplate(...args);
  const ids = tpl.map((_, i) => `s${i}`);
  return tpl.map((s, i) => ({ id: ids[i], order: i, name: s.name, def: resolveTemplateRefs(s.def, ids) }));
}

function plan(stages: StageRef[], n: number, courts: number, minRestSlots = 0) {
  const model = buildScheduleModel(stages, teams(n), { minRestSlots });
  const res = planSchedule(model, { courts, minRestSlots, assignReferees: true });
  return { model, ...res };
}

const issuesOf = (model: SchedMatch[], placements: Placement[], rest = 0) => checkSchedule(model, placements, rest, (x) => x);

describe("Zeitfenster", () => {
  const base = { slotMinutes: 20, breakMinutes: 5 };
  it("fester Takt ab Beginn", () => {
    const { starts } = slotStarts(3, { ...base, config: { days: [{ start: "2027-06-12T09:00", end: null }], pauses: [] } });
    expect(starts).toEqual(["2027-06-12T09:00", "2027-06-12T09:25", "2027-06-12T09:50"]);
  });
  it("überspringt feste Pausen", () => {
    const { starts } = slotStarts(3, {
      ...base,
      config: { days: [{ start: "2027-06-12T11:30", end: null }], pauses: [{ start: "2027-06-12T12:00", end: "2027-06-12T13:00" }] },
    });
    expect(starts).toEqual(["2027-06-12T11:30", "2027-06-12T13:00", "2027-06-12T13:25"]);
  });
  it("geht am nächsten Spieltag weiter und warnt am letzten", () => {
    const res = slotStarts(4, {
      ...base,
      config: {
        days: [
          { start: "2027-06-12T17:00", end: "18:00" },
          { start: "2027-06-13T10:00", end: "10:30" },
        ],
        pauses: [],
      },
    });
    expect(res.starts).toEqual(["2027-06-12T17:00", "2027-06-12T17:25", "2027-06-13T10:00", "2027-06-13T10:25"]);
    expect(res.overflow).toBe(true);
  });
});

describe("Reihenfolge in der Gruppe", () => {
  it("4er-Gruppe ohne Mindestpause: Schiri fast immer danach frei, niemand spielt dreimal hintereinander", () => {
    const stages = fromTemplate("ROUND_ROBIN", 4, { groups: 1, placement: "ALL" });
    const { model, placements } = plan(stages, 4, 1);
    const refIssues = issuesOf(model, placements).filter((i) => i.message.startsWith("Schiri"));
    expect(refIssues.length).toBeLessThanOrEqual(1);
    const bySlot = [...placements].sort((a, b) => a.slot - b.slot).map((p) => model.find((m) => m.id === p.matchId)!.known);
    for (let i = 2; i < bySlot.length; i++) {
      expect(bySlot[i].some((x) => bySlot[i - 1].includes(x) && bySlot[i - 2].includes(x))).toBe(false);
    }
  });
});

describe("Spielplan", () => {
  it("16 Teams, 4 Felder: alle Spiele eingeplant, keine Konflikte, Gruppen auf festen Feldern", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 16, { groups: 4, placement: "ALL" });
    const { model, placements, unscheduled } = plan(stages, 16, 4);
    expect(unscheduled).toEqual([]);
    expect(placements).toHaveLength(48);
    expect(issuesOf(model, placements).filter((i) => i.severity === "error")).toEqual([]);
    // Gruppenphase: Gruppe g immer auf Feld g, in 6 Zeitfenstern
    for (const p of placements) {
      const m = model.find((x) => x.id === p.matchId)!;
      if (m.stageId === "s0") expect(p.court).toBe(m.groupIndex);
    }
    expect(Math.max(...placements.filter((p) => p.matchId.startsWith("s0")).map((p) => p.slot))).toBe(5);
    // Finale auf Feld 1 und im letzten Zeitfenster
    const final = model.find((m) => m.placementWinner === 1)!;
    const fp = placements.find((p) => p.matchId === final.id)!;
    expect(fp.court).toBe(0);
    expect(fp.slot).toBe(Math.max(...placements.map((p) => p.slot)));
    // Gesamtdauer: 6 Gruppen- + 6 K.-o.-Zeitfenster, Finale ggf. allein dahinter
    expect(Math.max(...placements.map((p) => p.slot)) + 1).toBeLessThanOrEqual(13);
    expect(placements.filter((p) => p.slot === fp.slot)).toHaveLength(1);
  });

  it("Gruppenphase: jedes Spiel hat einen Schiri, keiner pfeift während er spielt", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 16, { groups: 4, placement: "ALL" });
    const { model, placements } = plan(stages, 16, 4);
    const groupPlacements = placements.filter((p) => p.matchId.startsWith("s0"));
    expect(groupPlacements.every((p) => p.referee)).toBe(true);
    // K.-o.: Teams stehen noch nicht fest → kein Schiri
    expect(placements.filter((p) => !p.matchId.startsWith("s0")).every((p) => p.referee === null)).toBe(true);
    const refIssues = issuesOf(model, placements).filter((i) => i.message.startsWith("Schiri"));
    expect(refIssues.filter((i) => i.severity === "error")).toEqual([]);
    // höchstens ein unvermeidbarer Fall pro Gruppe (letztes Spiel)
    expect(refIssues.length).toBeLessThanOrEqual(4);
    // fair verteilt: 24 Spiele auf 16 Teams → jedes Team 1–2 Mal
    const counts = new Map<string, number>();
    groupPlacements.forEach((p) => counts.set(p.referee!, (counts.get(p.referee!) ?? 0) + 1));
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  });

  it("weniger Felder als Gruppen: Felder werden trotzdem voll genutzt", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 16, { groups: 4, placement: "ALL" });
    const { model, placements, unscheduled } = plan(stages, 16, 3);
    expect(unscheduled).toEqual([]);
    const groupSlots = Math.max(...placements.filter((p) => p.matchId.startsWith("s0")).map((p) => p.slot)) + 1;
    expect(groupSlots).toBe(8); // 24 Spiele / 3 Felder
    expect(issuesOf(model, placements).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("Mindestpause wird eingehalten", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 12, { groups: 2, placement: "ALL" });
    const { model, placements, unscheduled } = plan(stages, 12, 4, 1);
    expect(unscheduled).toEqual([]);
    // Mindestpause und Abhängigkeiten eingehalten (Schiri-Hinweise sind hier unvermeidbar)
    expect(issuesOf(model, placements, 1).filter((i) => !i.message.startsWith("Schiri"))).toEqual([]);
  });

  it("Dreiergruppen mit Kreuzspielen: Abhängigkeiten werden eingehalten", () => {
    const stages = fromTemplate("TRIPLES_CROSS", 12, { groups: 4, placement: "ALL" });
    const { model, placements, unscheduled } = plan(stages, 12, 4);
    expect(unscheduled).toEqual([]);
    expect(issuesOf(model, placements).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("32 Teams, 8 Gruppen, 6 Felder", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 32, { groups: 8, placement: "ALL" });
    const { model, placements, unscheduled } = plan(stages, 32, 6);
    expect(unscheduled).toEqual([]);
    expect(issuesOf(model, placements).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("Konfliktprüfung erkennt verschobene Spiele", () => {
    const stages = fromTemplate("GROUPS_KO_CROSS", 8, { groups: 2, placement: "ALL" });
    const { model, placements } = plan(stages, 8, 2);
    const final = model.find((m) => m.placementWinner === 1)!;
    const moved = placements.map((p) => (p.matchId === final.id ? { ...p, slot: 0 } : p));
    expect(issuesOf(model, moved).some((i) => i.matchId === final.id && i.severity === "error")).toBe(true);
  });
});
