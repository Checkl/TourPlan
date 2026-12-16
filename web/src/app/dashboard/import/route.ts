import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/session";
import { importTournament, parseBackup } from "@/lib/import";
import { sameOrigin } from "@/lib/upload";
import { t } from "@/i18n/de";

const E = t.dashboard.import.errors;
const MAX = 20 * 1024 * 1024;

/** Sicherung (JSON aus dem Export) hochladen und als neues Turnier anlegen; Formularfeld „datei“ */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: E.failed }, { status: 403 });
  const user = await requireUser();
  const form = await req.formData().catch(() => null);
  const file = form?.get("datei");
  if (!(file instanceof File)) return Response.json({ error: E.failed }, { status: 400 });
  if (file.size > MAX) return Response.json({ error: E.size }, { status: 400 });

  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    return Response.json({ error: E.format }, { status: 400 });
  }
  const parsed = parseBackup(json);
  if ("error" in parsed) return Response.json({ error: E[parsed.error] }, { status: 400 });
  try {
    const id = await importTournament(parsed.data, user.id);
    revalidatePath("/dashboard");
    return Response.json({ id });
  } catch (e) {
    console.error("Import fehlgeschlagen", e);
    return Response.json({ error: E.invalid }, { status: 400 });
  }
}
