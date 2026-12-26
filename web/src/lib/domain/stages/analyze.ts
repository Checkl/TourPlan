import { t } from "@/i18n/de";
import { buildStage } from "./build";
import type { Source, StageDef, StagePlan, StageRef, SwissSource } from "./types";

const S = t.stages.sources;
const E = t.stages.issues;

/** Gruppen einer Phase mit Tabelle (Schweizer System = eine Gruppe mit allen Teams), sonst leer */
export function tableGroups(def: StageDef): { name: string; entrants: Source[]; firstPlace?: number }[] {
  if (def.type === "ROUND_ROBIN") return def.groups;
  if (def.type === "SWISS") return [{ name: t.stages.labels.swissTable, entrants: def.entrants, firstPlace: def.firstPlace }];
  return [];
}

/** Phasen mit Tabelle statt K.-o.: Unentschieden sind möglich, Plätze ergeben sich aus der Tabelle */
export const hasTable = (type: string) => type === "ROUND_ROBIN" || type === "SWISS";

/** Alle Quellen einer Phasendefinition */
export function entrantsOf(def: StageDef): Source[] {
  switch (def.type) {
    case "ROUND_ROBIN":
      return def.groups.flatMap((g) => g.entrants);
    case "KNOCKOUT":
    case "SWISS":
      return def.entrants;
    case "PAIRINGS":
      return def.pairs.flatMap((p) => [p.a, p.b]);
  }
}

export const sourceKey = (s: Source | SwissSource): string => {
  switch (s.type) {
    case "SEED":
      return `SEED:${s.rank}`;
    case "GROUP_RANK":
      return `GR:${s.stageId}:${s.group}:${s.rank}`;
    case "STAGE_RANK":
      return `SR:${s.stageId}:${s.rank}`;
    case "MATCH_WINNER":
      return `MW:${s.stageId}:${s.matchKey}`;
    case "MATCH_LOSER":
      return `ML:${s.stageId}:${s.matchKey}`;
    case "SWISS_PAIRING":
      return `SW:${s.stageId}:${s.round}:${s.match}:${s.side}`;
  }
};

/** Anzahl Teams, die eine Phase hervorbringt */
export function stageTeamCount(def: StageDef): number {
  return entrantsOf(def).length;
}

export type Analysis = {
  plans: Map<string, StagePlan>;
  issues: { stageId: string | null; message: string }[];
};

/**
 * Prüft die gesamte Phasenkette: Verweise nur auf frühere Phasen, existierende Gruppen/Plätze/Spiele,
 * jede Quelle höchstens einmal, Setzplätze passend zur Teamzahl.
 */
export function analyzeStages(stages: StageRef[], teamCount: number): Analysis {
  const sorted = [...stages].sort((a, b) => a.order - b.order);
  const plans = new Map<string, StagePlan>();
  const issues: Analysis["issues"] = [];
  const used = new Map<string, string>(); // Quelle → Phase
  const seeds = new Set<number>();

  for (const st of sorted) {
    const earlier = sorted.filter((s) => s.order < st.order);
    const byId = new Map(earlier.map((s) => [s.id, s]));
    for (const src of entrantsOf(st.def)) {
      const key = sourceKey(src);
      if (used.has(key)) issues.push({ stageId: st.id, message: E.duplicate(describeSource(src, sorted)) });
      used.set(key, st.id);
      if (src.type === "SEED") {
        if (src.rank > teamCount) issues.push({ stageId: st.id, message: E.seedTooHigh(src.rank, teamCount) });
        seeds.add(src.rank);
        continue;
      }
      const ref = byId.get(src.stageId);
      if (!ref) {
        issues.push({ stageId: st.id, message: E.unknownStage });
        continue;
      }
      if (src.type === "GROUP_RANK") {
        const group = tableGroups(ref.def)[src.group];
        if (!group) issues.push({ stageId: st.id, message: E.unknownGroup });
        else if (src.rank > group.entrants.length)
          issues.push({ stageId: st.id, message: E.rankTooHigh(describeSource(src, sorted)) });
      } else if (src.type === "STAGE_RANK") {
        if (src.rank > stageTeamCount(ref.def)) issues.push({ stageId: st.id, message: E.rankTooHigh(describeSource(src, sorted)) });
      } else {
        const plan = plans.get(ref.id);
        if (!plan?.matches.some((m) => m.key === src.matchKey)) issues.push({ stageId: st.id, message: E.unknownMatch });
      }
    }
    try {
      plans.set(st.id, buildStage(st.id, st.def));
    } catch {
      issues.push({ stageId: st.id, message: E.buildFailed });
    }
  }

  if (sorted.length > 0) {
    const missing = Array.from({ length: teamCount }, (_, i) => i + 1).filter((r) => !seeds.has(r));
    if (missing.length > 0) issues.push({ stageId: null, message: E.seedsMissing(missing.length) });
  }
  return { plans, issues };
}

/** Lesbare Bezeichnung einer Quelle, z. B. "2. Gruppe A" oder "Sieger Halbfinale 1" */
export function describeSource(
  src: Source | SwissSource,
  stages: StageRef[],
  plans?: Map<string, StagePlan>,
  currentStageId?: string,
): string {
  if (src.type === "SEED") return S.seed(src.rank);
  if (src.type === "SWISS_PAIRING") return S.swiss(src.round - 1);
  const st = stages.find((s) => s.id === src.stageId);
  const stageName = st?.name ?? "?";
  const multi = stages.length > 1;
  switch (src.type) {
    case "GROUP_RANK": {
      const groups = st ? tableGroups(st.def) : [];
      return S.groupRank(src.rank, groups.length === 1 ? stageName : (groups[src.group]?.name ?? "?"));
    }
    case "STAGE_RANK":
      return S.stageRank(src.rank, stageName);
    case "MATCH_WINNER":
    case "MATCH_LOSER": {
      const plan = plans?.get(src.stageId) ?? (st ? buildStage(st.id, st.def) : undefined);
      const m = plan?.matches.find((x) => x.key === src.matchKey);
      const label = m ? matchName(m.key, m.label, plan!) : src.matchKey;
      const where = multi && src.stageId !== currentStageId ? ` (${stageName})` : "";
      return (src.type === "MATCH_WINNER" ? S.winner : S.loser)(label) + where;
    }
  }
}

/** Name eines Spiels, bei mehreren gleichnamigen mit Nummer ("Halbfinale 2") */
export function matchName(key: string, label: string | null, plan: StagePlan): string {
  if (!label) return key;
  const same = plan.matches.filter((m) => m.label === label);
  if (same.length <= 1) return label;
  const n = same.findIndex((m) => m.key === key) + 1;
  return /\d$/.test(label) ? t.stages.labels.numbered(label, n) : `${label} ${n}`;
}

/** Alle Quellen, die eine Phase verwenden kann (aus früheren Phasen), zur Auswahl im Editor */
export function availableSources(
  stages: StageRef[],
  beforeOrder: number,
  teamCount: number,
  plans: Map<string, StagePlan>,
): { group: string; options: { source: Source; label: string }[] }[] {
  const out: { group: string; options: { source: Source; label: string }[] }[] = [];
  out.push({
    group: S.seedGroup,
    options: Array.from({ length: teamCount }, (_, i) => {
      const source: Source = { type: "SEED", rank: i + 1 };
      return { source, label: describeSource(source, stages) };
    }),
  });
  for (const st of [...stages].sort((a, b) => a.order - b.order).filter((s) => s.order < beforeOrder)) {
    const options: { source: Source; label: string }[] = [];
    const add = (source: Source) => options.push({ source, label: describeSource(source, stages, plans) });
    const groups = tableGroups(st.def);
    if (groups.length > 0) {
      groups.forEach((g, gi) => g.entrants.forEach((_, r) => add({ type: "GROUP_RANK", stageId: st.id, group: gi, rank: r + 1 })));
      if (groups.length > 1) {
        for (let r = 1; r <= stageTeamCount(st.def); r++) add({ type: "STAGE_RANK", stageId: st.id, rank: r });
      }
    } else {
      for (const m of plans.get(st.id)?.matches ?? []) {
        add({ type: "MATCH_WINNER", stageId: st.id, matchKey: m.key });
        add({ type: "MATCH_LOSER", stageId: st.id, matchKey: m.key });
      }
    }
    out.push({ group: st.name, options });
  }
  return out;
}
