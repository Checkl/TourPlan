import { Alert } from "@/components/ui";
import { LiveHint, LiveProvider } from "@/components/public/Live";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getPublicHeader, getPublicResults } from "@/lib/public";
import { t } from "@/i18n/de";
import { BracketView } from "./BracketView";

const P = t.publicPage;

export default async function PublicBracketPage({
  params,
}: PageProps<"/t/[slug]/turnierbaum">) {
  const { slug } = await params;
  const tr = await getPublicHeader(slug);
  const data = tr.schedulePublished ? await getPublicResults(tr.id) : null;
  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <PublicHeader tr={tr} />
      {data ? (
        <LiveProvider slug={tr.slug} renderedAt={data.renderedAt}>
          <LiveHint />
          <div className="mt-6">
            <BracketView
              slug={tr.slug}
              brackets={data.brackets}
              teams={data.teams}
            />
          </div>
        </LiveProvider>
      ) : (
        <div className="mt-6">
          <Alert kind="info">{P.notPublished}</Alert>
        </div>
      )}
    </main>
  );
}
