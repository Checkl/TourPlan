"use client";

import { useState, useTransition } from "react";
import { Alert, Button, inputClass } from "@/components/ui";
import { NotesPreview } from "@/components/NotesPreview";
import { NOTES_MAX } from "@/lib/domain/registrationNotes";
import { t } from "@/i18n/de";
import { saveDefaultNotesAction } from "./actions";

export function DefaultNotesForm({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <textarea
        rows={6}
        className={inputClass}
        aria-label={t.admin.notesTitle}
        placeholder={t.registration.notesPlaceholder}
        maxLength={NOTES_MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <NotesPreview text={text} />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <Button
        className="w-fit"
        disabled={pending}
        onClick={() => {
          setMsg(null);
          start(async () => {
            const res = await saveDefaultNotesAction(text);
            setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: t.registration.saved });
          });
        }}
      >
        {t.common.save}
      </Button>
    </div>
  );
}
