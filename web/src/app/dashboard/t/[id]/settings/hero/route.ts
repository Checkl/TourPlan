import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { imageResponse, readImageUpload, sameOrigin } from "@/lib/upload";
import { t } from "@/i18n/de";

const E = t.settings.appearance.errors;
const MAX = 5 * 1024 * 1024;

async function refresh(id: string) {
  const { slug } = await db.tournament.findUniqueOrThrow({ where: { id }, select: { slug: true } });
  revalidatePath(`/t/${slug}`, "layout");
  revalidatePath(`/dashboard/t/${id}/settings`);
}

/** Herobild für die Vorschau in den Einstellungen */
export async function GET(_req: Request, ctx: RouteContext<"/dashboard/t/[id]/settings/hero">) {
  const { id } = await ctx.params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUnique({ where: { id }, select: { heroImage: true, heroImageType: true } });
  if (!tr?.heroImage || !tr.heroImageType) return new Response("Not found", { status: 404 });
  return imageResponse(tr.heroImage, tr.heroImageType);
}

/** Herobild hochladen (Formularfeld „bild“, max. 5 MB) */
export async function POST(req: Request, ctx: RouteContext<"/dashboard/t/[id]/settings/hero">) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  await requireTournamentAccess(id);
  const up = await readImageUpload(req, "bild", MAX);
  if ("error" in up) return Response.json({ error: E[up.error] }, { status: 400 });
  await db.tournament.update({ where: { id }, data: { heroImage: up.bytes, heroImageType: up.type } });
  await refresh(id);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/dashboard/t/[id]/settings/hero">) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  await requireTournamentAccess(id);
  await db.tournament.update({ where: { id }, data: { heroImage: null, heroImageType: null } });
  await refresh(id);
  return Response.json({ ok: true });
}
