import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { t } from "@/i18n/de";

const E = t.print.settings.errors;
const MAX = 1024 * 1024;
const TYPES: Record<string, (b: Uint8Array) => boolean> = {
  "image/png": (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
};

/** Schreibzugriffe nur von der eigenen Seite (Schutz gegen fremde Formulare) */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return !!origin && !!host && new URL(origin).host === host;
}

/** Urkunden-Logo ausliefern (nur Turnierleitung) */
export async function GET(_req: Request, ctx: RouteContext<"/print/t/[id]/logo">) {
  const { id } = await ctx.params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUnique({ where: { id }, select: { printLogo: true, printLogoType: true } });
  if (!tr?.printLogo || !tr.printLogoType) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(tr.printLogo), {
    headers: { "Content-Type": tr.printLogoType, "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" },
  });
}

/** Logo hochladen (Formularfeld „logo“) */
export async function POST(req: Request, ctx: RouteContext<"/print/t/[id]/logo">) {
  const { id } = await ctx.params;
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  await requireTournamentAccess(id);
  const form = await req.formData().catch(() => null);
  const file = form?.get("logo");
  if (!(file instanceof File)) return Response.json({ error: E.failed }, { status: 400 });
  if (file.size > MAX) return Response.json({ error: E.size }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Typ anhand des Dateiinhalts prüfen, nicht nur der Angabe des Browsers
  const type = Object.keys(TYPES).find((k) => TYPES[k](bytes));
  if (!type) return Response.json({ error: E.type }, { status: 400 });
  await db.tournament.update({ where: { id }, data: { printLogo: bytes, printLogoType: type } });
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
