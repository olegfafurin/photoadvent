import { normalizeUsername } from "./username";

export interface PlayerMeta {
  displayName?: string;
  bonusPoints?: number;
}

export interface AdventDay {
  day: number;
  date: string;
  photo: string;
  hint?: string;
  postUrl?: string;
  country: string | null;
  flag?: string;
  winners: string[];
}

export interface AdventQuizData {
  title: string;
  subtitle: string;
  seasonLabel: string;
  hostHandle?: string;
  submitGuessUrl?: string;
  totalDays: number;
  players?: Record<string, PlayerMeta>;
  days: AdventDay[];
}

export interface RankedPlayer {
  handle: string;
  displayName?: string;
  score: number;
  correctDays: number[];
  firstSolveCount: number;
}

export type MedalTier = "gold" | "silver" | "bronze";

export interface MedalRow {
  medal: MedalTier;
  rank: 1 | 2 | 3;
  score: number | null;
  players: RankedPlayer[];
}

export interface OtherStandingTier {
  rank: number;
  score: number;
  players: RankedPlayer[];
}

export interface LeaderboardSummary {
  medals: [MedalRow, MedalRow, MedalRow];
  otherTiers: OtherStandingTier[];
  totalPlayers: number;
}

export interface DaySolver {
  handle: string;
  isFirstSolver: boolean;
}

export function getOrderedSolvers(winners: string[]): DaySolver[] {
  const seen = new Set<string>();
  const solvers: DaySolver[] = [];
  for (const rawWinner of winners) {
    const handle = normalizeUsername(rawWinner);
    if (!handle || seen.has(handle)) continue;
    seen.add(handle);
    solvers.push({
      handle,
      isFirstSolver: solvers.length === 0,
    });
  }
  return solvers;
}

export function computeLeaderboard(data: AdventQuizData): LeaderboardSummary {
  const playerMap = new Map<string, RankedPlayer>();
  const playersMeta = data.players ?? {};

  const ensurePlayer = (rawHandle: string): RankedPlayer | null => {
    const handle = normalizeUsername(rawHandle);
    if (!handle) return null;
    let existing = playerMap.get(handle);
    if (!existing) {
      const meta = playersMeta[handle] ?? playersMeta[`@${handle}`] ?? {};
      existing = {
        handle,
        displayName: meta.displayName,
        score: typeof meta.bonusPoints === "number" ? meta.bonusPoints : 0,
        correctDays: [],
        firstSolveCount: 0,
      };
      playerMap.set(handle, existing);
    }
    return existing;
  };

  for (const [key] of Object.entries(playersMeta)) {
    ensurePlayer(key);
  }

  for (const day of data.days) {
    for (const solver of getOrderedSolvers(day.winners ?? [])) {
      const player = ensurePlayer(solver.handle);
      if (player) {
        player.score += 1;
        player.correctDays.push(day.day);
        if (solver.isFirstSolver) {
          player.firstSolveCount += 1;
        }
      }
    }
  }

  const activePlayers = [...playerMap.values()]
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || a.handle.localeCompare(b.handle));

  // Group players sharing the same score into distinct score tiers
  const scoreTiers: Array<{ score: number; players: RankedPlayer[] }> = [];
  for (const player of activePlayers) {
    const lastTier = scoreTiers[scoreTiers.length - 1];
    if (lastTier && lastTier.score === player.score) {
      lastTier.players.push(player);
    } else {
      scoreTiers.push({ score: player.score, players: [player] });
    }
  }

  const medals: [MedalRow, MedalRow, MedalRow] = [
    {
      medal: "gold",
      rank: 1,
      score: scoreTiers[0]?.score ?? null,
      players: scoreTiers[0]?.players ?? [],
    },
    {
      medal: "silver",
      rank: 2,
      score: scoreTiers[1]?.score ?? null,
      players: scoreTiers[1]?.players ?? [],
    },
    {
      medal: "bronze",
      rank: 3,
      score: scoreTiers[2]?.score ?? null,
      players: scoreTiers[2]?.players ?? [],
    },
  ];

  const otherTiers: OtherStandingTier[] = scoreTiers.slice(3).map((tier, idx) => ({
    rank: idx + 4,
    score: tier.score,
    players: tier.players,
  }));

  return {
    medals,
    otherTiers,
    totalPlayers: activePlayers.length,
  };
}

export function partitionAdventDays(days: AdventDay[]): {
  currentDay: AdventDay | null;
  completedDays: AdventDay[];
} {
  const sorted = [...days].sort((a, b) => a.day - b.day);
  const openDays = sorted.filter((d) => !d.country || !d.country.trim());
  const currentDay = openDays.length > 0 ? openDays[openDays.length - 1] : null;
  const completedDays = sorted
    .filter((d) => Boolean(d.country && d.country.trim()))
    .sort((a, b) => b.day - a.day);

  return { currentDay, completedDays };
}
