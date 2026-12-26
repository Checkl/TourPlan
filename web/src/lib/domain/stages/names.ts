import { t } from "@/i18n/de";
import { matchName } from "./analyze";
import type { StagePlan, StageRef } from "./types";

/** Kurzbezeichnung eines Spiels: Gruppe bzw. "Halbfinale 1", "Spiel um Platz 9", "Kreuzspiele 2", "Runde 3" */
export function matchTitle(stageId: string, key: string, stages: StageRef[], plans: Map<string, StagePlan>): string {
  const st = stages.find((s) => s.id === stageId);
  const plan = plans.get(stageId);
  const pm = plan?.matches.find((x) => x.key === key);
  if (!st || !plan || !pm) return key;
  if (st.def.type === "ROUND_ROBIN" && pm.groupIndex !== null) {
    return st.def.groups.length === 1 ? st.name : st.def.groups[pm.groupIndex].name;
  }
  if (st.def.type === "SWISS") {
    // den Phasennamen nur, wenn mehrere Phasen gleichnamige Runden haben
    const only = stages.filter((s) => s.def.type === "SWISS").length === 1;
    return only ? t.phases.round(pm.round) : `${st.name} · ${t.phases.round(pm.round)}`;
  }
  if (pm.label) return matchName(pm.key, pm.label, plan);
  return `${st.name} ${plan.matches.indexOf(pm) + 1}`;
}
