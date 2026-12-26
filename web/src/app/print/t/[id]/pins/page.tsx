import { PrintShell } from "@/components/print/PrintShell";
import { ensurePins, loadPins } from "@/lib/results";
import { loadPrint } from "@/lib/print";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const P = t.print.pins;

/** Zettel zum Ausschneiden: je Team der PIN zum Bestätigen der Ergebnisse */
export default async function PinSlipsPage({ params }: PageProps<"/print/t/[id]/pins">) {
  const { id } = await params;
  const { ctx } = await loadPrint(id);
  const active = ctx.tr.confirmWithPin && ctx.tr.resultEntryMode === "CODES";
  if (active) await ensurePins(id);
  const pins = active ? await loadPins(id) : [];
  return (
    <PrintShell title={P.title}>
      {pins.length === 0 && <p>{active ? P.none : P.off}</p>}
      <div className="grid grid-cols-2">
        {pins.map((x) => (
          <section key={x.id} className="avoid-break flex flex-col gap-1 border border-dashed border-zinc-400 p-5">
            <div className="text-xs text-zinc-600">{ctx.tr.name}</div>
            <h2 className="text-lg font-bold">{x.name}</h2>
            <div className="text-xs">{P.label}</div>
            <div className="font-mono text-3xl font-bold tracking-widest">{x.pin}</div>
            <p className="text-xs text-zinc-600">{P.explain}</p>
          </section>
        ))}
      </div>
    </PrintShell>
  );
}
