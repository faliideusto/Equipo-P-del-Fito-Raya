import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonRanking } from "../src/domain/season-ranking";
import type { Player } from "../src/domain/types";
import type { SnpMatch } from "../src/domain/snp";

const players: Player[] = ["1", "2"].map(id => ({ id: `a-${id}`, sourceId: id, name: `Jugador ${id}`, teamId: "a", points: 0, position: null }));
const match: SnpMatch = { id: "10", title: "", dateLabel: "", teams: ["Rival", "Fito"], score: [0, 3], games: [{ index: 0, homePlayers: ["Rival 1", "Rival 2"], awayPlayers: players.map(p => p.name), away: players.map(p => ({ id: p.sourceId!, name: p.name, photoUrl: null })), sets: [[2, 6], [6, 4], [3, 6]] }] };

test("Visitor victory credits full team points to both players and deduplicates actas", () => {
  const { rows } = seasonRanking(players, [{ match, side: 1 }, { match, side: 1 }]);
  for (const row of rows) assert.deepEqual([row.played, row.won, row.lost, row.setsWon, row.setsLost, row.points], [1, 1, 0, 2, 1, 3]);
});
test("Loss counts sets without points; unresolved games do not count", () => {
  const loss = { ...match, games: [{ ...match.games[0], index: 4, sets: [[6, 2], [6, 3]] as [number, number][] }] };
  const pending = { ...match, id: "11", games: [{ ...match.games[0], sets: [[0, 0]] as [number, number][] }] };
  const { rows } = seasonRanking(players, [{ match: loss, side: 1 }, { match: pending, side: 1 }]);
  for (const row of rows) assert.deepEqual([row.played, row.won, row.lost, row.setsWon, row.setsLost, row.points], [1, 0, 1, 0, 2, 0]);
});
test("Players missing from the roster get their own row instead of inheriting someone else's", () => {
  const other: Player[] = players.map(p => ({ ...p, sourceId: `b${p.sourceId}` }));
  const { rows, unassigned } = seasonRanking(other, [{ match: { ...match, teamIds: ["900", "803902"] }, side: 1 }], "b");
  assert.equal(unassigned, 0);
  for (const p of other) assert.equal(rows.find(row => row.player === p)!.played, 0);
  const guests = rows.filter(row => !other.includes(row.player));
  assert.deepEqual(guests.map(row => [row.player.id, row.player.sourceId, row.player.sourceTeamId, row.player.teamId, row.played, row.points]).sort(), [["b-1", "1", "803902", "b", 1, 3], ["b-2", "2", "803902", "b", 1, 3]]);
});
test("Ambiguous names stay unassigned", () => {
  const twins = players.map(p => ({ ...p, name: "Mismo Nombre" }));
  const byName = { ...match, games: [{ ...match.games[0], away: undefined, awayPlayers: ["Mismo Nombre", "Mismo Nombre"] }] };
  const { rows, unassigned } = seasonRanking(twins, [{ match: byName, side: 1 }]);
  assert.equal(unassigned, 2);
  assert.equal(rows.length, 2);
});
