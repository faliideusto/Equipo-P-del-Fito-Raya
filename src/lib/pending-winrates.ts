import { clubRepository, sourceTeams } from "@/data/repository";
import { pendingRounds, withPendingRounds, type PendingRound, type RecentActa } from "@/domain/player-winrate";
import { fixtureStart, RESULT_DELAY_MS } from "@/domain/pending-results";
import { actaForecast, rankingForecast } from "@/domain/snp-points";
import { getRankingHistory } from "./snp-ranking";
import type { SnpFixture, SnpPlayerProfile, SnpResult } from "@/domain/snp";
import type { TeamId } from "@/domain/types";
import { byRound } from "@/domain/rounds";
import { provisionalMatch } from "./provisional-results";
import { getSnpMatch } from "./snp-service";

// SNP adds a round to each player's history some time after the encounter (often a day or more
// later), while the ranking of the season already counts it from the acta or the app. The last
// played encounters of each club team cover that gap.
const RECENT_ENCOUNTERS = 2;
const KEEP_MS = 60 * 1000;

async function teamActas(teamId: TeamId): Promise<RecentActa[]> {
  const fixtures = await clubRepository.getFixtures(teamId);
  const played = fixtures.filter(f => f.status === "played" && f.score && f.score[0] + f.score[1] > 0).sort(byRound).slice(-RECENT_ENCOUNTERS);
  const players = played.some(f => f.provisional) ? await clubRepository.getPlayers(teamId) : [];
  const actas = await Promise.all(played.map(async (fixture): Promise<RecentActa | null> => {
    try {
      // Not closed by SNP: the acta completed with the app results and lineup, as in the ranking.
      if (fixture.provisional) {
        const provisional = await provisionalMatch(teamId, fixture, players);
        return provisional && { round: fixture.round, match: provisional.match, side: provisional.side };
      }
      const match = (await getSnpMatch(fixture.id)).data;
      const index = match.teamIds?.indexOf(sourceTeams[teamId]) ?? -1;
      return { round: fixture.round, match, side: (index >= 0 ? index : fixture.home ? 0 : 1) as 0 | 1 };
    } catch { return null; }
  }));
  return actas.filter(a => a !== null);
}

let recent: { at: number; value: Promise<RecentActa[]> } | null = null;
export function recentClubActas(now = Date.now()) {
  if (!recent || now - recent.at > KEEP_MS) {
    const value = Promise.all((["a", "b"] as const).map(team => teamActas(team).catch(() => []))).then(lists => lists.flat());
    recent = { at: now, value };
  }
  return recent.value;
}

// The player's profile with the club rounds SNP has not added yet counted in the winrates.
export async function withPendingWinRates(result: SnpResult<SnpPlayerProfile>, actas?: RecentActa[]): Promise<SnpResult<SnpPlayerProfile>> {
  const profile = result.data;
  // Without every group's winrate there is nothing reliable to add to.
  if (!profile.winRates || !/^\d+$/.test(profile.id)) return result;
  let rounds;
  try { rounds = pendingRounds(profile.id, profile.stats, actas ?? await recentClubActas()); } catch { return result; }
  if (!rounds.length) return result;
  return { ...result, data: { ...profile, winRates: withPendingRounds(profile.winRates, rounds), pendingRounds: rounds.map(r => r.round) } };
}

// The last played encounters of a team outside the club (Tomás's Top Bal), straight from SNP's
// actas: they have the sets as soon as SNP publishes them, before the history is updated.
export async function snpTeamActas(teamId: string, calendar: SnpFixture[], now = Date.now()): Promise<RecentActa[]> {
  const played = calendar.filter(f => (f.homeId === teamId || f.awayId === teamId) && (f.score?.some(n => n > 0) || ((fixtureStart(f.date?.replace(" ", "T") ?? "") ?? Infinity) + RESULT_DELAY_MS <= now)))
    .sort(byRound).slice(-RECENT_ENCOUNTERS);
  const actas = await Promise.all(played.map(async (fixture): Promise<RecentActa | null> => {
    try {
      const match = (await getSnpMatch(fixture.id)).data;
      const index = match.teamIds?.indexOf(teamId) ?? -1;
      return { round: fixture.round, match, side: (index >= 0 ? index : fixture.homeId === teamId ? 0 : 1) as 0 | 1 };
    } catch { return null; }
  }));
  return actas.filter(a => a !== null);
}

// SNP ranking forecast after a pending round, from the same formula as the acta (docs/puntos-snp.md):
// the points of the player's game and the ranking SNP shows next to the player in the lineup.
export async function pendingRankingForecast(playerId: string, round: PendingRound, actas: RecentActa[]) {
  const acta = actas.find(a => a.round === round.round && a.match.games.some(game => ((a.side === 0 ? game.home : game.away) ?? []).some(p => p.id === playerId)));
  if (!acta) return null;
  const { match, side } = acta;
  const game = match.games.find(g => ((side === 0 ? g.home : g.away) ?? []).some(p => p.id === playerId))!;
  const gained = actaForecast(match.title, match.games.map(g => g.sets.length ? g.sets : null))[game.index]?.[side];
  if (!gained) return null;
  const lineupPoints = ((side === 0 ? game.home : game.away) ?? []).find(p => p.id === playerId)?.points ?? null;
  try {
    const value = rankingForecast((await getRankingHistory(playerId, match.title)).data, match.title, round.round, gained.points, lineupPoints);
    return value ? { before: value.before, after: value.after } : null;
  } catch { return null; }
}
