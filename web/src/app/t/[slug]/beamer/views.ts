export const BEAMER_VIEWS = ["felder", "tabellen", "baum", "endstand"] as const;
export type BeamerViewId = (typeof BEAMER_VIEWS)[number];
