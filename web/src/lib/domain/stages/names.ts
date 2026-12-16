import { matchName } from "./analyze";
import type { StagePlan, StageRef } from "./types";

/** Kurzbezeichnung eines Spiels: Gruppe bzw. "Halbfinale 1", "Spiel um Platz 9", "Kreuzspiele 2" */
export function matchTitle(stageId: string, key: string, stages: StageRef[], plans: Map<string, StagePlan>): string {
  const st = stages.find((s) => s.id === stageId);
  const plan = plans.get(stageId);
  const pm = plan?.matches.find((x) => x.key === key);
  if (!st || !plan || !pm) return key;
  if (st.def.type === "ROUND_ROBIN" && pm.groupIndex !== null) {
    return st.def.groups.length === 1 ? st.name : st.def.groups[pm.groupIndex].name;
  }
  if (pm.label) return matchName(pm.key, pm.label, plan);
  return `${st.name} ${plan.matches.indexOf(pm) + 1}`;
}
