"use client";

import { Card } from "@/components/ui";
import { FinalTable } from "@/components/FinalTable";
import { TeamPicker, useMyTeam } from "@/components/public/MyTeam";
import type { FinalView } from "@/lib/results";
import { t } from "@/i18n/de";

const F = t.final;

export function FinalPublic({ slug, view, teams }: { slug: string; view: Pick<FinalView, "rows" | "complete">; teams: { id: string; name: string }[] }) {
  const [me, setMe] = useMyTeam(slug, teams);
  return (
    <div className="flex flex-col gap-6">
      <TeamPicker value={me} onChange={setMe} teams={teams} />
      <Card className="flex flex-col gap-3 p-4">
        <h2 className="text-lg font-semibold">{view.complete ? F.complete : F.provisional}</h2>
        <FinalTable rows={view.rows} highlight={me} />
      </Card>
    </div>
  );
}
