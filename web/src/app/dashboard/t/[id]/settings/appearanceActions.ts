"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { DEFAULT_ACCENT, DEFAULT_PRIMARY, accentReadable, isHex } from "@/lib/publicTheme";
import { t } from "@/i18n/de";

const E = t.settings.appearance.errors;

/** Haupt- und Akzentfarbe der öffentlichen Seiten speichern (Standardfarbe = null) */
export async function saveAppearanceAction(tournamentId: string, primary: string, accent: string): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  if (!isHex(primary) || !isHex(accent)) return { error: E.color };
  if (!accentReadable(accent)) return { error: E.accent };
  const norm = (v: string, def: string) => (v.toLowerCase() === def ? null : v.toLowerCase());
  const tr = await db.tournament.update({
    where: { id: tournamentId },
    data: { themePrimary: norm(primary, DEFAULT_PRIMARY), themeAccent: norm(accent, DEFAULT_ACCENT) },
    select: { slug: true },
  });
  revalidatePath(`/t/${tr.slug}`, "layout");
  return {};
}
