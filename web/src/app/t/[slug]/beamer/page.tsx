import { LiveProvider } from "@/components/public/Live";
import { getPublicHeader, getPublicResults } from "@/lib/public";
import { t } from "@/i18n/de";
import { BeamerView } from "./BeamerView";
import { BEAMER_VIEWS, type BeamerViewId } from "./views";

/**
 * Beamer: oben die Felder (laufende und nächste Spiele), darunter wechselnd Tabellen, Turnierbaum und Endstand.
 * ?zeige=felder,tabellen,baum,endstand schränkt die Ansichten ein.
 */
export default async function BeamerPage({ params, searchParams }: PageProps<"/t/[slug]/beamer">) {
  const { slug } = await params;
  const { zeige } = await searchParams;
  const tr = await getPublicHeader(slug);
  if (!tr.schedulePublished) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950 p-8 text-2xl text-zinc-300">
        {t.publicPage.notPublished}
      </div>
    );
  }
  const data = await getPublicResults(tr.id);
  const wanted = typeof zeige === "string" ? zeige.split(",").filter((v): v is BeamerViewId => (BEAMER_VIEWS as readonly string[]).includes(v)) : [];
  return (
    <LiveProvider slug={tr.slug} renderedAt={data.renderedAt}>
      <BeamerView
        name={tr.name}
        views={wanted.length ? wanted : [...BEAMER_VIEWS]}
        courts={data.courts}
        matches={data.matches}
        tables={data.tables}
        brackets={data.brackets}
        final={{ rows: data.final.rows, complete: data.final.complete }}
      />
    </LiveProvider>
  );
}
