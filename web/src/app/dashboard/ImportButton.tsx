"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Alert, buttonClass } from "@/components/ui";
import { t } from "@/i18n/de";

const I = t.dashboard.import;

/** Sicherung (.json) auswählen und als neues Turnier anlegen */
export function ImportButton() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set("datei", file);
    const res = await fetch("/dashboard/import", { method: "POST", body }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (res?.ok && data?.id) {
      router.push(`/dashboard/t/${data.id}`);
      return;
    }
    setError(data?.error ?? I.errors.failed);
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
      <button type="button" disabled={busy} className={buttonClass("secondary")} title={I.hint} onClick={() => input.current?.click()}>
        {busy ? I.busy : I.button}
      </button>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
