import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { publicVisibility } from "@/lib/public";
import { themeStyle } from "@/lib/publicTheme";
import { t } from "@/i18n/de";

/** Vom Turnier aus installiert, öffnet die App direkt dieses Turnier */
export async function generateMetadata({ params }: LayoutProps<"/t/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { manifest: `/t/${slug}/app.webmanifest` };
}

/**
 * Alle öffentlichen Turnierseiten: Entwürfe sind nur für die Turnierleitung sichtbar (mit Hinweis),
 * eigene Farben des Turniers als CSS-Variablen, die die Standardpalette überschreiben.
 */
export default async function PublicTournamentLayout({ children, params }: LayoutProps<"/t/[slug]">) {
  const { slug } = await params;
  const tr = await db.tournament.findUnique({ where: { slug }, select: { id: true, status: true, themePrimary: true, themeAccent: true } });
  const visibility = await publicVisibility(tr);
  if (!tr || !visibility) notFound();
  return (
    <div className="contents" style={themeStyle(tr.themePrimary, tr.themeAccent)}>
      {visibility === "preview" && (
        <p className="bg-ink px-4 py-2 text-center text-sm font-semibold text-zinc-50 dark:bg-zinc-100 dark:text-ink">{t.publicPage.draftPreview}</p>
      )}
      {children}
    </div>
  );
}
