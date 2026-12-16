"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { t } from "@/i18n/de";
import { ANNOUNCEMENT_ICONS } from "@/components/public/AnnouncementIcons";

const E = t.settings.announcement.errors;
const opt = (max: number) => z.string().trim().max(max);

const schema = z
  .object({
    title: opt(120),
    text: opt(1000),
    linkLabel: opt(40),
    icon: z.union([z.literal(""), z.enum(ANNOUNCEMENT_ICONS)]),
    linkUrl: opt(500).refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), { message: E.url }),
  })
  .refine((d) => !d.linkLabel === !d.linkUrl, { message: E.linkBoth });

export type AnnouncementInput = z.input<typeof schema>;

/** Ankündigung für die öffentliche Übersichtsseite speichern (leere Felder = nichts anzeigen) */
export async function saveAnnouncementAction(tournamentId: string, input: AnnouncementInput): Promise<{ error?: string }> {
  await requireTournamentAccess(tournamentId);
  const p = schema.safeParse(input);
  if (!p.success) return { error: p.error.issues[0]?.message };
  const d = p.data;
  const tr = await db.tournament.update({
    where: { id: tournamentId },
    data: {
      announcementTitle: d.title || null,
      announcementText: d.text || null,
      announcementLinkLabel: d.linkLabel || null,
      announcementLinkUrl: d.linkUrl || null,
      announcementIcon: d.icon || null,
    },
    select: { slug: true },
  });
  revalidatePath(`/t/${tr.slug}`);
  return {};
}
