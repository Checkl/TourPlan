"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Input, cx, inputClass } from "@/components/ui";
import { Announcement } from "@/components/public/Announcement";
import { ANNOUNCEMENT_ICONS, AnnouncementSymbol } from "@/components/public/AnnouncementIcons";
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

  const preview = { title: v.title || null, text: v.text || null, linkLabel: v.linkLabel || null, linkUrl: v.linkUrl || null, icon: v.icon || null };

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{A.title}</h2>
        <p className="mt-1 text-sm text-zinc-500">{A.hint}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Field label={A.icon}>
            <div role="radiogroup" aria-label={A.icon} className="flex flex-wrap gap-2">
              {(["", ...ANNOUNCEMENT_ICONS] as const).map((ic) => (
                <button
                  key={ic || "none"}
                  type="button"
                  role="radio"
                  aria-checked={v.icon === ic}
                  title={A.icons[ic || "none"]}
                  aria-label={A.icons[ic || "none"]}
                  onClick={() => setV({ ...v, icon: ic })}
                  className={cx(
                    "flex size-11 items-center justify-center rounded-xl border-2 text-xs font-semibold transition-colors",
                    v.icon === ic
                      ? "border-ink bg-sun text-ink"
                      : "border-zinc-300 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800",
                  )}
                >
                  {ic ? <AnnouncementSymbol icon={ic} className="size-6" /> : A.icons.none}
                </button>
              ))}
            </div>
          </Field>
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
