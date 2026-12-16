"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, cx } from "@/components/ui";
import { ImageUpload } from "@/components/ImageUpload";
import { Hero } from "@/components/public/PublicHeader";
import { ACCENT_PRESETS, DEFAULT_ACCENT, DEFAULT_PRIMARY, PRIMARY_PRESETS, accentReadable, themeStyle } from "@/lib/publicTheme";
import { t } from "@/i18n/de";
import { saveAppearanceAction } from "./appearanceActions";

const A = t.settings.appearance;

export function AppearanceCard({
  tournamentId,
  name,
  meta,
  initial,
}: {
  tournamentId: string;
  name: string;
  meta: string[];
  initial: { primary: string | null; accent: string | null; hasHero: boolean };
}) {
  const [primary, setPrimary] = useState(initial.primary ?? DEFAULT_PRIMARY);
  const [accent, setAccent] = useState(initial.accent ?? DEFAULT_ACCENT);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const heroUrl = `/dashboard/t/${tournamentId}/settings/hero`;

  const save = () =>
    start(async () => {
      setMsg(null);
      const res = await saveAppearanceAction(tournamentId, primary, accent);
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: A.saved });
    });

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{A.title}</h2>
        <p className="mt-1 text-sm text-zinc-500">{A.hint}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <ColorField label={A.primary} hint={A.primaryHint} value={primary} presets={PRIMARY_PRESETS} fallback={DEFAULT_PRIMARY} onChange={setPrimary} />
          <ColorField label={A.accent} hint={A.accentHint} value={accent} presets={ACCENT_PRESETS} fallback={DEFAULT_ACCENT} onChange={setAccent} />
          {!accentReadable(accent) && <Alert kind="warning">{A.errors.accent}</Alert>}
          <Button className="w-fit" disabled={pending} onClick={save}>
            {A.save}
          </Button>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <ImageUpload
            failedText={A.errors.failed}
            label={A.hero}
            hint={A.heroHint}
            url={heroUrl}
            field="bild"
            maxBytes={5 * 1024 * 1024}
            sizeError={A.errors.size}
            present={initial.hasHero}
            emptyText={A.heroNone}
            uploadLabel={A.heroUpload}
            removeLabel={A.heroRemove}
            previewClass="max-h-28"
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold text-zinc-500">{A.preview}</span>
          {/* Vorschau mit den gewählten (noch nicht gespeicherten) Farben */}
          <div style={themeStyle(primary, accent)} className="flex flex-col gap-3">
            <Hero name={name} meta={meta} primary={primary} imageUrl={initial.hasHero ? heroUrl : null} preview />
            <div className="flex flex-wrap items-center gap-3">
              <span className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-zinc-50">{t.publicPage.nav.overview}</span>
              <span className="text-sm font-semibold text-brand-700 underline dark:text-brand-400">Link</span>
              <span className="rounded-full border-2 border-ink bg-sun px-5 py-2 text-sm font-bold text-ink shadow-[3px_3px_0_var(--color-ink)]">
                {t.publicPage.register}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ColorField({
  label,
  hint,
  value,
  presets,
  fallback,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  presets: readonly string[];
  fallback: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            aria-pressed={value.toLowerCase() === c}
            onClick={() => onChange(c)}
            className={cx(
              "size-9 rounded-full border-2 transition-transform hover:scale-110",
              value.toLowerCase() === c ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-paper dark:border-zinc-100 dark:ring-zinc-100 dark:ring-offset-zinc-900" : "border-zinc-300 dark:border-zinc-700",
            )}
            style={{ background: c }}
          />
        ))}
        <label className="flex items-center gap-2 rounded-full border border-zinc-300 py-1 pr-3 pl-1 text-sm dark:border-zinc-700">
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0" />
          <span className="font-mono text-xs">{value}</span>
        </label>
        {value.toLowerCase() !== fallback && (
          <button type="button" className="text-sm font-semibold text-zinc-500 hover:underline" onClick={() => onChange(fallback)}>
            {A.reset}
          </button>
        )}
      </div>
    </Field>
  );
}
