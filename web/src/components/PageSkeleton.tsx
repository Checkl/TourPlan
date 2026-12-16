// Platzhalter, der beim Seitenwechsel sofort erscheint, bis die Daten geladen sind
export function PageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-[1600px] animate-pulse px-4 py-6 sm:px-6 sm:py-8 lg:px-10" aria-busy="true">
      <div className="mb-6 h-8 w-64 rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="h-40 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
    </main>
  );
}
