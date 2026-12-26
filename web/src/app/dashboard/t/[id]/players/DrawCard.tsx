"use client";

import { useState, useTransition } from "react";
import { Alert, Button, Card, Field, Input, Select } from "@/components/ui";
import { GENDERS, LEFTOVER_MODES, LEVELS, TEAM_SIZE_MAX, TEAM_SIZE_MIN, teamSizes, type LeftoverMode } from "@/lib/domain/playerDraw";
import { t } from "@/i18n/de";
import { applyDrawAction, clearDrawAction, drawAction } from "./actions";
import type { PlayerRow } from "./PlayersClient";

const P = t.players;
const M = P.manage;

/** „2 Frauen · 2 Männer · 2× Fortgeschritten“ */
export function mixText(members: Pick<PlayerRow, "gender" | "level">[]): string {
  const levels = [...LEVELS].reverse().map((l) => ({ n: members.filter((x) => x.level === l).length, label: P.level[l] }));
  const genders = GENDERS.map((g) => ({ n: members.filter((x) => x.gender === g).length, text: P.genderCount[g] }));
  return [...genders.filter((x) => x.n).map((x) => x.text(x.n)), ...levels.filter((x) => x.n).map((x) => `${x.n}× ${x.label}`)].join(" · ");
}

export function DrawCard({
  tournamentId,
  teamSize,
  players,
  teams,
  locked,
  hasStages,
}: {
  tournamentId: string;
  teamSize: number;
  /** nur bestätigte */
  players: PlayerRow[];
  teams: { id: string; name: string }[];
  /** schon Spiele begonnen: keine neue Auslosung mehr */
  locked: boolean;
  hasStages: boolean;
}) {
  const [size, setSize] = useState(String(teamSize));
  const [mode, setMode] = useState<LeftoverMode>("BIGGER");
  const [drawn, setProposal] = useState<{ teams: string[][]; bench: string[]; key: string } | null>(null);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Ein Vorschlag gilt nur für genau die Anmeldungen, aus denen er entstanden ist
  const key = players.map((x) => x.id).sort().join();
  const proposal = drawn?.key === key ? drawn : null;

  const n = Number(size);
  const validSize = Number.isInteger(n) && n >= TEAM_SIZE_MIN && n <= TEAM_SIZE_MAX;
  const plan = validSize ? teamSizes(players.length, n, mode) : null;
  const uneven = validSize && players.length % n !== 0;
  const unrated = players.filter((x) => !x.level).length;
  const byId = new Map(players.map((x) => [x.id, x]));

  const draw = () =>
    start(async () => {
      setError(null);
      const res = await drawAction(tournamentId, n, mode);
      if ("error" in res) setError(res.error);
      else setProposal({ ...res, key: [...res.teams.flat(), ...res.bench].sort().join() });
    });
  const apply = () =>
    start(async () => {
      setError(null);
      const res = await applyDrawAction(tournamentId, proposal!.teams, n);
      if (res.error) setError(res.error);
      setProposal(null);
    });
  const clear = () =>
    start(async () => {
      const res = await clearDrawAction(tournamentId);
      setClearing(false);
      if (res.error) setError(res.error);
    });

  const cards = proposal
    ? proposal.teams.map((ids, i) => ({ key: String(i), name: M.teamName(i + 1), members: ids.flatMap((id) => byId.get(id) ?? []) }))
    : teams.map((x) => ({ key: x.id, name: x.name, members: players.filter((p) => p.teamId === x.id) }));
  const without = proposal ? proposal.bench.flatMap((id) => byId.get(id) ?? []) : teams.length ? players.filter((x) => !x.teamId) : [];

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{M.drawTitle}</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{M.drawIntro}</p>
      </div>
      <p className="text-sm">
        <span className="font-medium">{M.available(players.length)}</span>
        {players.length > 0 && `: ${mixText(players)}`}
      </p>
      {players.length > 0 && unrated > 0 && unrated < players.length && <p className="text-xs text-zinc-500">{M.unrated(unrated)}</p>}

      {locked ? (
        <Alert kind="info">{M.errors.locked}</Alert>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <Field label={M.teamSize} htmlFor="draw-size">
              <Input
                id="draw-size"
                className="w-24"
                type="number"
                min={TEAM_SIZE_MIN}
                max={TEAM_SIZE_MAX}
                value={size}
                onChange={(e) => {
                  setSize(e.target.value);
                  setProposal(null);
                }}
              />
            </Field>
            {uneven && (
              <Field label={M.leftover} htmlFor="draw-leftover">
                <Select
                  id="draw-leftover"
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value as LeftoverMode);
                    setProposal(null);
                  }}
                >
                  {LEFTOVER_MODES.map((m) => (
                    <option key={m} value={m}>
                      {M.leftoverMode[m]}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{plan ? M.plan(plan.sizes, plan.bench) : M.errors.tooFew}</p>
          {teams.length > 0 && !proposal && <Alert kind="warning">{hasStages ? M.redrawStages : M.redraw}</Alert>}
        </>
      )}
      {error && <Alert>{error}</Alert>}

      {proposal && <Alert kind="info">{M.proposal}</Alert>}
      {cards.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
            <li key={c.key} className="rounded-2xl bg-zinc-100 p-4 dark:bg-zinc-800">
              <p className="font-semibold">{c.name}</p>
              <p className="text-xs text-zinc-500">{mixText(c.members)}</p>
              <ul className="mt-2 text-sm">
                {c.members.map((x) => (
                  <li key={x.id}>
                    {x.name}
                    {x.level && <span className="text-xs text-zinc-500"> · {P.level[x.level]}</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {without.length > 0 && (
        <p className="text-sm">
          <span className="font-medium">{P.noTeamYet}:</span> {without.map((x) => x.name).join(", ")}
        </p>
      )}

      {!locked && (
        <div className="flex flex-wrap items-center gap-2">
          {proposal && (
            <Button disabled={pending} onClick={apply}>
              {M.apply}
            </Button>
          )}
          <Button variant={proposal || teams.length ? "secondary" : "primary"} disabled={pending || !plan} onClick={draw}>
            {proposal ? M.again : teams.length ? M.drawNew : M.draw}
          </Button>
          {proposal ? (
            <Button variant="ghost" disabled={pending} onClick={() => setProposal(null)}>
              {M.discard}
            </Button>
          ) : (
            teams.length > 0 &&
            (clearing ? (
              <span className="flex flex-wrap items-center gap-2 text-sm">
                {M.clearConfirm}
                <Button variant="danger" disabled={pending} onClick={clear}>
                  {t.common.yes}
                </Button>
                <Button variant="ghost" onClick={() => setClearing(false)}>
                  {t.common.no}
                </Button>
              </span>
            ) : (
              <Button variant="ghost" className="text-red-700 dark:text-red-400" onClick={() => setClearing(true)}>
                {M.clear}
              </Button>
            ))
          )}
        </div>
      )}
    </Card>
  );
}
