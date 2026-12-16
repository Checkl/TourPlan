import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { imageResponse, readImageUpload, sameOrigin } from "@/lib/upload";
import { t } from "@/i18n/de";

const E = t.print.settings.errors;
const MAX = 5 * 1024 * 1024;

/** Eigener Urkunden-Hintergrund (nur Turnierleitung) */
export async function GET(_req: Request, ctx: RouteContext<"/print/t/[id]/hintergrund">) {
  const { id } = await ctx.params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUnique({ where: { id }, select: { certBackground: true, certBackgroundType: true } });
  if (!tr?.certBackground || !tr.certBackgroundType) return new Response("Not found", { status: 404 });
  return imageResponse(tr.certBackground, tr.certBackgroundType);
}

/** Hintergrund hochladen (Formularfeld „bild“) */
export async function POST(req: Request, ctx: RouteContext<"/print/t/[id]/hintergrund">) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  await requireTournamentAccess(id);
  const up = await readImageUpload(req, "bild", MAX);
  if ("error" in up) return Response.json({ error: up.error === "size" ? E.bgSize : E[up.error] }, { status: 400 });
  await db.tournament.update({ where: { id }, data: { certBackground: up.bytes, certBackgroundType: up.type } });
  revalidatePath(`/dashboard/t/${id}/print`);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/print/t/[id]/hintergrund">) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  await requireTournamentAccess(id);
  await db.tournament.update({ where: { id }, data: { certBackground: null, certBackgroundType: null } });
  revalidatePath(`/dashboard/t/${id}/print`);
  return Response.json({ ok: true });
}
