import { db } from "@/lib/db";
import { subscribeLive } from "@/lib/live";
import { publicVisibility } from "@/lib/public";

/** Server-Sent Events: Live-Spielstände und Hinweise auf geänderte Ergebnisse für veröffentlichte Turniere */
export async function GET(req: Request, ctx: RouteContext<"/t/[slug]/live">) {
  const { slug } = await ctx.params;
  const tr = await db.tournament.findUnique({ where: { slug }, select: { id: true, status: true, schedulePublished: true } });
  if (!tr?.schedulePublished || !(await publicVisibility(tr))) return new Response("Not found", { status: 404 });

  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const write = (chunk: string) => {
        try {
          controller.enqueue(enc.encode(chunk));
        } catch {
          cleanup();
        }
      };
      write("retry: 5000\nevent: hello\ndata: {}\n\n");
      const unsubscribe = subscribeLive(tr.id, (e) => write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
      // Verbindung offen halten (Proxys schließen ruhige Verbindungen)
      const ping = setInterval(() => write(": ping\n\n"), 25_000);
      cleanup = () => {
        unsubscribe();
        clearInterval(ping);
        try {
          controller.close();
        } catch {
          // bereits geschlossen
        }
      };
      req.signal.addEventListener("abort", () => cleanup());
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
