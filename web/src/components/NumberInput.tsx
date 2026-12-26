"use client";

import { useState } from "react";
import { Input } from "@/components/ui";

/**
 * Pflicht-Zahlenfeld, das beim Tippen leer oder kurz ungültig sein darf (wichtig am Handy, wo man
 * eine vorhandene Zahl erst löscht). Gültige Zahlen gelten sofort; beim Verlassen wird auf min/max
 * begrenzt, ein leeres Feld bekommt den vorherigen Wert zurück.
 */
export function NumberInput({
  value,
  onChange,
  min,
  max = Number.MAX_SAFE_INTEGER,
  className,
  id,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max?: number;
  className?: string;
  id?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [before, setBefore] = useState(value);
  const parse = (text: string) => (/^\d+$/.test(text) ? Number(text) : null);
  return (
    <Input
      id={id}
      type="number"
      inputMode="numeric"
      className={className}
      min={min}
      max={max === Number.MAX_SAFE_INTEGER ? undefined : max}
      value={draft ?? value}
      onFocus={(e) => {
        setBefore(value);
        // Zahl markieren: Lostippen ersetzt sie
        e.target.select();
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = parse(e.target.value);
        if (n !== null && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => {
        if (draft === null) return;
        const n = parse(draft);
        const next = n === null ? before : Math.max(min, Math.min(max, n));
        if (next !== value) onChange(next);
        setDraft(null);
      }}
    />
  );
}
