"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { t } from "@/i18n/de";
import { THEME_KEY as KEY } from "@/lib/theme";

type Choice = "system" | "light" | "dark";

function apply(choice: Choice) {
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function readChoice(): Choice {
  const c = localStorage.getItem(KEY);
  return c === "light" || c === "dark" ? c : "system";
}

const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Bei „Wie System“ einem Wechsel der Systemeinstellung folgen; Änderungen aus anderen Tabs übernehmen
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => readChoice() === "system" && apply("system");
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    apply(readChoice());
    onChange();
  };
  mq.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    mq.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

export function ThemeToggle() {
  // auf dem Server unbekannt (null), im Browser aus localStorage
  const choice = useSyncExternalStore<Choice | null>(subscribe, readChoice, () => null);

  function pick(c: Choice) {
    if (c === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, c);
    apply(c);
    listeners.forEach((l) => l());
  }

  const options: [Choice, string, ReactNode][] = [
    ["light", t.theme.light, <SunIcon key="l" />],
    ["system", t.theme.system, <MonitorIcon key="s" />],
    ["dark", t.theme.dark, <MoonIcon key="d" />],
  ];
  return (
    <div role="radiogroup" aria-label={t.theme.label} className="inline-flex rounded-full border border-zinc-300 p-0.5 dark:border-zinc-700">
      {options.map(([value, label, icon]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          aria-label={label}
          title={label}
          onClick={() => pick(value)}
          className={cx(
            "rounded-full p-1",
            choice === value
              ? "bg-ink text-zinc-50 dark:bg-zinc-100 dark:text-ink"
              : "text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100",
          )}
        >
          {icon}
        </button>
      ))}
    </div>
  );
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function SunIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

function MonitorIcon() {
  return (
    <svg {...iconProps}>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  );
}
