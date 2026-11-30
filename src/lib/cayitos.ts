import { currentAccount } from "./account-auth";
import { playerLink } from "./account-profile";
import { divisionOf } from "./club-division";
import { getSnpCompetition, getSnpPlayer, getSnpTeam } from "./snp-service";
import { pendingRankingForecast, recentClubActas, snpTeamActas, withPendingWinRates } from "./pending-winrates";
import { sourceTeams } from "@/data/repository";
import { pendingRounds, type RecentActa } from "@/domain/player-winrate";
import type { SnpPlayerProfile } from "@/domain/snp";
import { nextFixtureOf } from "./rival-preparation";
import { canCheckLineups, canOpenCayitos, cayitoMembers, cayitoStats, sameName, type CayitoMember, type CayitoPending, type CayitoStats } from "@/domain/cayitos";

type Access = { account: typeof currentAccount; link: (userId: string) => Promise<{ player_id: string } | null> };
const defaults: Access = { account: currentAccount, link: playerLink };
// Only the accounts linked to the three friends' SNP files: not the coach, captains or visitors.
export async function canSeeCayitos(deps: Access = defaults): Promise<boolean> {
  try {
    const user = await deps.account();
    if (user?.role === "cayito") return true;
    if (!user || user.role !== "player") return false;
    return canOpenCayitos((await deps.link(user.id))?.player_id);
  } catch { return false; }
}

// Only Rafael's own player account: not the coach, Tomás or the other cayitos.
export async function canSeeLineupCheck(deps: Access = defaults): Promise<boolean> {
  try {
    const user = await deps.account();
    if (!user || user.role !== "player") return false;
    return canCheckLineups((await deps.link(user.id))?.player_id);
  } catch { return false; }
}

// Tomás plays for Top Bal Pádel Game B, in the Fito A division. His SNP file is found by name
// in that team's roster (or in its actas), so nothing breaks if SNP renumbers the team.
const TOP_BAL_FALLBACK = "3343";
// Tomás's own team, for his menu: found by name in the Fito A division.
export async function topBalTeam(): Promise<string> {
  const standings = await getSnpCompetition({ division: await guestDivision() }).then(result => result.data.standings).catch(() => []);
  return standings.find(row => /top\s*bal/i.test(row.name))?.teamId ?? TOP_BAL_FALLBACK;
}
// Only Tomás's account (role "cayito") gets a pair builder, and only on his own team.
export async function canBuildGuestPairs(teamId: string, account: typeof currentAccount = currentAccount, ownTeam: () => Promise<string> = topBalTeam): Promise<boolean> {
  try {
    if ((await account())?.role !== "cayito") return false;
    return teamId === await ownTeam();
  } catch { return false; }
}
// Top Bal's next unplayed fixture in the Fito A division, for Tomás's hidden site.
export async function nextGuestRival(ownTeam: string) {
  const divisions = [...new Set([GUEST_DIVISION, await guestDivision()])];
  const calendar = (await Promise.all(divisions.map(division => getSnpCompetition({ division }).then(result => result.data.calendar).catch(() => [])))).flat();
  return nextFixtureOf(ownTeam, calendar);
}
export const GUEST_DIVISION = "2318";
// After the retos Top Bal can play the second phase in another division: found there by name.
const isTopBal = (row: { name: string }) => /top\s*bal/i.test(row.name);
export const guestDivision = () => divisionOf(TOP_BAL_FALLBACK, GUEST_DIVISION, isTopBal);
async function findMember(member: CayitoMember): Promise<{ id: string; team: string } | null> {
  if (member.snpId) return { id: member.snpId, team: member.snpTeam ?? "" };
  if (!member.findName) return null;
  const standings = await getSnpCompetition({ division: await guestDivision() }).then(result => result.data.standings).catch(() => []);
  const teamIds = [...new Set([...standings.filter(row => /top\s*bal/i.test(row.name)).map(row => row.teamId), TOP_BAL_FALLBACK])];
  for (const teamId of teamIds) {
    const team = await getSnpTeam(teamId).then(result => result.data).catch(() => null);
    const player = team?.players.find(player => sameName(player.name, member.findName!));
    if (player) return { id: player.id, team: teamId };
  }
  return null;
}

// The rounds SNP has not added to a cayito's history yet: the club teams' recent actas and, for a
// team outside the club (Tomás's), that team's own recent actas in its division.
async function recentActas(team: string) {
  const club = await recentClubActas().catch(() => []);
  if (!team || Object.values(sourceTeams).includes(team)) return club;
  const calendar = await getSnpCompetition({ division: await guestDivision() }).then(result => result.data.calendar).catch(() => []);
  return [...club, ...await snpTeamActas(team, calendar).catch(() => [])];
}
async function pendingOf(playerId: string, profile: SnpPlayerProfile, actas: RecentActa[]): Promise<CayitoPending> {
  const rounds = pendingRounds(playerId, profile.stats, actas);
  // A forecast only for a single pending round: SNP's formula starts from the previous round's ranking.
  const points = rounds.length === 1 ? await pendingRankingForecast(playerId, rounds[0], actas) : null;
  return { rounds, points };
}

export async function loadCayitos(): Promise<CayitoStats[]> {
  return Promise.all(cayitoMembers.map(async member => {
    try {
      const found = await findMember(member);
      if (!found) return cayitoStats(member, null, "No se encontró su ficha en SNP.");
      const actas = await recentActas(found.team);
      const result = await withPendingWinRates(await getSnpPlayer(found.id, found.team || undefined), actas);
      const pending = await pendingOf(found.id, result.data, actas).catch(() => undefined);
      return { ...cayitoStats(member, result.data, result.data.statsError, pending), snpTeam: found.team || null };
    } catch {
      return cayitoStats(member, null, "SNP no ha respondido. Vuelve a intentarlo en un rato.");
    }
  }));
}
