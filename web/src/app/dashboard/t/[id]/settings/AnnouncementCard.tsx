"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Input, inputClass } from "@/components/ui";
import { Announcement } from "@/components/public/Announcement";
import { t } from "@/i18n/de";
import { saveAnnouncementAction, type AnnouncementInput } from "./announcementActions";

const A = t.settings.announcement;

export function AnnouncementCard({ tournamentId, initial }: { tournamentId: string; initial: Required<AnnouncementInput> }) {
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof AnnouncementInput) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  const save = () =>
    start(async () => {
      setMsg(null);
      const res = await saveAnnouncementAction(tournamentId, v);
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: A.saved });
    });

  const preview = { title: v.title || null, text: v.text || null, linkLabel: v.linkLabel || null, linkUrl: v.linkUrl || null };

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{A.title}</h2>
        <p className="mt-1 text-sm text-zinc-500">{A.hint}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Field label={A.heading} htmlFor="ann-title">
            <Input id="ann-title" value={v.title} maxLength={120} placeholder={A.headingPlaceholder} onChange={set("title")} />
          </Field>
          <Field label={A.text} hint={A.textHint} htmlFor="ann-text">
            <textarea id="ann-text" rows={3} className={inputClass} value={v.text} maxLength={1000} placeholder={A.textPlaceholder} onChange={set("text")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={A.linkLabel} htmlFor="ann-label">
              <Input id="ann-label" value={v.linkLabel} maxLength={40} placeholder={A.linkLabelPlaceholder} onChange={set("linkLabel")} />
            </Field>
            <Field label={A.linkUrl} htmlFor="ann-url">
              <Input id="ann-url" type="url" value={v.linkUrl} maxLength={500} placeholder={A.linkUrlPlaceholder} onChange={set("linkUrl")} />
            </Field>
          </div>
          <Button className="w-fit" disabled={pending} onClick={save}>
            {A.save}
          </Button>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        </div>
        {(v.title || v.text) && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold text-zinc-500">{A.preview}</span>
            <Announcement a={preview} />
          </div>
        )}
      </div>
    </Card>
  );
}
