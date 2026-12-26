"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/i18n/de";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };
type Mode = "prompt" | "ios" | null;

const store = () => window as unknown as { __tpInstall?: InstallPrompt | null };

function subscribe(onChange: () => void) {
  window.addEventListener("tp-install", onChange);
  return () => window.removeEventListener("tp-install", onChange);
}

function readMode(): Mode {
  // schon als App geöffnet
  if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return null;
  if (store().__tpInstall) return "prompt";
  // iPhone und iPad (meldet sich als Mac) bieten keinen Installationsknopf, nur den Weg über „Teilen“
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios ? "ios" : null;
}

/** Menüpunkt „Als App installieren“ bzw. Anleitung auf dem iPhone; sonst nichts */
export function InstallHint({ className }: { className?: string }) {
  const mode = useSyncExternalStore<Mode>(subscribe, readMode, () => null);
  if (mode === "ios") return <p className="px-3 py-2 text-sm text-zinc-500">{t.pwa.installIos}</p>;
  if (mode !== "prompt") return null;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        const e = store().__tpInstall;
        // das Angebot lässt sich nur einmal verwenden
        store().__tpInstall = null;
        void e?.prompt();
        window.dispatchEvent(new Event("tp-install"));
      }}
    >
      {t.pwa.install}
    </button>
  );
}
