import { Suspense } from "react";

/** Druckansichten: Inhalt streamt in eine leere, helle Fläche */
export default function PrintLayout({ children }: LayoutProps<"/print/t/[id]">) {
  return <Suspense fallback={<div className="force-light min-h-full bg-white" />}>{children}</Suspense>;
}
