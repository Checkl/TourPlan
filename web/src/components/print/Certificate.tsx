import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/components/ui";
import { t } from "@/i18n/de";

const U = t.print.certificates;

// Urkunde nach dem Styleguide (A4 quer oder hochkant). Der Text steht immer an derselben Stelle;
// ohne eigenen Hintergrund zeichnen wir die Standard-Gestaltung (Türkis-Streifen, Medaille, Konfetti, Welle),
// mit eigenem Hintergrund füllt das Bild die ganze Seite und nur der Text liegt darüber.

export type CertificateData = {
  place: number;
  team: string;
  tournament: string;
  placeDate: string; // „Musterstadt, 12.06.2027“
  signer: string | null;
  organizer: string | null;
};

export type CertificateLook = {
  portrait: boolean;
  backgroundUrl: string | null;
  logoUrl: string | null;
};

const INK = "#10302e";
const SAND = "#fbf6ec";
const TEAL = "#12a89d";
const MEDALS: Record<number, string> = { 1: "#ffd23f", 2: "#d9dee0", 3: "#e0a170" };

/** Farben exakt drucken (Browser lassen Hintergründe sonst weg) */
const exact: CSSProperties = { printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" };

/** Teamnamen je nach Länge kleiner setzen, damit sie in eine bis zwei Zeilen passen */
function nameSize(name: string, portrait: boolean): string {
  const n = name.length;
  if (n > 32) return portrait ? "24pt" : "26pt";
  if (n > 20) return portrait ? "30pt" : "32pt";
  return "42pt";
}

export function Certificate({ data, look }: { data: CertificateData; look: CertificateLook }) {
  const { portrait, backgroundUrl } = look;
  return (
    <section
      className={cx(
        "certificate relative mx-auto shrink-0 overflow-hidden bg-[#fbf6ec] font-sans text-[#10302e] shadow-lg print:shadow-none",
        portrait ? "h-[297mm] w-[210mm]" : "h-[210mm] w-[297mm]",
      )}
      style={exact}
    >
      {backgroundUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- Bild kommt aus der Datenbank (eigene Route)
        <img src={backgroundUrl} alt="" className="absolute inset-0 size-full object-cover" />
      ) : portrait ? (
        <PortraitDecor data={data} look={look} />
      ) : (
        <LandscapeDecor data={data} look={look} />
      )}
      {portrait ? <PortraitText data={data} medal={!backgroundUrl} /> : <LandscapeText data={data} />}
    </section>
  );
}

// ---------- Text ----------

function Heading({ data, center }: { data: CertificateData; center?: boolean }) {
  return (
    <div className={cx("flex flex-col gap-[2.6mm]", center && "items-center text-center")}>
      <span className="text-[11pt] font-bold tracking-[0.24em] text-[#0a6f68] uppercase">{U.heading}</span>
      <h1 className="font-display text-[76pt] leading-[0.95] font-extrabold tracking-[-0.035em]">{U.place(data.place)}</h1>
      <span className="mt-[4.5mm] text-[15pt]">{U.congrats}</span>
      <strong
        className={cx("font-display leading-[1.05] font-extrabold tracking-[-0.02em] break-words", center && "px-[4mm]")}
        style={{ fontSize: nameSize(data.team, !!center), borderBottom: `0.8mm solid ${INK}`, paddingBottom: "2mm" }}
      >
        {data.team}
      </strong>
      <span className="text-[15pt] leading-snug">{U.at(data.tournament)}</span>
    </div>
  );
}

function Signatures({ data }: { data: CertificateData }) {
  return (
    <div className="grid grid-cols-2 gap-[12mm]">
      <SignLine value={data.placeDate} label={U.placeDate} />
      <SignLine value={data.signer ?? ""} label={U.signerRole} />
    </div>
  );
}

function SignLine({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-[1.5mm] pt-[2mm]" style={{ borderTop: `0.5mm solid ${INK}` }}>
      <span className="min-h-[1.4em] text-[11pt] font-semibold">{value}</span>
      <span className="text-[10pt] text-[#5b6b69]">{label}</span>
    </div>
  );
}

/** A4 quer: Text in den rechten zwei Dritteln (links ab 90 mm ist der Motivstreifen) */
function LandscapeText({ data }: { data: CertificateData }) {
  return (
    <div className="absolute inset-y-0 right-0 left-[90mm] flex flex-col justify-between px-[19mm] pt-[19mm] pb-[25mm]">
      <Heading data={data} />
      <Signatures data={data} />
    </div>
  );
}

/** A4 hochkant: Medaille an der Kante des Motivbereichs, Text darunter mittig */
function PortraitText({ data, medal }: { data: CertificateData; medal: boolean }) {
  return (
    <>
      {medal && (
        <div className="absolute top-[66mm] left-1/2 -translate-x-1/2">
          <Medal place={data.place} ring={SAND} />
        </div>
      )}
      <div className="absolute inset-x-[19mm] top-[135mm]">
        <Heading data={data} center />
      </div>
      <div className="absolute inset-x-[19mm] top-[243mm]">
        <Signatures data={data} />
      </div>
    </>
  );
}

// ---------- Standard-Gestaltung ----------

function Medal({ place, ring }: { place: number; ring?: string }) {
  return (
    <div className="relative flex size-[58mm] items-center justify-center">
      <svg className="absolute inset-0 size-full" viewBox="0 0 220 220" aria-hidden="true">
        <circle cx="110" cy="110" r="104" fill={ring ?? "none"} stroke={INK} strokeWidth="3" strokeDasharray="2 14" strokeLinecap="round" />
        <circle cx="110" cy="110" r="86" fill={MEDALS[place] ?? "#e3f4f2"} stroke={INK} strokeWidth="3" />
      </svg>
      <span className="relative font-display text-[82pt] leading-none font-extrabold text-[#10302e]">{place}</span>
    </div>
  );
}

/** Logo oder Veranstalter-Zeile oben im Motivbereich */
function Brand({ data, look }: { data: CertificateData; look: CertificateLook }) {
  // ohne Logo und Veranstalter: Platzhalter, damit die Medaille mittig bleibt
  if (!look.logoUrl && !data.organizer) return <div aria-hidden="true" />;
  return (
    <div className="flex flex-col items-center gap-[2mm] text-center">
      {look.logoUrl && (
        <span className="rounded-[4mm] bg-[#fbf6ec] p-[2.5mm]">
          {/* eslint-disable-next-line @next/next/no-img-element -- Logo aus der Datenbank */}
          <img src={look.logoUrl} alt="" className="max-h-[20mm] max-w-[55mm] object-contain" />
        </span>
      )}
      {data.organizer && <span className="font-display text-[13pt] leading-tight font-extrabold">{data.organizer}</span>}
    </div>
  );
}

function LandscapeDecor({ data, look }: { data: CertificateData; look: CertificateLook }) {
  return (
    <>
      <svg className="absolute inset-0 size-full" viewBox="0 0 1123 794" preserveAspectRatio="none" aria-hidden="true">
        <Confetti
          items={[
            ["c", 1060, 70, 10, "#ff6b4a"],
            ["c", 1010, 40, 5, TEAL],
            ["c", 1085, 135, 6, "#ffd23f"],
            ["r", 960, 95, -30, TEAL],
            ["r", 1040, 185, 40, "#ff6b4a"],
            ["c", 440, 60, 5, "#ffd23f"],
            ["r", 520, 40, 20, "#ff6b4a"],
          ]}
        />
        <path d="M360 760 C 500 720 640 790 780 750 S 1000 715 1123 745 V794 H360Z" fill="#efe3cc" />
        <path d="M360 742 C 500 702 640 772 780 732 S 1000 697 1123 727" fill="none" stroke={TEAL} strokeWidth="3" />
      </svg>
      <div className="absolute inset-y-0 left-0 flex w-[90mm] flex-col items-center justify-between bg-[#12a89d] px-[10mm] py-[13mm] text-white" style={exact}>
        <Brand data={data} look={look} />
        <Medal place={data.place} />
        <svg width="260" height="70" viewBox="0 0 260 70" className="h-[18mm] w-[69mm]" aria-hidden="true">
          <path d="M0 20 C 40 0 80 40 130 20 S 220 0 260 20" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <path d="M0 45 C 40 25 80 65 130 45 S 220 25 260 45" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
    </>
  );
}

function PortraitDecor({ data, look }: { data: CertificateData; look: CertificateLook }) {
  return (
    <>
      <div className="absolute inset-x-0 top-0 h-[95mm] overflow-hidden bg-[#12a89d] text-white" style={exact}>
        <svg className="absolute inset-x-0 bottom-0 h-[21mm] w-full" viewBox="0 0 794 80" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 46 C 100 16 200 76 300 46 S 500 16 600 46 S 740 70 794 40 V80 H0Z" fill={SAND} />
          <path d="M0 30 C 100 0 200 60 300 30 S 500 0 600 30 S 740 54 794 24" fill="none" stroke="#ffffff" strokeWidth="3" />
        </svg>
        <div className="absolute inset-x-0 top-[12mm] flex justify-center">
          <Brand data={data} look={look} />
        </div>
      </div>
      <svg className="absolute inset-0 size-full" viewBox="0 0 794 1123" preserveAspectRatio="none" aria-hidden="true">
        <Confetti
          items={[
            ["c", 90, 430, 9, "#ff6b4a"],
            ["c", 130, 470, 5, "#ffd23f"],
            ["r", 60, 490, -30, TEAL],
            ["c", 700, 440, 6, TEAL],
            ["c", 672, 482, 9, "#ffd23f"],
            ["r", 720, 500, 35, "#ff6b4a"],
          ]}
        />
        <path d="M0 1070 C 130 1035 260 1100 400 1065 S 650 1030 794 1060 V1123 H0Z" fill="#efe3cc" />
        <path d="M0 1052 C 130 1017 260 1082 400 1047 S 650 1012 794 1042" fill="none" stroke={TEAL} strokeWidth="3" />
      </svg>
    </>
  );
}

/** Konfetti: ["c", x, y, r, Farbe] Punkt oder ["r", x, y, Drehung, Farbe] Streifen */
function Confetti({ items }: { items: ["c" | "r", number, number, number, string][] }): ReactNode {
  return items.map(([kind, x, y, v, fill], i) =>
    kind === "c" ? (
      <circle key={i} cx={x} cy={y} r={v} fill={fill} />
    ) : (
      <rect key={i} x={x} y={y} width="16" height="6" rx="3" fill={fill} transform={`rotate(${v} ${x + 8} ${y + 3})`} />
    ),
  );
}
