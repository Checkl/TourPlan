import { buttonClass } from "@/components/ui";
import Image from "next/image";
import Link from "next/link";
import logo from "../../public/logo.png";
import { t } from "@/i18n/de";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col justify-center gap-4 px-4 py-16 sm:px-6 lg:px-10">
      <Image src={logo} alt="" className="h-24 w-auto" priority />
      <h1 className="text-5xl font-extrabold">{t.app.name}</h1>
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
