import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requireTournamentAccess } from "@/lib/auth/access";
import { hasTable } from "@/lib/domain/stages/analyze";
import { t } from "@/i18n/de";
import { TournamentNav } from "./TournamentNav";

async function TournamentHeader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { role } = await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({ where: { id }, select: { name: true, status: true, slug: true } });
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">
        {tr.name}
        <span className="ml-3 align-middle text-sm font-normal text-zinc-500">{t.tournament.status[tr.status]}</span>
        {role === "ADMIN" && (
          <span className="ml-3 rounded bg-brand-100 px-2 py-0.5 align-middle text-xs font-semibold text-brand-800 dark:bg-brand-900 dark:text-brand-200" title={t.dashboard.asAdminHint}>
            {t.dashboard.asAdmin}
          </span>
        )}
      </h1>
      <Link href={`/t/${tr.slug}`} target="_blank" className="text-sm text-brand-700 hover:underline dark:text-brand-400">
        {t.tournament.publicPage} ↗
      </Link>
    </div>
  );
}

/** Reiter „Spieler:innen“ nur bei Einzelanmeldung, „Turnierbaum“ nur mit K.-o.- oder Einzelspielen */
async function NavWithMode({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireTournamentAccess(id);
  const tr = await db.tournament.findUniqueOrThrow({ where: { id }, select: { registrationMode: true, slug: true, stages: { select: { type: true } } } });
  return <TournamentNav players={tr.registrationMode === "PLAYERS"} slug={tr.slug} bracket={tr.stages.some((s) => !hasTable(s.type))} />;
}

export default function TournamentLayout({ children, params }: LayoutProps<"/dashboard/t/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:px-10">
      <Suspense fallback={<div className="mb-4 h-8 w-64 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />}>
        <TournamentHeader params={params} />
      </Suspense>
      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <Suspense fallback={<TournamentNav />}>
          <NavWithMode params={params} />
        </Suspense>
        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
