import type { CSSProperties } from "react";

// Eigene Farben für die öffentlichen Turnierseiten. Aus einer Hauptfarbe wird die ganze brand-Skala gemischt,
// die Akzentfarbe ersetzt das Sonnengelb. Prüfungen sorgen dafür, dass Schrift lesbar bleibt.

export const DEFAULT_PRIMARY = "#12a89d";
export const DEFAULT_ACCENT = "#ffd23f";
const INK = "#10302e";

export const PRIMARY_PRESETS = ["#12a89d", "#1f6fd1", "#7b3fe4", "#d6336c", "#e8590c", "#2b8a3e", "#10302e"] as const;
export const ACCENT_PRESETS = ["#ffd23f", "#ff6b4a", "#ffa94d", "#8ce99a", "#74c0fc", "#f8f9fa"] as const;

export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Schrift auf der Hauptfarbe (Herobereich): weiß, außer die Farbe ist zu hell */
export const textOnPrimary = (primary: string): "light" | "dark" => (contrast(primary, "#ffffff") >= contrast(primary, INK) ? "light" : "dark");

/** Akzentfarbe trägt dunkle Schrift (Buttons, Banner): muss hell genug sein */
export const accentReadable = (accent: string) => contrast(accent, INK) >= 4.5;

/** CSS-Variablen für einen Bereich der Seite */
export function themeStyle(primary: string | null, accent: string | null): CSSProperties | undefined {
  const vars: Record<string, string> = {};
  if (isHex(primary) && primary.toLowerCase() !== DEFAULT_PRIMARY) {
    const mix = (pct: number, with_: string) => `color-mix(in oklab, ${primary} ${pct}%, ${with_})`;
    Object.assign(vars, {
      "--color-brand-50": mix(12, "white"),
      "--color-brand-100": mix(22, "white"),
      "--color-brand-200": mix(38, "white"),
      "--color-brand-300": mix(56, "white"),
      "--color-brand-400": mix(78, "white"),
      "--color-brand-500": primary,
      "--color-brand-600": mix(84, "black"),
      "--color-brand-700": mix(66, "black"),
      "--color-brand-800": mix(52, "black"),
      "--color-brand-900": mix(40, "black"),
      "--color-brand-950": mix(28, "black"),
    });
  }
  if (isHex(accent) && accent.toLowerCase() !== DEFAULT_ACCENT) vars["--color-sun"] = accent;
  return Object.keys(vars).length ? (vars as CSSProperties) : undefined;
}
