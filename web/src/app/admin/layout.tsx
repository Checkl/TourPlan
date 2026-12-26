import { PageTitle } from "@/components/ui";
import { t } from "@/i18n/de";
import { AdminNav } from "./AdminNav";

/** Rahmen der Verwaltung. Die Rechte prüft jede Seite selbst (requireAdmin), das Layout zeigt keine Daten. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <PageTitle>{t.admin.title}</PageTitle>
      <AdminNav />
      {children}
    </main>
  );
}
