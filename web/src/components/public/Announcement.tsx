import { LinkedText } from "@/components/LinkedText";
import { cx } from "@/components/ui";

export type AnnouncementData = {
  title: string | null;
  text: string | null;
  linkLabel: string | null;
  linkUrl: string | null;
};

export function hasAnnouncement(a: AnnouncementData): boolean {
  return !!(a.title?.trim() || a.text?.trim());
}

/** Gelbes Ankündigungs-Banner (Styleguide „Siegerehrung & Beach-Party“) */
export function Announcement({ a, className }: { a: AnnouncementData; className?: string }) {
  if (!hasAnnouncement(a)) return null;
  const external = a.linkUrl ? !a.linkUrl.startsWith("/") : false;
  return (
    <section
      className={cx(
        "flex flex-col gap-5 rounded-3xl border-2 border-ink bg-sun p-6 text-ink sm:flex-row sm:items-center sm:gap-6 sm:px-8",
        className,
      )}
    >
      <svg width="48" height="48" viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
        <path d="M18 34V10l20-4v24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="13" cy="34" r="6" fill="currentColor" />
        <circle cx="33" cy="30" r="6" fill="currentColor" />
      </svg>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {a.title && <h2 className="text-2xl leading-tight font-extrabold text-balance">{a.title}</h2>}
        {a.text && (
          // Links im gelben Banner in Tiefsee statt Türkis
          <LinkedText text={a.text} className="text-base [&_a]:text-ink [&_a]:dark:text-ink" />
        )}
      </div>
      {a.linkLabel && a.linkUrl && (
        <a
          href={a.linkUrl}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="inline-flex w-full shrink-0 items-center justify-center rounded-full bg-ink px-6 py-3 font-bold text-zinc-50 hover:bg-zinc-800 sm:w-auto"
        >
          {a.linkLabel}
        </a>
      )}
    </section>
  );
}
