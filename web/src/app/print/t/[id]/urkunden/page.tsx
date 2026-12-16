import { PrintShell } from "@/components/print/PrintShell";
import { loadPrint } from "@/lib/print";
import { finalView } from "@/lib/results";
import { formatDate } from "@/lib/format";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const U = t.print.certificates;

/** Urkunden, eine A4-Seite pro Team; ?von=1&bis=3 */
export default async function CertificatesPage({ params, searchParams }: PageProps<"/print/t/[id]/urkunden">) {
  const { id } = await params;
  const sp = await searchParams;
  const { ctx, meta } = await loadPrint(id);
  const num = (v: unknown, d: number) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : d);
  const from = num(sp.von, 1);
  const to = Math.max(from, num(sp.bis, 3));
  const rows = finalView(ctx).rows.filter((r) => r.teamId && r.place !== null && r.place >= from && r.place <= to);
  const sub = [meta.startsAt ? formatDate(meta.startsAt) : null, meta.location].filter(Boolean).join(" in ");

  return (
    <PrintShell title={U.title}>
      {rows.length === 0 && <p>{U.none}</p>}
      {rows.map((r) => (
        <section
          key={r.teamId}
          className="page-break mb-10 flex h-[265mm] flex-col items-center border border-zinc-200 px-[15mm] py-[20mm] text-center print:mb-0 print:border-0"
        >
          {meta.hasLogo ? (
            // eslint-disable-next-line @next/next/no-img-element -- Logo kommt aus der Datenbank (eigene Route)
            <img src={`/print/t/${id}/logo`} alt="" className="mb-8 max-h-[40mm] max-w-[120mm] object-contain" />
          ) : (
            <div className="mb-8 h-[10mm]" />
          )}
          <div className="font-serif text-[44pt] leading-none font-bold tracking-wide">{U.heading}</div>
          <div className="mt-[22mm] text-[30pt] leading-tight font-bold">{r.name}</div>
          <div className="mt-[10mm] text-[16pt]">{U.reached}</div>
          <div className="mt-[4mm] text-[20pt] font-semibold">{ctx.tr.name}</div>
          {sub && <div className="mt-[2mm] text-[13pt] text-zinc-700">{sub}</div>}
          <div className="mt-[10mm] text-[16pt]">{U.the}</div>
          <div className="mt-[3mm] text-[40pt] leading-none font-bold">{U.place(r.place!)}</div>
          <div className="mt-auto flex w-full items-end justify-between gap-8 text-[11pt]">
            <div className="text-left text-zinc-700">{meta.printOrganizer}</div>
            <div className="w-[70mm] border-t border-zinc-900 pt-1">{meta.printSigner ?? ""}</div>
          </div>
        </section>
      ))}
    </PrintShell>
  );
}
