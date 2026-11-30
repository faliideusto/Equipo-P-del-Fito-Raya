import { test } from "node:test";
import assert from "node:assert/strict";
import { pendingRounds, playerWinRate, playerWinRates, withPendingRounds } from "../src/domain/player-winrate";
import { normalizePlayerStats } from "../src/lib/snp-parser";

test("winrate weights matches across phases instead of averaging percentages", () => {
  assert.deepEqual(playerWinRate([{ won: 1, lost: 0 }, { won: 1, lost: 3 }]), {
    won: 2, lost: 3, decided: 5, percentage: 40,
  });
});

test("winrate separates the current season from the available history, including challenges", () => {
  const current = normalizePlayerStats({ regular: { J: { 1: { pd: 2, p3p_g2s: 1, p2p_p3s: 1 }, 2: { pd: 1 } } } });
  const previous = normalizePlayerStats({ playoff: { J: { 1: { pd: 1, p3p_p2s: 1 }, retos: { pd: 1, p2p_g3s: 1 } } } });
  const rates = playerWinRates(current, previous);
  assert.deepEqual(rates.current, { won: 1, lost: 1, decided: 2, percentage: 50, setsWon: 3, setsLost: 2 });
  assert.deepEqual(rates.total, { won: 2, lost: 2, decided: 4, percentage: 50, setsWon: 5, setsLost: 5 });
});

test("winrate distinguishes no results from zero wins", () => {
  assert.equal(playerWinRate([]).percentage, null);
  assert.equal(playerWinRate([{ won: 0, lost: 0 }]).percentage, null);
  assert.equal(playerWinRate([{ won: 0, lost: 2 }]).percentage, 0);
  assert.equal(playerWinRate([{ won: 2, lost: 0 }]).percentage, 100);
});

const stats = (labels: [string, number][]) => [{ phase: "FASE REGULAR", played: 0, won: 0, lost: 0, setsWon: 0, setsLost: 0, jornadas: labels.map(([label, played]) => ({ label, points: null, played, won: 0, lost: 0 })) }];
const acta = (id: string, games: { away: string[]; sets: [number, number][] }[]) => ({ id, title: "", dateLabel: "", teams: ["", ""] as [string, string], score: null,
  games: games.map((g, index) => ({ index, homePlayers: [], awayPlayers: g.away, away: g.away.map(id => ({ id, name: id, photoUrl: null })), sets: g.sets })) });

test("club rounds that SNP has not added to the history count in the winrate", () => {
  const recent = [
    { round: 5, side: 1 as const, match: acta("m5", [{ away: ["1", "2"], sets: [[3, 6], [2, 6]] }]) },
    { round: 6, side: 1 as const, match: acta("m6", [{ away: ["1", "2"], sets: [[6, 3], [4, 6], [3, 6]] }, { away: ["3", "4"], sets: [[1, 6], [1, 6]] }]) },
  ];
  // SNP already has J5 for this player; J6 is missing.
  const rounds = pendingRounds("1", stats([["J4", 1], ["J5", 1]]), recent);
  assert.deepEqual(rounds, [{ round: 6, won: 1, lost: 0, setsWon: 2, setsLost: 1 }]);
  const rates = withPendingRounds({ current: { won: 2, lost: 3, decided: 5, percentage: 40, setsWon: 6, setsLost: 6 }, total: { won: 11, lost: 7, decided: 18, percentage: 61.1, setsWon: 26, setsLost: 16 } }, rounds);
  assert.deepEqual(rates.current, { won: 3, lost: 3, decided: 6, percentage: 50, setsWon: 8, setsLost: 7 });
  assert.equal(rates.total.won, 12); assert.equal(rates.total.decided, 19);
});

test("rounds already in SNP, games without a winner and other players add nothing", () => {
  const recent = [
    { round: 6, side: 1 as const, match: acta("m6", [{ away: ["1"], sets: [[6, 3]] }, { away: ["3"], sets: [[1, 6], [1, 6]] }]) },
    { round: 1000, side: 1 as const, match: acta("r", [{ away: ["1"], sets: [[1, 6], [1, 6]] }]) },
  ];
  assert.deepEqual(pendingRounds("1", stats([["J6", 0], ["Retos", 1]]), recent), []);
  assert.deepEqual(pendingRounds("1", stats([["J6", 1], ["Retos", 1]]), recent), []);
  assert.deepEqual(pendingRounds("9", stats([]), recent), []);
  // A pending challenge match is labelled "Retos" by SNP.
  assert.deepEqual(pendingRounds("1", stats([["Retos", 0]]), recent), [{ round: 1000, won: 1, lost: 0, setsWon: 2, setsLost: 0 }]);
});

test("the same acta from both teams' lists counts the player's own side", () => {
  const match = { ...acta("m6", [{ away: ["1"], sets: [[1, 6], [1, 6]] }]), games: [{ index: 0, homePlayers: [], awayPlayers: [], home: [{ id: "7", name: "7", photoUrl: null }], away: [{ id: "1", name: "1", photoUrl: null }], sets: [[1, 6], [1, 6]] as [number, number][] }] };
  const recent = [{ round: 6, side: 1 as const, match }, { round: 6, side: 0 as const, match }];
  assert.deepEqual(pendingRounds("7", stats([]), recent), [{ round: 6, won: 0, lost: 1, setsWon: 0, setsLost: 2 }]);
});
