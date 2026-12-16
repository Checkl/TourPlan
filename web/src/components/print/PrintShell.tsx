import type { ReactNode } from "react";
import { PrintButtons } from "./PrintButtons";

/** Rahmen jeder Druckansicht: immer hell, Werkzeugleiste nur am Bildschirm */
export function PrintShell({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className="force-light min-h-full bg-white text-zinc-900">
      <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-2">
        <span className="text-sm font-medium">{title}</span>
        <PrintButtons />
      </div>
      <div className={wide ? "flex flex-col gap-8 overflow-x-auto px-4 py-8 print:block print:p-0" : "mx-auto max-w-[190mm] px-4 py-6 print:max-w-none print:p-0"}>
        {children}
      </div>
    </div>
  );
}

/** Kopf einer Druckseite: Turnier, Titel, Datum/Ort */
export function PrintHeader({ tournament, title, sub, right }: { tournament: string; title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4 border-b-2 border-zinc-900 pb-2">
      <div>
        <div className="text-sm text-zinc-600">{tournament}</div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {sub && <div className="text-sm text-zinc-600">{sub}</div>}
      </div>
      {right}
    </div>
  );
}
