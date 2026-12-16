import type { ReactNode } from "react";

// Linien-Symbole für das Ankündigungs-Banner (Styleguide: 2 px Linie, runde Enden, kein Emoji)

export const ANNOUNCEMENT_ICONS = ["megaphone", "info", "clock", "trophy", "music", "food", "sun", "pin"] as const;
export type AnnouncementIcon = (typeof ANNOUNCEMENT_ICONS)[number];

export function isAnnouncementIcon(v: unknown): v is AnnouncementIcon {
  return typeof v === "string" && (ANNOUNCEMENT_ICONS as readonly string[]).includes(v);
}

const PATHS: Record<AnnouncementIcon, ReactNode> = {
  megaphone: (
    <>
      <path d="M8 20v8h6l16 9V11l-16 9H8Z" />
      <path d="M14 28l3 10h5l-2-9" />
      <path d="M36 18c2 1.5 3 3.5 3 6s-1 4.5-3 6" />
    </>
  ),
  info: (
    <>
      <circle cx="24" cy="24" r="17" />
      <path d="M24 22v11" />
      <circle cx="24" cy="15.5" r="0.6" fill="currentColor" />
    </>
  ),
  clock: (
    <>
      <circle cx="24" cy="24" r="17" />
      <path d="M24 14v10l7 5" />
    </>
  ),
  trophy: (
    <>
      <path d="M15 8h18v10a9 9 0 0 1-18 0V8Z" />
      <path d="M15 12H9c0 6 3 9 7 9M33 12h6c0 6-3 9-7 9" />
      <path d="M24 27v7M17 40h14M19 40l1-6h8l1 6" />
    </>
  ),
  music: (
    <>
      <path d="M18 34V10l20-4v24" />
      <circle cx="13" cy="34" r="5" />
      <circle cx="33" cy="30" r="5" />
    </>
  ),
  food: (
    <>
      <path d="M14 6v12a4 4 0 0 0 8 0V6M18 6v36" />
      <path d="M32 42V6c-4 2-6 8-6 14 0 4 2 6 6 6" />
    </>
  ),
  sun: (
    <>
      <circle cx="24" cy="24" r="8" />
      <path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.5 10.5l3.5 3.5M34 34l3.5 3.5M10.5 37.5l3.5-3.5M34 14l3.5-3.5" />
    </>
  ),
  pin: (
    <>
      <path d="M24 43s13-12.5 13-23a13 13 0 0 0-26 0c0 10.5 13 23 13 23Z" />
      <circle cx="24" cy="20" r="5" />
    </>
  ),
};

export function AnnouncementSymbol({ icon, className }: { icon: AnnouncementIcon; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[icon]}
    </svg>
  );
}
