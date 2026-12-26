import Image from "next/image";
import Link from "next/link";
import logo from "../../public/logo.png";
import { getCurrentUser } from "@/lib/auth/session";
import { logoutAction } from "@/app/(auth)/actions";
import { t } from "@/i18n/de";
import { InstallHint } from "./InstallHint";
import { MobileMenu } from "./MobileMenu";
import { ThemeToggle } from "./ThemeToggle";

const menuItem = "rounded-xl px-3 py-2.5 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800";

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="site-header border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Link
          href={user ? "/dashboard" : "/"}
          className="flex items-center gap-2.5 font-display text-2xl font-extrabold tracking-tight text-ink dark:text-zinc-50"
        >
          <Image src={logo} alt="" className="h-8 w-auto" priority />
          {t.app.name}
        </Link>
        {/* breite Bildschirme: Links nebeneinander */}
        <nav className="hidden items-center gap-5 text-sm font-semibold md:flex">
          <ThemeToggle />
          {user ? (
            <>
              <Link href="/dashboard" className="hover:underline">
                {t.nav.dashboard}
              </Link>
              {user.isAdmin && (
                <Link href="/admin" className="hover:underline">
                  {t.nav.admin}
                </Link>
              )}
              <Link href="/konto" className="text-zinc-500 hover:underline" title={t.nav.account}>
                {user.name}
              </Link>
              <form action={logoutAction}>
                <button className="hover:underline">{t.nav.logout}</button>
              </form>
            </>
          ) : (
            <Link href="/login" className="hover:underline">
              {t.nav.login}
            </Link>
          )}
        </nav>
        {/* Handy: Menü-Button */}
        <MobileMenu>
          {user ? (
            <>
              <span className="px-3 pt-1 pb-2 text-sm text-zinc-500">{user.name}</span>
              <Link href="/konto" className={menuItem}>
                {t.nav.account}
              </Link>
              <Link href="/dashboard" className={menuItem}>
                {t.nav.dashboard}
              </Link>
              {user.isAdmin && (
                <Link href="/admin" className={menuItem}>
                  {t.nav.admin}
                </Link>
              )}
              <form action={logoutAction}>
                <button className={`${menuItem} w-full text-left`}>{t.nav.logout}</button>
              </form>
            </>
          ) : (
            <Link href="/login" className={menuItem}>
              {t.nav.login}
            </Link>
          )}
          <InstallHint className={`${menuItem} w-full text-left`} />
          <div className="mt-2 border-t border-zinc-200 px-3 pt-3 dark:border-zinc-800">
            <ThemeToggle />
          </div>
        </MobileMenu>
      </div>
    </header>
  );
}
