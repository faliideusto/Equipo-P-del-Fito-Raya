import type { Player, TeamId } from "./types";
import type { SnpMatch, SnpMatchPlayer } from "./snp";
import { matchValue } from "./rules";

type Row = { player: Player; played: number; won: number; lost: number; setsWon: number; setsLost: number; points: number };
const blank = (player: Player): Row => ({ player, played: 0, won: 0, lost: 0, setsWon: 0, setsLost: 0, points: 0 });
const key = (name: string) => name.trim().toLocaleLowerCase("es");

// Players who appear on the club's side of an acta but not in the current
// roster (they left or were never registered here) get their own row, so their
// games still show in the ranking. Only ambiguous or empty names stay unassigned.
export function seasonRanking(players: Player[], matches: { match: SnpMatch; side: 0 | 1 }[], teamId: TeamId = players[0]?.teamId ?? "a") {
  const rows = players.map(blank);
  const guest = (name: string, person: SnpMatchPlayer | undefined, sourceTeamId: string | undefined): Row =>
    blank({ id: `${teamId}-${person?.id || "nombre-" + key(name).replace(/\s+/g, "-")}`, sourceId: person?.id || undefined, sourceTeamId, name, teamId, points: null, position: null, photoUrl: person?.photoUrl ?? null });
  const seen = new Set<string>();
  let unassigned = 0;
  for (const { match, side } of matches) {
    if (seen.has(match.id)) continue;
    seen.add(match.id);
    for (const game of match.games) {
      const setsWon = game.sets.filter(set => set[side] > set[1 - side]).length;
      const setsLost = game.sets.filter(set => set[side] < set[1 - side]).length;
      if (setsWon < 2 && setsLost < 2) continue;
      if (game.index < 0 || game.index > 4) continue;
      const people = side === 0 ? game.home : game.away;
      const names = side === 0 ? game.homePlayers : game.awayPlayers;
      const assigned = new Set<string>();
      for (let i = 0; i < names.length; i++) {
        const person = people?.[i];
        const id = person?.id;
        const name = person?.name || names[i] || "";
        const candidates = rows.filter(row => id ? row.player.sourceId === id : key(row.player.name) === key(name));
        if (candidates.length > 1 || (!candidates.length && !id && !key(name))) { unassigned++; continue; }
        let row = candidates[0];
        if (!row) { row = guest(name, person, match.teamIds?.[side] || undefined); rows.push(row); }
        if (assigned.has(row.player.id)) continue;
        assigned.add(row.player.id);
        row.played++; row.setsWon += setsWon; row.setsLost += setsLost;
        if (setsWon >= 2) { row.won++; row.points += matchValue(game.index); }
        else row.lost++;
      }
    }
  }
  rows.sort((a, b) => b.points - a.points || b.won - a.won || (b.setsWon - b.setsLost) - (a.setsWon - a.setsLost) || a.player.name.localeCompare(b.player.name, "es"));
  return { rows, unassigned };
}
