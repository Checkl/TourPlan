import type { ComponentProps, ReactNode } from "react";
import { twMerge } from "tailwind-merge";

// Einfache, einheitliche Bausteine für Formulare und Seiten

/** Klassen zusammenführen; spätere Tailwind-Klassen überschreiben frühere (z. B. w-32 statt w-full) */
export function cx(...c: (string | false | null | undefined)[]) {
  return twMerge(c.filter(Boolean).join(" "));
}

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
// Haupt-Button: Sonnengelb mit Tiefsee-Kontur und hartem Schatten (Styleguide „Buttons & Chips“)
const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "border-2 border-ink bg-sun font-bold text-ink shadow-[3px_3px_0_var(--color-ink)] hover:-translate-y-px hover:shadow-[4px_4px_0_var(--color-ink)] active:translate-y-0 active:shadow-[1px_1px_0_var(--color-ink)] disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none dark:border-sun dark:shadow-[3px_3px_0_#000] dark:hover:shadow-[4px_4px_0_#000]",
  secondary:
    "border-2 border-ink bg-paper font-bold text-ink hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800",
  danger: "border-2 border-transparent bg-red-700 font-bold text-white hover:bg-red-800 disabled:bg-red-700/50",
  ghost: "border-2 border-transparent font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800",
};

const buttonBase = "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-sm transition disabled:cursor-not-allowed";

/** Button-Optik für Links (z. B. <Link className={buttonClass("primary")}>) */
export function buttonClass(variant: ButtonVariant = "primary", className?: string) {
  return cx(buttonBase, buttonStyles[variant], className);
}

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return (
    <button
      className={buttonClass(variant, className)}
      {...props}
    />
  );
}

export const inputClass =
  "w-full rounded-xl border border-zinc-300 bg-paper px-3 py-2 text-sm text-zinc-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputClass, className)} {...props} />;
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
      {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}

export function Checkbox({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-200">
      <input type="checkbox" className="size-4 accent-brand-600" {...props} />
      {label}
    </label>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cx(
        "rounded-3xl bg-paper p-4 sm:p-6 dark:bg-zinc-900",
        className,
      )}
      {...props}
    />
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "info" | "success" | "warning"; children: ReactNode }) {
  const styles = {
    error: "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300",
    info: "border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-800 dark:bg-brand-950 dark:text-brand-100",
    success: "border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950 dark:text-green-200",
    warning: "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100",
  }[kind];
  return <div className={cx("rounded-2xl border px-4 py-3 text-sm", styles)}>{children}</div>;
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-3xl font-extrabold">{children}</h1>
      {actions}
    </div>
  );
}
