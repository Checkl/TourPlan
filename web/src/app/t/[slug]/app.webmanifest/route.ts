import { db } from "@/lib/db";
import { publicVisibility } from "@/lib/public";
import { appManifest, manifestResponse } from "@/lib/pwa";

/** Eigener App-Eintrag je Turnier: heißt wie das Turnier und öffnet direkt dessen Seite */
export async function GET(_req: Request, ctx: RouteContext<"/t/[slug]/app.webmanifest">) {
  const { slug } = await ctx.params;
  const tr = await db.tournament.findUnique({ where: { slug }, select: { id: true, status: true, name: true } });
  if (!tr || !(await publicVisibility(tr))) return new Response("Not found", { status: 404 });
  return manifestResponse(appManifest({ name: tr.name, start: `/t/${slug}` }));
}
