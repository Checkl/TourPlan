import { Alert } from "@/components/ui";
import { LiveHint, LiveProvider } from "@/components/public/Live";
import { PublicHeader } from "@/components/public/PublicHeader";
import { getPublicHeader, getPublicResults } from "@/lib/public";
import { t } from "@/i18n/de";
import { ScheduleView, type DayView } from "./ScheduleView";

const P = t.publicPage;

export default async function PublicSchedulePage({
  params,
}: PageProps<"/t/[slug]/spielplan">) {
  const { slug } = await params;
  const tr = await getPublicHeader(slug);
  if (!tr.schedulePublished) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <PublicHeader tr={tr} />
        <div className="mt-6">
          <Alert kind="info">{P.notPublished}</Alert>
        </div>
      </main>
    );
  }
  const data = await getPublicResults(tr.id);

  // nach Tag und Zeitfenster gruppieren (Spiele sind nach Spielnummer sortiert)
  const days: DayView[] = [];
  for (const m of data.matches) {
    const day = m.day ?? "";
    let d = days.find((x) => x.day === day);
    if (!d) {
      const label = day
        ? new Date(`${day}T12:00:00`).toLocaleDateString("de-DE", {
            weekday: "long",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          })
        : "";
      d = { day, label, slots: [] };
      days.push(d);
    }
    const time = m.time ?? "–";
    let s = d.slots.find((x) => x.time === time);
    if (!s) d.slots.push((s = { time, matches: [] }));
    s.matches.push(m);
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <PublicHeader tr={tr} />
      <LiveProvider slug={tr.slug} renderedAt={data.renderedAt}>
        <LiveHint />
        <div className="mt-6">
          <ScheduleView
            slug={tr.slug}
            days={days}
            teams={data.teams}
            showDays={days.length > 1 || days[0]?.day !== ""}
          />
        </div>
      </LiveProvider>
    </main>
  );
}
