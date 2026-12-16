import { db } from "@/lib/db";
import { imageResponse } from "@/lib/upload";
import { publicVisibility } from "@/lib/public";

/** Eigenes Herobild der öffentlichen Seiten (öffentlich) */
export async function GET(_req: Request, ctx: RouteContext<"/t/[slug]/hero">) {
  const { slug } = await ctx.params;
  const tr = await db.tournament.findUnique({ where: { slug }, select: { id: true, status: true, heroImage: true, heroImageType: true } });
  if (!(await publicVisibility(tr)) || !tr?.heroImage || !tr.heroImageType) return new Response("Not found", { status: 404 });
  return imageResponse(tr.heroImage, tr.heroImageType);
}
