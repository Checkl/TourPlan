"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { Alert, Button, Card, Checkbox, Field, Input, Select } from "@/components/ui";
import { availableSources, sourceKey, stageTeamCount, tableGroups } from "@/lib/domain/stages/analyze";
import {
  crossEntrants,
  crossPairs,
  fillByRank,
  fillGroupsFromSeeds,
  fillLayered,
  fillSnakeByStageRank,
  seedList,
} from "@/lib/domain/stages/fill";
import { groupName } from "@/lib/domain/stages/templates";
import type { KoPlacement, RoundRobinDef, Source, StageDef, StagePlan, StageRef } from "@/lib/domain/stages/types";
import { t } from "@/i18n/de";
import { suggestedRounds } from "@/lib/domain/swiss/pairing";
import { saveStageAction } from "./actions";
import { RoundsField } from "./RoundsField";

const P = t.phases;
const E = P.editor;

function defaultDef(type: StageDef["type"], teamCount: number): StageDef {
  if (type === "ROUND_ROBIN") return { type, legs: 1, groups: fillGroupsFromSeeds(teamCount, [groupName(0)]) };
  if (type === "KNOCKOUT") return { type, pairing: "SEEDED", placement: "ALL", entrants: seedList(teamCount) };
  if (type === "SWISS") return { type, rounds: suggestedRounds(teamCount), entrants: seedList(teamCount), firstPlace: 1 };
  return { type, pairs: [{ a: { type: "SEED", rank: 1 }, b: { type: "SEED", rank: 2 } }] };
}

export function StageEditor({
  tournamentId,
  stage,
  stages,
  plans,
  teamCount,
  onDone,
}: {
  tournamentId: string;
  stage: StageRef | null;
  stages: StageRef[];
  plans: Map<string, StagePlan>;
  teamCount: number;
  onDone: () => void;
}) {
  const [name, setName] = useState(stage?.name ?? "");
  const [def, setDef] = useState<StageDef>(stage?.def ?? defaultDef(stages.length ? "KNOCKOUT" : "ROUND_ROBIN", teamCount));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const uid = useId();

  const order = stage?.order ?? Infinity;
  const earlier = stages.filter((s) => s.order < order);
  const earlierGroups = earlier.filter((s) => s.def.type === "ROUND_ROBIN") as (StageRef & { def: RoundRobinDef })[];
  // Tabellen mit allen Teams (Schweizer System, eine Gruppe): die besten n lassen sich direkt übernehmen
  const fillRanks = (apply: (entrants: Source[]) => void) =>
    earlier.flatMap((s) => {
      const groups = tableGroups(s.def);
      if (groups.length !== 1) return [];
      const all = groups[0].entrants.length;
      return [...[4, 8, 16].filter((n) => n < all), all].map((n) => (
        <Button key={`${s.id}-top-${n}`} type="button" variant="secondary" onClick={() => apply(fillByRank(s.id, n))}>
          {E.fillRank(s.name, n, n === all)}
        </Button>
      ));
    });
  const options = useMemo(() => availableSources(stages, order, teamCount, plans), [stages, order, teamCount, plans]);
  const byKey = useMemo(() => {
    const m = new Map<string, Source>();
    options.forEach((g) => g.options.forEach((o) => m.set(sourceKey(o.source), o.source)));
    return m;
  }, [options]);

  const sourceSelect = (value: Source, onChange: (s: Source) => void) => (
    <Select value={sourceKey(value)} onChange={(e) => onChange(byKey.get(e.target.value) ?? value)}>
      {!byKey.has(sourceKey(value)) && <option value={sourceKey(value)}>{E.choose}</option>}
      {options.map((g) => (
        <optgroup key={g.group} label={g.group}>
          {g.options.map((o) => (
            <option key={sourceKey(o.source)} value={sourceKey(o.source)}>
              {o.label}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );

  const nextUnused = (): Source => options.flatMap((g) => g.options)[0]?.source ?? { type: "SEED", rank: 1 };

  function save() {
    setError(null);
    start(async () => {
      const res = await saveStageAction(tournamentId, stage?.id ?? null, name, def);
      if (res.error) setError(res.error);
      else onDone();
    });
  }

  return (
    <Card className="flex flex-col gap-4 border-brand-500">
      <h2 className="text-lg font-semibold">{stage ? E.titleEdit : E.titleNew}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={E.name} htmlFor={`${uid}-name`}>
          <Input id={`${uid}-name`} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={E.type} htmlFor={`${uid}-type`}>
          <Select id={`${uid}-type`} value={def.type} onChange={(e) => setDef(defaultDef(e.target.value as StageDef["type"], teamCount))}>
            {(["ROUND_ROBIN", "SWISS", "KNOCKOUT", "PAIRINGS"] as const).map((x) => (
              <option key={x} value={x}>
                {P.type[x]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {def.type === "ROUND_ROBIN" && (
        <RoundRobinEditor
          def={def}
          setDef={setDef}
          teamCount={teamCount}
          earlierGroups={earlierGroups}
          sourceSelect={sourceSelect}
          nextUnused={nextUnused}
        />
      )}

      {def.type === "KNOCKOUT" && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={E.pairing}>
              <Select value={def.pairing} onChange={(e) => setDef({ ...def, pairing: e.target.value as "SEEDED" | "AS_LISTED" })}>
                {(["SEEDED", "AS_LISTED"] as const).map((p) => (
                  <option key={p} value={p}>
                    {E.pairingOption[p]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={P.placement}>
              <Select value={def.placement} onChange={(e) => setDef({ ...def, placement: e.target.value as KoPlacement })}>
                {(["ALL", "THIRD", "NONE"] as const).map((p) => (
                  <option key={p} value={p}>
                    {P.placementOption[p]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={E.firstPlace}>
              <Input
                type="number"
                min={1}
                value={def.firstPlace ?? 1}
                onChange={(e) => setDef({ ...def, firstPlace: Math.max(1, Number(e.target.value) || 1) })}
              />
            </Field>
          </div>
          <QuickFill>
            <Button type="button" variant="secondary" onClick={() => setDef({ ...def, pairing: "SEEDED", entrants: seedList(teamCount) })}>
              {E.fillSeedsKo}
            </Button>
            {fillRanks((entrants) => setDef({ ...def, pairing: "SEEDED", entrants }))}
            {earlierGroups.flatMap((s) =>
              crossRanks(s.def).map((r) => (
                <Button
                  key={`${s.id}-${r}`}
                  type="button"
                  variant="secondary"
                  onClick={() => setDef({ ...def, pairing: "AS_LISTED", entrants: crossEntrants(s.id, s.def.groups.length, r) })}
                >
                  {E.fillCross(s.name, r)}
                </Button>
              )),
            )}
          </QuickFill>
          <EntrantList
            label={E.entrants}
            hint={def.pairing === "SEEDED" ? E.entrantsHintSeeded : E.entrantsHintListed}
            entrants={def.entrants}
            onChange={(entrants) => setDef({ ...def, entrants })}
            sourceSelect={sourceSelect}
            nextUnused={nextUnused}
            numbered
          />
        </>
      )}

      {def.type === "SWISS" && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <RoundsField value={def.rounds} onChange={(rounds) => setDef({ ...def, rounds })} teams={def.entrants.length} />
            <Field label={E.groupFirstPlace} htmlFor={`${uid}-first`}>
              <Input
                id={`${uid}-first`}
                type="number"
                min={1}
                className="w-24"
                value={def.firstPlace ?? ""}
                onChange={(e) => setDef({ ...def, firstPlace: e.target.value ? Math.max(1, Number(e.target.value) || 1) : undefined })}
              />
            </Field>
          </div>
          <QuickFill>
            <Button type="button" variant="secondary" onClick={() => setDef({ ...def, entrants: seedList(teamCount) })}>
              {E.fillSeedsKo}
            </Button>
            {fillRanks((entrants) => setDef({ ...def, entrants }))}
          </QuickFill>
          <EntrantList
            label={E.entrants}
            hint={E.entrantsHintSwiss}
            entrants={def.entrants}
            onChange={(entrants) => setDef({ ...def, entrants })}
            sourceSelect={sourceSelect}
            nextUnused={nextUnused}
            numbered
          />
        </>
      )}

      {def.type === "PAIRINGS" && (
        <>
          <QuickFill>
            {earlierGroups.flatMap((s) =>
              crossRanks(s.def).map((r) => (
                <Button
                  key={`${s.id}-${r}`}
                  type="button"
                  variant="secondary"
                  onClick={() => setDef({ ...def, pairs: crossPairs(s.id, s.def.groups.length, r) })}
                >
                  {E.fillCross(s.name, r)}
                </Button>
              )),
            )}
          </QuickFill>
          <Field label={E.pairs}>
            <div className="flex flex-col gap-2">
              {def.pairs.map((p, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <span className="w-6 text-xs text-zinc-500">{i + 1}.</span>
                  <div className="min-w-48 flex-1">{sourceSelect(p.a, (a) => setDef({ ...def, pairs: def.pairs.map((x, j) => (j === i ? { ...x, a } : x)) }))}</div>
                  <span className="text-xs text-zinc-500">{E.vs}</span>
                  <div className="min-w-48 flex-1">{sourceSelect(p.b, (b) => setDef({ ...def, pairs: def.pairs.map((x, j) => (j === i ? { ...x, b } : x)) }))}</div>
                  <Button type="button" variant="ghost" disabled={def.pairs.length === 1} onClick={() => setDef({ ...def, pairs: def.pairs.filter((_, j) => j !== i) })}>
                    ✕
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="secondary"
                className="w-fit"
                onClick={() => setDef({ ...def, pairs: [...def.pairs, { a: nextUnused(), b: nextUnused() }] })}
              >
                + {E.addPair}
              </Button>
            </div>
          </Field>
        </>
      )}

      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button disabled={pending} onClick={save}>
          {E.save}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          {t.common.cancel}
        </Button>
      </div>
    </Card>
  );
}

/** Plätze, die sich über Kreuz paaren lassen (1/2, 3/4 …), wenn alle Gruppen groß genug sind und die Gruppenzahl gerade ist */
function crossRanks(def: RoundRobinDef): number[] {
  if (def.groups.length < 2 || def.groups.length % 2 === 1) return [];
  const min = Math.min(...def.groups.map((g) => g.entrants.length));
  const out: number[] = [];
  for (let r = 1; r + 1 <= min; r += 2) out.push(r);
  return out;
}

function QuickFill({ children }: { children: React.ReactNode }) {
  const items = Array.isArray(children) ? children.flat().filter(Boolean) : [children];
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{E.fill}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

type SourceSelect = (value: Source, onChange: (s: Source) => void) => React.ReactNode;

function EntrantList({
  label,
  hint,
  entrants,
  onChange,
  sourceSelect,
  nextUnused,
  numbered,
}: {
  label: string;
  hint?: string;
  entrants: Source[];
  onChange: (e: Source[]) => void;
  sourceSelect: SourceSelect;
  nextUnused: () => Source;
  numbered?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex flex-col gap-1.5">
        {entrants.map((src, i) => (
          <div key={i} className="flex items-center gap-2">
            {numbered && <span className="w-6 text-right text-xs text-zinc-500">{i + 1}.</span>}
            <div className="flex-1">{sourceSelect(src, (s) => onChange(entrants.map((x, j) => (j === i ? s : x))))}</div>
            <Button type="button" variant="ghost" disabled={entrants.length <= 2} onClick={() => onChange(entrants.filter((_, j) => j !== i))}>
              ✕
            </Button>
          </div>
        ))}
        <Button type="button" variant="secondary" className="w-fit" onClick={() => onChange([...entrants, nextUnused()])}>
          + {E.addEntrant}
        </Button>
      </div>
    </Field>
  );
}

function RoundRobinEditor({
  def,
  setDef,
  teamCount,
  earlierGroups,
  sourceSelect,
  nextUnused,
}: {
  def: RoundRobinDef;
  setDef: (d: StageDef) => void;
  teamCount: number;
  earlierGroups: (StageRef & { def: RoundRobinDef })[];
  sourceSelect: SourceSelect;
  nextUnused: () => Source;
}) {
  const [count, setCount] = useState(def.groups.length);
  const names = Array.from({ length: count }, (_, i) => def.groups[i]?.name ?? groupName(i));
  const updateGroup = (i: number, patch: Partial<RoundRobinDef["groups"][number]>) =>
    setDef({ ...def, groups: def.groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) });

  return (
    <>
      <Checkbox label={E.legs} checked={def.legs === 2} onChange={(e) => setDef({ ...def, legs: e.target.checked ? 2 : 1 })} />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{E.fill}</span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            {E.fillCount}
            <Input type="number" min={1} max={32} className="w-20" value={count} onChange={(e) => setCount(Math.max(1, Math.min(32, Number(e.target.value) || 1)))} />
            {P.editor.groups}
          </label>
          <Button type="button" variant="secondary" onClick={() => setDef({ ...def, groups: fillGroupsFromSeeds(teamCount, names) })}>
            {E.fillSeeds}
          </Button>
          {earlierGroups.map((s) => (
            <Button
              key={`l-${s.id}`}
              type="button"
              variant="secondary"
              onClick={() => setDef({ ...def, groups: fillLayered(s.def, s.id, (r) => `${r}. ${s.name}`) })}
            >
              {E.fillLayered(s.name)}
            </Button>
          ))}
          {earlierGroups
            .filter((s) => s.def.groups.length > 1)
            .map((s) => (
              <Button
                key={`s-${s.id}`}
                type="button"
                variant="secondary"
                onClick={() => setDef({ ...def, groups: fillSnakeByStageRank(s.id, stageTeamCount(s.def), names) })}
              >
                {E.fillSnakeRank(s.name)}
              </Button>
            ))}
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {def.groups.map((g, gi) => (
          <div key={gi} className="flex flex-col gap-2 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="flex items-center gap-2">
              <Input value={g.name} aria-label={E.groupName} onChange={(e) => updateGroup(gi, { name: e.target.value })} />
              <Button type="button" variant="ghost" disabled={def.groups.length === 1} onClick={() => setDef({ ...def, groups: def.groups.filter((_, j) => j !== gi) })}>
                ✕
              </Button>
            </div>
            <Field label={E.groupFirstPlace}>
              <Input
                type="number"
                min={1}
                className="w-24"
                value={g.firstPlace ?? ""}
                onChange={(e) => updateGroup(gi, { firstPlace: e.target.value ? Math.max(1, Number(e.target.value) || 1) : undefined })}
              />
            </Field>
            <EntrantList
              label={E.entrants}
              entrants={g.entrants}
              onChange={(entrants) => updateGroup(gi, { entrants })}
              sourceSelect={sourceSelect}
              nextUnused={nextUnused}
            />
          </div>
        ))}
      </div>
      <Button
        type="button"
        variant="secondary"
        className="w-fit"
        onClick={() => setDef({ ...def, groups: [...def.groups, { name: groupName(def.groups.length), entrants: [nextUnused(), nextUnused()] }] })}
      >
        + {E.addGroup}
      </Button>
    </>
  );
}
