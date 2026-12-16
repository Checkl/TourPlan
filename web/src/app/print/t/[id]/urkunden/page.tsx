import { Certificate } from "@/components/print/Certificate";
import { PrintShell } from "@/components/print/PrintShell";
import { loadPrint } from "@/lib/print";
import { finalView } from "@/lib/results";
import { formatDate } from "@/lib/format";
import { t } from "@/i18n/de";

// Druckansichten öffnen sich in einem eigenen Tab – keine Prüfung auf sofortige Navigation
export const instant = false;

const U = t.print.certificates;

/** Urkunden, eine A4-Seite pro Team (quer oder hochkant, ohne Rand); ?von=1&bis=3, ?vorschau=1 */
export default async function CertificatesPage({ params, searchParams }: PageProps<"/print/t/[id]/urkunden">) {
  const { id } = await params;
  const sp = await searchParams;
  const { ctx, meta } = await loadPrint(id);
  const num = (v: unknown, d: number) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : d);
  const from = num(sp.von, 1);
  const to = Math.max(from, num(sp.bis, 3));
  // ?vorschau=1: Beispiel-Urkunde, auch bevor Platzierungen feststehen
  const rows =
    sp.vorschau === "1"
      ? [{ teamId: "vorschau", place: 1, name: U.sampleTeam }]
      : finalView(ctx).rows.filter((r) => r.teamId && r.place !== null && r.place >= from && r.place <= to);
  const portrait = meta.certOrientation === "PORTRAIT";
  const placeDate = [meta.location, meta.startsAt ? formatDate(meta.startsAt) : null].filter(Boolean).join(", ");
  const look = {
    portrait,
    backgroundUrl: meta.hasBackground ? `/print/t/${id}/hintergrund` : null,
    logoUrl: meta.hasLogo ? `/print/t/${id}/logo` : null,
  };

  return (
    <PrintShell title={U.title} wide>
      {/* Urkunden randlos und in der gewählten Ausrichtung drucken */}
      <style>{`@page { size: A4 ${portrait ? "portrait" : "landscape"}; margin: 0; } @media print { .certificate { break-after: page; } }`}</style>
      {rows.length === 0 && <p>{U.none}</p>}
      {rows.map((r) => (
        <Certificate
          key={r.teamId}
          look={look}
          data={{ place: r.place!, team: r.name, tournament: ctx.tr.name, placeDate, signer: meta.printSigner, organizer: meta.printOrganizer }}
        />
      ))}
    </PrintShell>
  );
}
