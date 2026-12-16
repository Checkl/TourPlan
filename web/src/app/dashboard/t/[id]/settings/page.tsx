import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { matchFormatSchema, scoringSchema } from "@/lib/domain/settings";
import { dateToLocalInput } from "@/lib/timezone";
import { SettingsClient } from "./SettingsClient";
import { AnnouncementCard } from "./AnnouncementCard";
import { isAnnouncementIcon } from "@/components/public/AnnouncementIcons";

export default async function SettingsPage({
  params,
}: PageProps<"/dashboard/t/[id]/settings">) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({
    where: { id },
    select: {
      slug: true,
      name: true,
      discipline: true,
      startsAt: true,
      location: true,
      status: true,
      matchFormat: true,
      scoring: true,
      breakMinutes: true,
      announcementTitle: true,
      announcementText: true,
      announcementLinkLabel: true,
      announcementLinkUrl: true,
      announcementIcon: true,
    },
  });
  return (
    <div className="flex flex-col gap-6">
      <SettingsClient
        tournamentId={id}
        slug={tr.slug}
        initial={{
          name: tr.name,
          discipline: tr.discipline,
          startsAt: dateToLocalInput(tr.startsAt) || null,
          location: tr.location,
          status: tr.status,
          matchFormat: matchFormatSchema.parse(tr.matchFormat),
          scoring: scoringSchema.parse(tr.scoring),
          breakMinutes: tr.breakMinutes,
        }}
      />
      <AnnouncementCard
        tournamentId={id}
        initial={{
          title: tr.announcementTitle ?? "",
          text: tr.announcementText ?? "",
          linkLabel: tr.announcementLinkLabel ?? "",
          linkUrl: tr.announcementLinkUrl ?? "",
          icon: isAnnouncementIcon(tr.announcementIcon) ? tr.announcementIcon : "",
        }}
      />
    </div>
  );
}
