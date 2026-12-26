"use client";

import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { t } from "@/i18n/de";
import { repairRoundAction } from "./actions";

const W = t.results.swiss;

/** Schweizer System: Hinweis, dass eine noch nicht begonnene Runde nach einer Korrektur anders gepaart würde */
export function OutdatedPairings({ tournamentId, stageId, stage, round }: { tournamentId: string; stageId: string; stage: string; round: number }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="mb-6">
      <Alert kind="info">
        <p className="font-medium">{W.outdated(stage, round)}</p>
        <p className="mb-2">{W.hint}</p>
        {error && <p className="mb-2">{error}</p>}
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await repairRoundAction(tournamentId, stageId, round);
              setError(res.error ?? null);
            })
          }
        >
          {W.repair(round)}
        </Button>
      </Alert>
    </div>
  );
}
