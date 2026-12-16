import { cx } from "@/components/ui";
import { t } from "@/i18n/de";

const P = t.publicPage;

/** „Fragen zum Turnier?“ mit der Kontaktadresse der Turnierleitung (mailto) */
export function ContactNote({ email, className }: { email: string | null; className?: string }) {
  if (!email) return null;
  return (
    <div className={cx("flex items-center gap-3 rounded-2xl bg-paper px-4 py-3 text-sm dark:bg-zinc-900", className)}>
      <svg viewBox="0 0 24 24" className="size-6 shrink-0 text-brand-700 dark:text-brand-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </svg>
      <p className="min-w-0">
        <span className="font-semibold">{P.questions}</span> {P.writeTo}{" "}
        <a href={`mailto:${email}`} className="font-semibold break-all text-brand-700 underline dark:text-brand-400">
          {email}
        </a>
      </p>
    </div>
  );
}
