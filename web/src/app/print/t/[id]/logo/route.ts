import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { imageResponse, readImageUpload, sameOrigin } from "@/lib/upload";
import { t } from "@/i18n/de";

const E = t.print.settings.errors;
const MAX = 1024 * 1024;

/** Urkunden-Logo ausliefern (nur Turnierleitung) */
export async function GET(_req: Request, ctx: RouteContext<"/print/t/[id]/logo">) {
  const { id } = await ctx.params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUnique({ where: { id }, select: { printLogo: true, printLogoType: true } });
  if (!tr?.printLogo || !tr.printLogoType) return new Response("Not found", { status: 404 });
  return imageResponse(tr.printLogo, tr.printLogoType);
}

/** Logo hochladen (Formularfeld „logo“) */
export async function POST(req: Request, ctx: RouteContext<"/print/t/[id]/logo">) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  await requireTournamentAccess(id);
  const up = await readImageUpload(req, "logo", MAX);
  if ("error" in up) return Response.json({ error: E[up.error] }, { status: 400 });
  await db.tournament.update({ where: { id }, data: { printLogo: up.bytes, printLogoType: up.type } });
  revalidatePath(`/dashboard/t/${id}/print`);
  return Response.json({ ok: true });
}

export async function DELETE(req: Request, ctx: RouteContext<"/print/t/[id]/logo">) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  await requireTournamentAccess(id);
  await db.tournament.update({ where: { id }, data: { printLogo: null, printLogoType: null } });
  revalidatePath(`/dashboard/t/${id}/print`);
  return Response.json({ ok: true });
}
