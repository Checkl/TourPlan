// Faire Auslosung: einzelne Spieler:innen so auf Teams verteilen, dass Geschlechter und Niveaus
// möglichst gleich verteilt sind. Rein, ohne Server-Abhängigkeiten.

export const GENDERS = ["FEMALE", "MALE", "OTHER"] as const;
export type Gender = (typeof GENDERS)[number];
export const LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export type PlayerLevel = (typeof LEVELS)[number];

export const TEAM_SIZE_MIN = 2;
export const TEAM_SIZE_MAX = 12;

/** Wohin mit Spieler:innen, wenn es nicht aufgeht? */
export const LEFTOVER_MODES = ["BIGGER", "SMALLER", "BENCH"] as const;
export type LeftoverMode = (typeof LEFTOVER_MODES)[number];

export type DrawPlayer = { id: string; gender: Gender; level: PlayerLevel | null };

/** Teamgrößen und Zahl der Spieler:innen ohne Team; null, wenn es nicht für zwei Teams reicht */
export function teamSizes(players: number, teamSize: number, mode: LeftoverMode): { sizes: number[]; bench: number } | null {
  const rest = players % teamSize;
  const teams = mode === "SMALLER" ? Math.ceil(players / teamSize) : Math.floor(players / teamSize);
  if (teams < 2) return null;
  const bench = mode === "BENCH" ? rest : 0;
  const placed = players - bench;
  const base = Math.floor(placed / teams);
  const extra = placed % teams;
  return { sizes: Array.from({ length: teams }, (_, i) => base + (i < extra ? 1 : 0)), bench };
}

const SCORE: Record<PlayerLevel, number> = { BEGINNER: 0, INTERMEDIATE: 1, ADVANCED: 2 };

// Gewichte: gleiche Anzahl je Geschlecht und je Niveau zählt am meisten, danach die Gesamtstärke
// und zuletzt die Kombination (nicht alle Fortgeschrittenen eines Teams sollen dasselbe Geschlecht haben).
const WEIGHT = { gender: 10, level: 10, strength: 2, combo: 1 };

type Feature = { weight: number; value: number[]; mean: number };

function features(players: DrawPlayer[]): Feature[] {
  const out: Feature[] = [];
  const add = (weight: number, value: number[]) => {
    const sum = value.reduce((a, b) => a + b, 0);
    // Merkmale, die niemand oder alle haben, unterscheiden nichts
    if (value.some((v) => v !== value[0])) out.push({ weight, value, mean: sum / players.length });
  };
  const is = (test: (p: DrawPlayer) => boolean) => players.map((p) => (test(p) ? 1 : 0));
  const levels = [...LEVELS, null];
  for (const g of GENDERS) add(WEIGHT.gender, is((p) => p.gender === g));
  for (const l of levels) add(WEIGHT.level, is((p) => p.level === l));
  const rated = players.filter((p) => p.level).map((p) => SCORE[p.level!]);
  if (rated.length) {
    // Nicht eingeschätzte zählen als Durchschnitt
    const avg = rated.reduce((a, b) => a + b, 0) / rated.length;
    add(WEIGHT.strength, players.map((p) => (p.level ? SCORE[p.level] : avg)));
    for (const g of GENDERS) for (const l of levels) add(WEIGHT.combo, is((p) => p.gender === g && p.level === l));
  }
  return out;
}

function shuffle<T>(list: T[], random: (max: number) => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Teams auslosen. Mehrere zufällige Startaufteilungen werden durch Tauschen verbessert, bis kein Tausch
 * die Verteilung gerechter macht; die beste gewinnt. `players` in Reihenfolge der Anmeldung:
 * Bei BENCH bleiben die zuletzt Angemeldeten ohne Team.
 */
export function drawTeams(
  players: DrawPlayer[],
  teamSize: number,
  mode: LeftoverMode,
  random: (max: number) => number,
): { teams: string[][]; bench: string[] } | null {
  const plan = teamSizes(players.length, teamSize, mode);
  if (!plan) return null;
  const { sizes, bench } = plan;
  const pool = players.slice(0, players.length - bench);
  const n = pool.length;
  const F = features(pool);
  let best: { cost: number; team: number[] } | null = null;

  for (let round = 0; round < (n > 150 ? 4 : 12); round++) {
    const slots = shuffle(sizes.flatMap((size, k) => Array<number>(size).fill(k)), random);
    const team = slots; // team[i] = Team der Person i
    // Abweichung vom Idealwert je Team und Merkmal
    const dev = sizes.map((size) => F.map((f) => -f.mean * size));
    team.forEach((k, i) => F.forEach((f, x) => (dev[k][x] += f.value[i])));
    const order = shuffle([...team.keys()], random);

    for (let improved = true; improved; ) {
      improved = false;
      for (let oi = 0; oi < n; oi++) {
        for (let oj = oi + 1; oj < n; oj++) {
          const i = order[oi];
          const j = order[oj];
          const a = team[i];
          const b = team[j];
          if (a === b) continue;
          let delta = 0;
          for (let x = 0; x < F.length; x++) {
            const d = F[x].value[j] - F[x].value[i];
            // (A+d)² − A² + (B−d)² − B²
            if (d !== 0) delta += F[x].weight * 2 * d * (dev[a][x] - dev[b][x] + d);
          }
          if (delta < -1e-9) {
            for (let x = 0; x < F.length; x++) {
              const d = F[x].value[j] - F[x].value[i];
              dev[a][x] += d;
              dev[b][x] -= d;
            }
            team[i] = b;
            team[j] = a;
            improved = true;
          }
        }
      }
    }
    const cost = dev.reduce((sum, row) => sum + row.reduce((s, v, x) => s + F[x].weight * v * v, 0), 0);
    if (!best || cost < best.cost - 1e-9) best = { cost, team: [...team] };
  }

  const teams = sizes.map((_, k) => pool.filter((_, i) => best!.team[i] === k).map((p) => p.id));
  // Größere Teams sollen nicht immer vorne stehen
  return { teams: shuffle(teams, random), bench: players.slice(n).map((p) => p.id) };
}

/** „Mia Muster-Kolb“ → „Mia M.“ für öffentliche Listen */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
