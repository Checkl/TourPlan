import type { ReactNode } from "react";
import { Card } from "@/components/ui";

export function AuthCard({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-start justify-center px-4 py-16">
      <Card className="w-full max-w-sm">
        <h1 className="mb-2 text-xl font-bold">{title}</h1>
        {intro && <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">{intro}</p>}
        {children}
      </Card>
    </main>
  );
}
