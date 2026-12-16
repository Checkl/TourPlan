import Image from "next/image";
import Link from "next/link";
import logo from "../../public/logo.png";
import { getCurrentUser } from "@/lib/auth/session";
import { logoutAction } from "@/app/(auth)/actions";
import { t } from "@/i18n/de";
import { ThemeToggle } from "./ThemeToggle";

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="site-header border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
        <Link
          href={user ? "/dashboard" : "/"}
          className="flex items-center gap-2.5 font-display text-2xl font-extrabold tracking-tight text-ink dark:text-zinc-50"
        >
          <Image src={logo} alt="" className="h-8 w-auto" priority />
          {t.app.name}
        </Link>
        <nav className="flex items-center gap-4 text-sm font-semibold">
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
              <span className="hidden text-zinc-500 sm:inline">{user.name}</span>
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
      </div>
    </header>
  );
}
