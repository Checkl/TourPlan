import { Alert } from "@/components/ui";
import { LiveHint, LiveProvider } from "@/components/public/Live";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getPublicFinal, getPublicHeader } from "@/lib/public";
import { t } from "@/i18n/de";
import { FinalPublic } from "./FinalPublic";

const P = t.publicPage;

export default async function PublicFinalPage({
  params,
}: PageProps<"/t/[slug]/endstand">) {
  const { slug } = await params;
  const tr = await getPublicHeader(slug);
  const data = tr.schedulePublished ? await getPublicFinal(tr.id) : null;
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <PublicHeader tr={tr} />
      {data ? (
        <LiveProvider slug={tr.slug} renderedAt={data.renderedAt}>
          <LiveHint />
          <div className="mt-6">
            <FinalPublic slug={tr.slug} view={data.view} teams={data.teams} />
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
