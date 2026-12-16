"use client";

import { useSyncExternalStore } from "react";
import { Select } from "@/components/ui";
import { t } from "@/i18n/de";

const P = t.publicPage;
const storageKey = (slug: string) => `tourplan:team:${slug}`;
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** Auf diesem Gerät gemerktes Team (nur gültige Team-IDs) */
export function useMyTeam(slug: string, teams: { id: string }[]): [string | null, (id: string | null) => void] {
  const stored = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(storageKey(slug)),
    () => null,
  );
  const value = stored && teams.some((x) => x.id === stored) ? stored : null;
  const set = (id: string | null) => {
    if (id) localStorage.setItem(storageKey(slug), id);
    else localStorage.removeItem(storageKey(slug));
    listeners.forEach((l) => l());
  };
  return [value, set];
}

export function TeamPicker({ value, onChange, teams }: { value: string | null; onChange: (id: string | null) => void; teams: { id: string; name: string }[] }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{P.myTeam}</span>
      <Select className="max-w-xs" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">{P.noTeam}</option>
        {teams.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </Select>
      <span className="text-xs text-zinc-500">{P.myTeamHint}</span>
    </label>
  );
}
