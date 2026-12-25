import { LinkedText } from "@/components/LinkedText";
import { t } from "@/i18n/de";

/** Vorschau der Hinweise, wie sie im Anmeldeformular stehen */
export function NotesPreview({ text }: { text: string | null }) {
  if (!text?.trim()) return null;
  return (
    <div className="rounded-md border border-dashed border-zinc-300 p-3 dark:border-zinc-700">
      <p className="mb-1 text-xs text-zinc-500">{t.registration.notesPreview}</p>
      <LinkedText text={text} className="text-sm text-zinc-700 dark:text-zinc-300" />
    </div>
  );
}
