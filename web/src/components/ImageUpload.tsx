"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button, Field, buttonClass } from "@/components/ui";

/** Bild hochladen/entfernen über eine Route mit GET/POST/DELETE (Formularfeld props.field) */
export function ImageUpload(props: {
  failedText: string;
  label: string;
  hint: string;
  url: string;
  field: string;
  maxBytes: number;
  sizeError: string;
  present: boolean;
  emptyText: string;
  uploadLabel: string;
  removeLabel: string;
  previewClass: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [pending, start] = useTransition();

  const upload = (file: File) =>
    start(async () => {
      setError(null);
      if (file.size > props.maxBytes) return setError(props.sizeError);
      const fd = new FormData();
      fd.set(props.field, file);
      const res = await fetch(props.url, { method: "POST", body: fd }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { error?: string } | null;
      if (!res?.ok) return setError(body?.error ?? props.failedText);
      setVersion((v) => v + 1);
      router.refresh();
    });
  const remove = () =>
    start(async () => {
      await fetch(props.url, { method: "DELETE" });
      router.refresh();
    });

  return (
    <Field label={props.label} hint={props.hint}>
      <div className="flex flex-col gap-2">
        {props.present ? (
          // eslint-disable-next-line @next/next/no-img-element -- Bild aus der Datenbank
          <img src={`${props.url}?v=${version}`} alt="" className={`${props.previewClass} w-fit rounded-lg border border-zinc-200 bg-white object-contain p-1`} />
        ) : (
          <p className="text-sm text-zinc-500">{props.emptyText}</p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className={buttonClass("secondary", "cursor-pointer")}>
            {props.uploadLabel}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) upload(f);
              }}
            />
          </label>
          {props.present && (
            <Button variant="ghost" disabled={pending} onClick={remove}>
              {props.removeLabel}
            </Button>
          )}
        </div>
        {error && <Alert>{error}</Alert>}
      </div>
    </Field>
  );
}
