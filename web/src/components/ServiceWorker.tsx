"use client";

import { useEffect } from "react";

/** Meldet den Service Worker an (nur im Produktivbetrieb, in der Entwicklung würde er stören) */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("Service Worker nicht verfügbar", e));
  }, []);
  return null;
}
