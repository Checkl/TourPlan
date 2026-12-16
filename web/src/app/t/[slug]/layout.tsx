import { db } from "@/lib/db";
import { themeStyle } from "@/lib/publicTheme";

/** Eigene Farben des Turniers für alle öffentlichen Seiten (als CSS-Variablen, die die Standardpalette überschreiben) */
export default async function PublicTournamentLayout({ children, params }: LayoutProps<"/t/[slug]">) {
  const { slug } = await params;
  const tr = await db.tournament.findUnique({ where: { slug }, select: { themePrimary: true, themeAccent: true } });
  const style = tr ? themeStyle(tr.themePrimary, tr.themeAccent) : undefined;
  return (
    <div className="contents" style={style}>
      {children}
    </div>
  );
}
