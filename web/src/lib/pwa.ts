import type { MetadataRoute } from "next";
import { t } from "@/i18n/de";

// Installierbare App (PWA): Manifest für TourPlan insgesamt und je Turnier, siehe auch public/sw.js

/** Hintergrund des Kopfbereichs, damit die Statusleiste des Handys dazu passt (zinc-50 / zinc-950 in globals.css) */
export const APP_COLORS = { light: "#f6efe3", dark: "#0b2422" };

export function appManifest({ name, start }: { name: string; start: string }): MetadataRoute.Manifest {
  return {
    id: start,
    name,
    short_name: name,
    description: t.app.tagline,
    lang: "de",
    start_url: start,
    // immer die ganze Seite, damit Anmelden, Bezahlen und Ergebniseingabe in der App bleiben
    scope: "/",
    display: "standalone",
    background_color: APP_COLORS.light,
    theme_color: APP_COLORS.light,
    icons: [
      { src: "/icons/app-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/app-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/app-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

export function manifestResponse(manifest: MetadataRoute.Manifest): Response {
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json; charset=utf-8" } });
}

/** Läuft vor React: merkt sich das Installationsangebot von Chrome/Android für den Menüpunkt (InstallHint) */
export const INSTALL_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__tpInstall=e;dispatchEvent(new Event("tp-install"))});addEventListener("appinstalled",function(){window.__tpInstall=null;dispatchEvent(new Event("tp-install"))})`;
