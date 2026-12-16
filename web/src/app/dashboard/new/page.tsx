import { requireUser } from "@/lib/auth/session";
import { PageTitle } from "@/components/ui";
import { t } from "@/i18n/de";
import { Wizard } from "./Wizard";

export default async function NewTournamentPage() {
  await requireUser();
  return (
    <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <PageTitle>{t.wizard.title}</PageTitle>
      <Wizard />
    </main>
  );
}
