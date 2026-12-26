import { APP_COLORS } from "@/lib/pwa";
import { t } from "@/i18n/de";

const O = t.pwa.offline;

/** Seite ohne Verbindung; der Service Worker legt sie bei der Installation ab, daher ohne externe Dateien */
export function GET() {
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${O.title} · ${t.app.name}</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;box-sizing:border-box;text-align:center;font:16px/1.5 system-ui,sans-serif;background:${APP_COLORS.light};color:#10302e}h1{margin:0;font-size:26px}p{margin:0;max-width:24rem}button{margin-top:12px;padding:12px 24px;border-radius:999px;border:2px solid #10302e;background:#ffd23f;color:#10302e;font:bold 16px system-ui,sans-serif}@media(prefers-color-scheme:dark){body{background:${APP_COLORS.dark};color:#f6efe3}}</style></head>
<body><h1>${O.title}</h1><p>${O.body}</p><button onclick="location.reload()">${O.retry}</button><script>addEventListener("online",function(){location.reload()})</script></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
