// Service Worker: zeigt ohne Verbindung eine eigene Hinweisseite. Seiten und Spielstände werden bewusst
// NICHT zwischengespeichert – sonst sähe man veraltete Ergebnisse oder Daten eines abgemeldeten Kontos.
// Bei Änderungen an /offline die Nummer erhöhen.
const CACHE = "tourplan-offline-1";
const OFFLINE = "/offline";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.add(new Request(OFFLINE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  // nur Seitenaufrufe; alles andere (Live-Verbindung, Bilder, Aktionen) geht unverändert ins Netz
  if (e.request.mode !== "navigate" || e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
});
