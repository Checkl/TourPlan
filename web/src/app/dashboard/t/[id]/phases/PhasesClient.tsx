"use client";

import { useMemo, useState, useTransition } from "react";
import { Alert, Button, Card, Field, Select, cx } from "@/components/ui";
import { buildStage } from "@/lib/domain/stages/build";
import { describeSource, matchName } from "@/lib/domain/stages/analyze";
import { groupSizes, type TemplateInfo } from "@/lib/domain/stages/templates";
import { maxFreshRounds, suggestedRounds } from "@/lib/domain/swiss/pairing";
import type { KoPlacement, PlannedSlot, StagePlan, StageRef } from "@/lib/domain/stages/types";
import { t } from "@/i18n/de";
import { applyTemplateAction, deleteAllStagesAction, deleteStageAction, drawAction, swapDrawAction } from "./actions";
import { StageEditor } from "./StageEditor";
import { RoundsField } from "./RoundsField";

const P = t.phases;

type Props = {
  tournamentId: string;
  stages: StageRef[];
  teamCount: number;
  issues: { stageId: string | null; message: string }[];
  templates: TemplateInfo[];
  draw: { teamId: string; name: string }[];
  drawStale: boolean;
  locked: boolean;
  scheduled: boolean;
};

export function PhasesClient(props: Props) {
  const { tournamentId, stages, teamCount, issues, templates, draw, drawStale, locked, scheduled } = props;
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [showTemplates, setShowTemplates] = useState(stages.length === 0);
  const plans = useMemo(() => new Map(stages.map((s) => [s.id, buildStage(s.id, s.def)])), [stages]);
  // Setzplatz → Teamname für die Anzeige
  const seedName = (src: PlannedSlot["source"]) => (src.type === "SEED" ? draw[src.rank - 1]?.name : undefined);
  const label = (src: PlannedSlot["source"], currentStageId?: string) => {
    const base = describeSource(src, stages, plans, currentStageId);
    const team = seedName(src);
    return team ? `${team} (${base})` : base;
  };

  if (teamCount < 2) return <Alert kind="info">{P.errors.tooFewTeams}</Alert>;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{stages.length ? P.teamsCount(teamCount) : P.intro(teamCount)}</p>
        {!locked && stages.length > 0 && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setShowTemplates((s) => !s)}>
              {P.templates}
            </Button>
            <StartOver tournamentId={tournamentId} />
          </div>
        )}
      </div>

      {locked && <Alert kind="info">{P.errors.hasResults}</Alert>}
      {!locked && scheduled && <Alert kind="info">{t.schedule.phasesChanged}</Alert>}
      {!locked && showTemplates && (
        <TemplatePicker tournamentId={tournamentId} templates={templates} teamCount={teamCount} replacing={stages.length > 0} onDone={() => setShowTemplates(false)} />
      )}

      {stages.length > 0 && (
        <Alert kind={issues.length ? "error" : "success"}>
          {issues.length ? (
            <>
              <p className="mb-1 font-medium">{P.issuesTitle}</p>
              <ul className="list-disc pl-5">
                {issues.map((i, n) => (
                  <li key={n}>
                    {i.stageId && <strong>{stages.find((s) => s.id === i.stageId)?.name}: </strong>}
                    {i.message}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            P.noIssues
          )}
        </Alert>
      )}

      {stages.length > 0 && <DrawCard tournamentId={tournamentId} draw={draw} stale={drawStale} locked={locked} />}

      {stages.map((st) =>
        editing === st.id ? (
          <StageEditor
            key={st.id}
            tournamentId={tournamentId}
            stage={st}
            stages={stages}
            plans={plans}
            teamCount={teamCount}
            onDone={() => setEditing(null)}
          />
        ) : (
          <StageCard
            key={st.id}
            tournamentId={tournamentId}
            stage={st}
            plan={plans.get(st.id)!}
            label={label}
            locked={locked}
            onEdit={() => setEditing(st.id)}
          />
        ),
      )}

      {!locked &&
        (editing === "new" ? (
          <StageEditor tournamentId={tournamentId} stage={null} stages={stages} plans={plans} teamCount={teamCount} onDone={() => setEditing(null)} />
        ) : (
          <Button variant="secondary" className="w-fit" onClick={() => setEditing("new")}>
            + {P.addStage}
          </Button>
        ))}
    </div>
  );
}

// ---------- Vorlagen ----------

function TemplatePicker({
  tournamentId,
  templates,
  teamCount,
  replacing,
  onDone,
}: {
  tournamentId: string;
  templates: TemplateInfo[];
  teamCount: number;
  replacing: boolean;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState(templates[0]?.id);
  const tpl = templates.find((x) => x.id === selected);
  const [groups, setGroups] = useState<number>(tpl?.groupOptions[0] ?? 1);
  const [placement, setPlacement] = useState<KoPlacement>("ALL");
  const [rounds, setRounds] = useState(suggestedRounds(teamCount));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const choose = (id: TemplateInfo["id"]) => {
    setSelected(id);
    const next = templates.find((x) => x.id === id);
    // sinnvolle Standardwahl: Gruppen mit ca. 4 Teams
    const opts = next?.groupOptions ?? [];
    setGroups(opts.length ? opts.reduce((best, g) => (Math.abs(teamCount / g - 4) < Math.abs(teamCount / best - 4) ? g : best), opts[0]) : 1);
  };

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-semibold">{P.templates}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {templates.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => choose(x.id)}
            className={cx(
              "rounded-md border p-4 text-left text-sm transition-colors",
              x.id === selected
                ? "border-brand-500 bg-brand-50 dark:bg-brand-950"
                : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600",
            )}
          >
            <div className="mb-1 font-medium">{x.name}</div>
            <div className="text-zinc-600 dark:text-zinc-400">{x.description}</div>
          </button>
        ))}
      </div>
      {tpl && (
        <div className="flex flex-wrap gap-4">
          {tpl.groupOptions.length > 0 && (
            <Field label={P.groupsCount}>
              <Select value={groups} onChange={(e) => setGroups(Number(e.target.value))}>
                {tpl.groupOptions.map((g) => (
                  <option key={g} value={g}>
                    {P.groupsOption(g, [...new Set(groupSizes(teamCount, g))].join("/"))}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {tpl.usesRounds && <RoundsField value={rounds} onChange={setRounds} teams={teamCount} />}
          {tpl.usesPlacement && (
            <Field label={P.placement}>
              <Select value={placement} onChange={(e) => setPlacement(e.target.value as KoPlacement)}>
                {(["ALL", "THIRD", "NONE"] as const).map((p) => (
                  <option key={p} value={p}>
                    {P.placementOption[p]}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      <div className="flex items-center gap-3">
        <Button
          disabled={!tpl || pending}
          onClick={() =>
            start(async () => {
              const res = await applyTemplateAction(tournamentId, { id: tpl!.id, groups, placement, rounds });
              if (res.error) setError(res.error);
              else onDone();
            })
          }
        >
          {P.apply}
        </Button>
        {replacing && <span className="text-xs text-zinc-500">{P.applyReplace}</span>}
      </div>
    </Card>
  );
}

function StartOver({ tournamentId }: { tournamentId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  if (!confirming)
    return (
      <Button variant="ghost" className="text-red-700 dark:text-red-400" onClick={() => setConfirming(true)}>
        {P.startOver}
      </Button>
    );
  return (
    <span className="flex items-center gap-2 text-sm">
      {P.startOverConfirm}
      <Button variant="danger" disabled={pending} onClick={() => start(async () => void (await deleteAllStagesAction(tournamentId)))}>
        {t.common.yes}
      </Button>
      <Button variant="ghost" onClick={() => setConfirming(false)}>
        {t.common.no}
      </Button>
    </span>
  );
}

// ---------- Auslosung ----------

function DrawCard({
  tournamentId,
  draw,
  stale,
  locked,
}: {
  tournamentId: string;
  draw: { teamId: string; name: string }[];
  stale: boolean;
  locked: boolean;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const click = (i: number) => {
    if (locked) return;
    if (picked === null) return setPicked(i);
    if (picked === i) return setPicked(null);
    const a = picked;
    setPicked(null);
    start(async () => void (await swapDrawAction(tournamentId, a, i)));
  };
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{P.draw}</h2>
        {!locked && (
          <Button variant="secondary" disabled={pending} onClick={() => start(async () => void (await drawAction(tournamentId)))}>
            {P.redraw}
          </Button>
        )}
      </div>
      <p className="text-xs text-zinc-500">{P.drawHint}</p>
      {stale && <Alert kind="info">{P.drawStale}</Alert>}
      {draw.length === 0 ? (
        <p className="text-sm text-zinc-500">{P.noTeams}</p>
      ) : (
        <ol className="grid gap-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {draw.map((d, i) => (
            <li key={d.teamId}>
              <button
                type="button"
                disabled={pending || locked}
                onClick={() => click(i)}
                className={cx(
                  "flex w-full items-center gap-2 rounded px-2 py-1 text-left",
                  picked === i ? "bg-ink text-zinc-50 dark:bg-zinc-100 dark:text-ink" : "hover:bg-zinc-100 dark:hover:bg-zinc-800",
                )}
              >
                <span className="w-6 text-right text-xs opacity-70">{i + 1}.</span>
                {d.name}
              </button>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

// ---------- Strukturansicht einer Phase ----------

function StageCard({
  tournamentId,
  stage,
  plan,
  label,
  locked,
  onEdit,
}: {
  tournamentId: string;
  stage: StageRef;
  plan: StagePlan;
  label: (s: PlannedSlot["source"], currentStageId?: string) => string;
  locked: boolean;
  onEdit: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const slotSource = (key: string) => plan.slots.find((s) => s.key === key)!.source;
  const def = stage.def;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{stage.name}</h2>
          <p className="text-xs text-zinc-500">
            {P.type[def.type]}
            {def.type === "KNOCKOUT" && ` · ${P.placementOption[def.placement]}`}
            {def.type === "SWISS" && ` · ${P.roundsCount(def.rounds)}`} · {P.matches(plan.matches.length)}
          </p>
        </div>
        {!locked && (
          <div className="flex gap-1">
            <Button variant="ghost" onClick={onEdit}>
              {P.edit}
            </Button>
            <Button
              variant="ghost"
              className="text-red-700 dark:text-red-400"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await deleteStageAction(tournamentId, stage.id);
                  if (res.error) setError(res.error);
                })
              }
            >
              {P.delete}
            </Button>
          </div>
        )}
      </div>
      {error && <Alert>{error}</Alert>}

      {def.type === "ROUND_ROBIN" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {def.groups.map((g, gi) => (
            <div key={gi} className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
              <h3 className="mb-2 text-sm font-semibold">{g.name}</h3>
              <ol className="list-decimal pl-5 text-sm">
                {g.entrants.map((src, i) => (
                  <li key={i}>{label(src)}</li>
                ))}
              </ol>
              <p className="mt-2 text-xs text-zinc-500">{P.matches(plan.matches.filter((m) => m.groupIndex === gi).length)}</p>
            </div>
          ))}
        </div>
      )}

      {def.type === "SWISS" && (
        <div className="flex flex-col gap-3 text-sm">
          <div className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
            <h3 className="mb-2 font-semibold">{P.swissFirstRound}</h3>
            <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {plan.matches
                .filter((m) => m.round === 1)
                .map((m) => (
                  <li key={m.key}>
                    {label(slotSource(m.slotA))} – {label(slotSource(m.slotB))}
                  </li>
                ))}
            </ul>
            {def.entrants.length % 2 === 1 && <p className="mt-2 text-zinc-500">{P.swissBye(label(def.entrants[def.entrants.length - 1]))}</p>}
          </div>
          {def.rounds > 1 && <p className="text-zinc-600 dark:text-zinc-400">{P.swissNext}</p>}
          {def.rounds > maxFreshRounds(def.entrants.length) && <Alert kind="info">{P.roundsRepeat(maxFreshRounds(def.entrants.length))}</Alert>}
        </div>
      )}

      {(def.type === "KNOCKOUT" || def.type === "PAIRINGS") && (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {[...new Set(plan.matches.map((m) => m.round))].map((round) => (
            <div key={round} className="flex w-72 shrink-0 flex-col gap-2">
              {def.type === "KNOCKOUT" && <h3 className="text-xs font-semibold text-zinc-500 uppercase">{P.round(round)}</h3>}
              {plan.matches
                .filter((m) => m.round === round)
                .map((m) => (
                  <div key={m.key} className="rounded-md border border-zinc-200 p-2 text-sm dark:border-zinc-800">
                    <div className="mb-1 text-xs text-zinc-500">{matchName(m.key, m.label, plan)}</div>
                    <div>{label(slotSource(m.slotA), stage.id)}</div>
                    <div className="text-xs text-zinc-400">{t.phases.editor.vs}</div>
                    <div>{label(slotSource(m.slotB), stage.id)}</div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
