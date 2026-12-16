import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { CSV_FILES, buildBackup, buildCsv, exportFileName, type CsvFile } from "@/lib/export";

/** Download: /export/<teams|spielplan|tabellen|endstand>.csv oder /export/sicherung.json (nur Turnierleitung) */
export async function GET(_req: Request, ctx: RouteContext<"/dashboard/t/[id]/export/[file]">) {
  const { id, file } = await ctx.params;
  await requireTournamentAccess(id);
  const { slug } = await db.tournament.findUniqueOrThrow({ where: { id }, select: { slug: true } });
  const headers = (type: string, name: string) => ({
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${name}"`,
    "Cache-Control": "no-store",
  });

  if (file === "sicherung.json") {
    const data = await buildBackup(id);
    return new Response(JSON.stringify(data, null, 2), { headers: headers("application/json; charset=utf-8", exportFileName(slug, "sicherung", "json")) });
  }
  const base = file.replace(/\.csv$/, "");
  if (file.endsWith(".csv") && (CSV_FILES as readonly string[]).includes(base)) {
    const csv = await buildCsv(id, base as CsvFile);
    return new Response(csv, { headers: headers("text/csv; charset=utf-8", exportFileName(slug, base, "csv")) });
  }
  return new Response("Not found", { status: 404 });
}
