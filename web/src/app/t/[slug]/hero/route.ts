import { db } from "@/lib/db";
import { imageResponse } from "@/lib/upload";

/** Eigenes Herobild der öffentlichen Seiten (öffentlich) */
export async function GET(_req: Request, ctx: RouteContext<"/t/[slug]/hero">) {
  const { slug } = await ctx.params;
  const tr = await db.tournament.findUnique({ where: { slug }, select: { heroImage: true, heroImageType: true } });
  if (!tr?.heroImage || !tr.heroImageType) return new Response("Not found", { status: 404 });
  return imageResponse(tr.heroImage, tr.heroImageType);
}
