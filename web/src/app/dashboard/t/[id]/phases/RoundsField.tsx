import { Field, Input } from "@/components/ui";
import { SWISS_MAX_ROUNDS } from "@/lib/domain/stages/types";
import { maxFreshRounds } from "@/lib/domain/swiss/pairing";
import { t } from "@/i18n/de";

const P = t.phases;

/** Rundenzahl im Schweizer System mit Hinweis, ab wann sich Begegnungen wiederholen müssen */
export function RoundsField({ value, onChange, teams }: { value: number; onChange: (n: number) => void; teams: number }) {
  const max = maxFreshRounds(teams);
  return (
    <Field label={P.rounds} htmlFor="swiss-rounds" hint={value > max ? P.roundsRepeat(max) : P.roundsHint(max)}>
      <Input
        id="swiss-rounds"
        type="number"
        min={1}
        max={SWISS_MAX_ROUNDS}
        className="w-24"
        value={value || ""}
        onChange={(e) => onChange(Math.min(SWISS_MAX_ROUNDS, Math.max(0, Math.floor(Number(e.target.value)) || 0)))}
      />
    </Field>
  );
}
