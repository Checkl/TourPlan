import { FinalTable } from "@/components/FinalTable";
import { PrintHeader, PrintShell } from "@/components/print/PrintShell";
import { loadPrint } from "@/lib/print";
import { finalView } from "@/lib/results";
import { formatDate } from "@/lib/format";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

/** Endplatzierung als Liste */
export default async function FinalPrintPage({ params }: PageProps<"/print/t/[id]/endstand">) {
  const { id } = await params;
  const { ctx, meta } = await loadPrint(id);
  const view = finalView(ctx);
  const sub = [meta.startsAt ? formatDate(meta.startsAt) : null, meta.location].filter(Boolean).join(" · ");
  return (
    <PrintShell title={t.print.final.title}>
      <PrintHeader tournament={ctx.tr.name} title={view.complete ? t.final.complete : t.print.final.title} sub={sub || undefined} />
      <div className="text-base [&_table]:max-w-none">
        <FinalTable rows={view.rows} />
      </div>
    </PrintShell>
  );
}
