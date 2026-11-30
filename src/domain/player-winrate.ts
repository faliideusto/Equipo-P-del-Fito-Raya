import type { SnpMatch, SnpPlayerStats } from "./snp";
import { CHALLENGE_ROUND } from "./rounds";

export interface PlayerWinRate {
  won: number;
  lost: number;
  decided: number;
  percentage: number | null;
  // Sets of the decided matches; older stored copies do not have them.
  setsWon?: number;
  setsLost?: number;
}

export function playerWinRate(stats: (Pick<SnpPlayerStats, "won" | "lost"> & Partial<Pick<SnpPlayerStats, "setsWon" | "setsLost">>)[]): PlayerWinRate {
  const total = (key: "won" | "lost" | "setsWon" | "setsLost") => stats.reduce((sum, phase) => sum + (phase[key] ?? 0), 0);
  const won = total("won"); const lost = total("lost");
  const decided = won + lost;
  const sets = stats.some(phase => phase.setsWon !== undefined) ? { setsWon: total("setsWon"), setsLost: total("setsLost") } : {};
  return { won, lost, decided, percentage: decided ? won / decided * 100 : null, ...sets };
}

export function playerWinRates(current: SnpPlayerStats[], previous: SnpPlayerStats[]) {
  return { current: playerWinRate(current), total: playerWinRate([...current, ...previous]) };
}

// A club acta whose round SNP may not have added to the player's history yet: SNP updates the
// per-round history some time after the encounter, while the app already shows its result.
export type RecentActa = { round: number; match: SnpMatch; side: 0 | 1 };
export type PendingRound = { round: number; won: number; lost: number; setsWon: number; setsLost: number };

// SNP labels the rounds of a phase J1, J2… and the challenge match "Retos".
export const roundLabel = (round: number) => round === CHALLENGE_ROUND ? "Retos" : `J${round}`;

// The phase SNP is filling now: the last one of the current season that already lists rounds.
function currentPhase(stats: SnpPlayerStats[]) {
  return [...stats].reverse().find(phase => phase.jornadas.length > 0);
}

// The player's decided games in recent club actas whose round SNP does not count yet. A round
// counts as already in SNP when the current phase shows it with a match played.
export function pendingRounds(playerId: string, stats: SnpPlayerStats[], actas: RecentActa[]): PendingRound[] {
  const phase = currentPhase(stats);
  const counted = new Set(phase?.jornadas.filter(j => j.played > 0).map(j => j.label) ?? []);
  const seen = new Set<string>();
  const rounds: PendingRound[] = [];
  for (const { round, match, side } of actas) {
    // The same acta can come from both teams' lists: each side once.
    const key = `${match.id}:${side}`;
    if (counted.has(roundLabel(round)) || seen.has(key)) continue;
    seen.add(key);
    const result: PendingRound = { round, won: 0, lost: 0, setsWon: 0, setsLost: 0 };
    for (const game of match.games) {
      if (!((side === 0 ? game.home : game.away) ?? []).some(p => p.id === playerId)) continue;
      const setsWon = game.sets.filter(set => set[side] > set[1 - side]).length;
      const setsLost = game.sets.filter(set => set[side] < set[1 - side]).length;
      if (setsWon < 2 && setsLost < 2) continue;
      if (setsWon >= 2) result.won++; else result.lost++;
      result.setsWon += setsWon; result.setsLost += setsLost;
    }
    if (result.won + result.lost > 0) rounds.push(result);
  }
  return rounds;
}

// Adds the pending rounds to the current season and to the total.
export function withPendingRounds(rates: { current: PlayerWinRate; total: PlayerWinRate }, rounds: PendingRound[]) {
  if (!rounds.length) return rates;
  const add = (rate: PlayerWinRate) => {
    const sum = (key: "won" | "lost" | "setsWon" | "setsLost") => rounds.reduce((n, r) => n + r[key], 0);
    const won = rate.won + sum("won"); const lost = rate.lost + sum("lost"); const decided = won + lost;
    const sets = rate.setsWon !== undefined ? { setsWon: rate.setsWon + sum("setsWon"), setsLost: (rate.setsLost ?? 0) + sum("setsLost") } : {};
    return { won, lost, decided, percentage: decided ? won / decided * 100 : null, ...sets };
  };
  return { current: add(rates.current), total: add(rates.total) };
}
