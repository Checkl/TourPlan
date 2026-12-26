import { t } from "@/i18n/de";
import { suggestedRounds } from "@/lib/domain/swiss/pairing";
import type { KoPlacement, Source, StageDef } from "./types";

// Vorlagen erzeugen komplette Phasenketten. Verweise auf andere Phasen nutzen Platzhalter "$0", "$1" …,
// die beim Speichern durch die echten Phasen-IDs ersetzt werden.

const T = t.stages.templates;
export const groupName = (i: number) => `${t.stages.group} ${String.fromCharCode(65 + i)}`;
const ref = (stageIndex: number) => `$${stageIndex}`;

/** Setzliste 1 … n */
export const seedList = (n: number): Source[] => Array.from({ length: n }, (_, i) => ({ type: "SEED", rank: i + 1 }));

export type TemplateStage = { name: string; def: StageDef };
export type TemplateId = "ROUND_ROBIN" | "GROUPS_KO_CROSS" | "GROUPS_LAYERED" | "TRIPLES_CROSS" | "KNOCKOUT" | "SWISS";

/** Gruppengrößen möglichst gleich verteilen, z. B. 14 Teams in 4 Gruppen → 4,4,3,3 */
export function groupSizes(teams: number, groups: number): number[] {
  const base = Math.floor(teams / groups);
  const extra = teams % groups;
  return Array.from({ length: groups }, (_, i) => base + (i < extra ? 1 : 0));
}

/** Gesetzte Teams im Zickzack auf die Gruppen verteilen (1→A, 2→B, …, dann rückwärts) */
export function snakeGroups(teams: number, groups: number): Source[][] {
  const sizes = groupSizes(teams, groups);
  const out: Source[][] = sizes.map(() => []);
  let seed = 1;
  for (let layer = 0; seed <= teams; layer++) {
    const order = Array.from({ length: groups }, (_, i) => (layer % 2 === 0 ? i : groups - 1 - i));
    for (const g of order) {
      if (seed > teams) break;
      if (out[g].length < sizes[g]) out[g].push({ type: "SEED", rank: seed++ });
    }
  }
  return out;
}

/** Sinnvolle Gruppenzahlen für eine Teamzahl (Gruppengröße 3–8) */
export function groupCountOptions(teams: number, opts: { even?: boolean; minSize?: number; maxSize?: number } = {}): number[] {
  const { even = false, minSize = 3, maxSize = 8 } = opts;
  const out: number[] = [];
  for (let g = 1; g <= Math.floor(teams / 2); g++) {
    const sizes = groupSizes(teams, g);
    if (Math.min(...sizes) < minSize || Math.max(...sizes) > maxSize) continue;
    if (even && g % 2 === 1) continue;
    out.push(g);
  }
  return out;
}

function groupStage(teams: number, groups: number): TemplateStage {
  return {
    name: groups === 1 ? T.roundRobinName : T.groupStageName,
    def: {
      type: "ROUND_ROBIN",
      legs: 1,
      groups: snakeGroups(teams, groups).map((entrants, i) => ({ name: groups === 1 ? t.stages.group : groupName(i), entrants })),
    },
  };
}

const gr = (group: number, rank: number): Source => ({ type: "GROUP_RANK", stageId: ref(0), group, rank });

/** Gruppenphase, danach je zwei Plätze (1./2., 3./4., …) über Kreuz in eigenen K.-o.-Bäumen */
function groupsKoCross(teams: number, groups: number, placement: KoPlacement): TemplateStage[] {
  const sizes = groupSizes(teams, groups);
  const stages: TemplateStage[] = [groupStage(teams, groups)];
  let place = 1;
  for (let r = 1; r <= Math.max(...sizes); r += 2) {
    const complete = sizes.every((s) => s >= r + 1);
    let def: StageDef;
    if (complete) {
      // Reihenfolge so, dass Teams derselben Gruppenpaarung erst im Finale aufeinandertreffen können
      const firstHalf: Source[] = [];
      const secondHalf: Source[] = [];
      for (let p = 0; p < groups; p += 2) {
        firstHalf.push(gr(p, r), gr(p + 1, r + 1));
        secondHalf.push(gr(p + 1, r), gr(p, r + 1));
      }
      def = { type: "KNOCKOUT", pairing: "AS_LISTED", placement, firstPlace: place, entrants: [...firstHalf, ...secondHalf] };
    } else {
      // Unvollständiger Block (ungleiche Gruppen): nach Platz, dann Gruppe gesetzt
      const entrants: Source[] = [];
      for (const rank of [r, r + 1]) sizes.forEach((s, g) => s >= rank && entrants.push(gr(g, rank)));
      if (entrants.length < 2) break; // ein einzelnes Team hat seinen Platz sicher
      def = { type: "KNOCKOUT", pairing: "SEEDED", placement, firstPlace: place, entrants };
    }
    const count = def.entrants.length;
    stages.push({ name: T.placesName(place, place + count - 1), def });
    place += count;
  }
  return stages;
}

/** Gruppenphase, danach Platzierungsgruppen: alle Ersten, alle Zweiten, … */
function groupsLayered(teams: number, groups: number): TemplateStage[] {
  const sizes = groupSizes(teams, groups);
  const layers: { name: string; entrants: Source[]; firstPlace: number }[] = [];
  let place = 1;
  for (let r = 1; r <= Math.max(...sizes); r++) {
    const entrants: Source[] = [];
    sizes.forEach((s, g) => s >= r && entrants.push(gr(g, r)));
    if (entrants.length >= 2) layers.push({ name: T.placesName(place, place + entrants.length - 1), entrants, firstPlace: place });
    place += entrants.length;
  }
  return [groupStage(teams, groups), { name: T.placementGroupsName, def: { type: "ROUND_ROBIN", legs: 1, groups: layers } }];
}

/** Dreiergruppen: Gruppensieger direkt ins K.-o., Zweite gegen Dritte über Kreuz; Verlierer spielen eigenen Baum */
function triplesCross(teams: number, placement: KoPlacement): TemplateStage[] {
  const groups = teams / 3;
  const pairs: { a: Source; b: Source }[] = [];
  for (let p = 0; p < groups; p += 2) {
    pairs.push({ a: gr(p, 2), b: gr(p + 1, 3) }, { a: gr(p + 1, 2), b: gr(p, 3) });
  }
  const winners: Source[] = pairs.map((_, i) => ({ type: "MATCH_WINNER", stageId: ref(1), matchKey: `S${i + 1}` }));
  const losers: Source[] = pairs.map((_, i) => ({ type: "MATCH_LOSER", stageId: ref(1), matchKey: `S${i + 1}` }));
  const groupWinners = Array.from({ length: groups }, (_, g) => gr(g, 1));
  return [
    groupStage(teams, groups),
    { name: T.crossName, def: { type: "PAIRINGS", pairs } },
    {
      name: T.placesName(1, 2 * groups),
      def: { type: "KNOCKOUT", pairing: "SEEDED", placement, entrants: [...groupWinners, ...winners] },
    },
    {
      name: T.placesName(2 * groups + 1, 3 * groups),
      def: { type: "KNOCKOUT", pairing: "SEEDED", placement, firstPlace: 2 * groups + 1, entrants: losers },
    },
  ];
}

export type TemplateOptions = { groups: number; placement: KoPlacement; /** nur Schweizer System */ rounds?: number };

export type TemplateInfo = {
  id: TemplateId;
  name: string;
  description: string;
  groupOptions: number[]; // leer = keine Gruppenwahl
  usesPlacement: boolean;
  usesRounds?: boolean;
};

/** Welche Vorlagen passen zur Teamzahl? */
export function availableTemplates(teams: number): TemplateInfo[] {
  const list: TemplateInfo[] = [];
  if (teams >= 2) {
    list.push({ id: "KNOCKOUT", name: T.knockout, description: T.knockoutDesc, groupOptions: [], usesPlacement: true });
  }
  if (teams >= 3 && teams <= 12) {
    list.push({ id: "ROUND_ROBIN", name: T.roundRobin, description: T.roundRobinDesc, groupOptions: [], usesPlacement: false });
  }
  if (teams >= 4 && teams <= 64) {
    list.push({ id: "SWISS", name: T.swiss, description: T.swissDesc, groupOptions: [], usesPlacement: false, usesRounds: true });
  }
  const even = groupCountOptions(teams, { even: true }).filter((g) => g >= 2);
  if (even.length) {
    list.push({ id: "GROUPS_KO_CROSS", name: T.groupsKoCross, description: T.groupsKoCrossDesc, groupOptions: even, usesPlacement: true });
  }
  const layered = groupCountOptions(teams).filter((g) => g >= 2);
  if (layered.length) {
    list.push({ id: "GROUPS_LAYERED", name: T.groupsLayered, description: T.groupsLayeredDesc, groupOptions: layered, usesPlacement: false });
  }
  if (teams % 3 === 0 && (teams / 3) % 2 === 0) {
    list.push({ id: "TRIPLES_CROSS", name: T.triplesCross, description: T.triplesCrossDesc, groupOptions: [], usesPlacement: true });
  }
  return list;
}

export function buildTemplate(id: TemplateId, teams: number, opts: TemplateOptions): TemplateStage[] {
  switch (id) {
    case "ROUND_ROBIN": {
      // einzige Phase: die Tabelle ist die Endplatzierung
      const st = groupStage(teams, 1);
      if (st.def.type === "ROUND_ROBIN") st.def.groups[0].firstPlace = 1;
      return [st];
    }
    case "KNOCKOUT":
      return [
        {
          name: T.knockoutName,
          def: {
            type: "KNOCKOUT",
            pairing: "SEEDED",
            placement: opts.placement,
            entrants: seedList(teams),
          },
        },
      ];
    case "SWISS":
      // einzige Phase: die Tabelle ist die Endplatzierung
      return [{ name: T.swiss, def: { type: "SWISS", rounds: opts.rounds ?? suggestedRounds(teams), firstPlace: 1, entrants: seedList(teams) } }];
    case "GROUPS_KO_CROSS":
      return groupsKoCross(teams, opts.groups, opts.placement);
    case "GROUPS_LAYERED":
      return groupsLayered(teams, opts.groups);
    case "TRIPLES_CROSS":
      return triplesCross(teams, opts.placement);
  }
}

/** Platzhalter "$i" in Quellen durch echte IDs ersetzen */
export function resolveTemplateRefs(def: StageDef, ids: string[]): StageDef {
  const fix = (s: Source): Source => ("stageId" in s && s.stageId.startsWith("$") ? { ...s, stageId: ids[Number(s.stageId.slice(1))] } : s);
  switch (def.type) {
    case "ROUND_ROBIN":
      return { ...def, groups: def.groups.map((g) => ({ ...g, entrants: g.entrants.map(fix) })) };
    case "KNOCKOUT":
    case "SWISS":
      return { ...def, entrants: def.entrants.map(fix) };
    case "PAIRINGS":
      return { ...def, pairs: def.pairs.map((p) => ({ a: fix(p.a), b: fix(p.b) })) };
  }
}
