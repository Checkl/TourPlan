import { buttonClass } from "@/components/ui";
import Link from "next/link";
import { t } from "@/i18n/de";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight">{t.app.name}</h1>
      <p className="text-lg text-zinc-600 dark:text-zinc-400">
        Turniere für Hallen- und Beachvolleyball planen, Spielpläne mit Feldern und Schiedsrichtern erstellen und
        Ergebnisse live verfolgen.
      </p>
      <Link href="/login" className={buttonClass("primary", "w-fit")}>
        {t.nav.login}
      </Link>
    </main>
  );
}
