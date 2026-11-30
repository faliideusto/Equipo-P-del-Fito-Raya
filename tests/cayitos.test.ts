import test from "node:test";
import assert from "node:assert/strict";
import { canOpenCayitos, cayitoMembers, cayitoStats, crowns, sameName, sortCayitos, streaks } from "../src/domain/cayitos";
import { canSeeCayitos } from "../src/lib/cayitos";
import type { SnpPlayerProfile } from "../src/domain/snp";

test("solo Rafael, Hugo y Dionisio pueden abrir el ranking cayitos", async () => {
  assert.ok(canOpenCayitos("381423") && canOpenCayitos("397865") && canOpenCayitos("381480"));
  assert.ok(!canOpenCayitos("376502") && !canOpenCayitos(null) && !canOpenCayitos(undefined));
  const link = async () => ({ player_id: "381423" });
  assert.equal(await canSeeCayitos({ account: async () => ({ id: "u", role: "player" }), link }), true);
  assert.equal(await canSeeCayitos({ account: async () => ({ id: "coach", role: "coach" }), link }), false);
  assert.equal(await canSeeCayitos({ account: async () => ({ id: "v", role: "visitor" }), link }), false);
  assert.equal(await canSeeCayitos({ account: async () => null, link }), false);
  assert.equal(await canSeeCayitos({ account: async () => ({ id: "u", role: "player" }), link: async () => ({ player_id: "376502" }) }), false);
  assert.equal(await canSeeCayitos({ account: async () => { throw new Error("caído"); }, link }), false);
});

test("encuentra a Tomás por nombre aunque SNP cambie el orden o las tildes", () => {
  assert.ok(sameName("MARTINEZ SANCHEZ TOMAS JESUS", "tomas jesus martinez sanchez"));
  assert.ok(sameName(" Tomás Jesús Martínez Sánchez Future", "tomas jesus martinez sanchez"));
  assert.ok(!sameName("Tomás Martínez", "tomas jesus martinez sanchez"));
});

test("racha actual y mejor racha", () => {
  assert.deepEqual(streaks(["W", "W", "W", "L", "W", "W"]), { streak: { type: "W", count: 2 }, best: 3 });
  assert.deepEqual(streaks(["W", "L", "L"]), { streak: { type: "L", count: 2 }, best: 1 });
  assert.deepEqual(streaks([]), { streak: null, best: 0 });
});

const round = (label: string, won: number, lost: number, points: number) => ({ label, points, played: won + lost, won, lost });
const profile: SnpPlayerProfile = {
  id: "381423", name: "Rafael Deusto", points: 58007.81, photoUrl: null, nationalRank: "120", zoneRank: null, groups: [], group: "20",
  previousStats: [{ phase: "Anterior", played: 2, won: 1, lost: 1, setsWon: 3, setsLost: 2, jornadas: [round("J1", 1, 0, 40000), round("J2", 0, 1, 38000)] }],
  stats: [{ phase: "Actual", played: 2, won: 2, lost: 0, setsWon: 4, setsLost: 1, jornadas: [round("J1", 1, 0, 50000), round("J2", 1, 0, 57000)] }],
  winRates: { current: { won: 2, lost: 0, decided: 2, percentage: 100, setsWon: 4, setsLost: 1 }, total: { won: 5, lost: 1, decided: 6, percentage: 5 / 6 * 100, setsWon: 11, setsLost: 4 } },
};

test("estadísticas: winrate y sets totales de todos los grupos, temporada, racha y evolución", () => {
  const row = cayitoStats(cayitoMembers[0], profile);
  assert.equal(row.played, 6); assert.equal(row.won, 5); assert.equal(row.setsWon, 11); assert.equal(row.setsLost, 4);
  assert.deepEqual(row.season, { played: 2, won: 2, lost: 0, winRate: 100 });
  assert.deepEqual(row.streak, { type: "W", count: 2 }); assert.deepEqual(row.last, ["W", "L", "W", "W"]);
  assert.deepEqual(row.history, [50000, 57000]); assert.equal(row.trend, 7000); assert.equal(row.peak, 58007.81);
  // A stored winrate without sets falls back to the sets of the selected group.
  const old = cayitoStats(cayitoMembers[0], { ...profile, winRates: { current: { won: 2, lost: 0, decided: 2, percentage: 100 }, total: { won: 3, lost: 1, decided: 4, percentage: 75 } } });
  assert.equal(old.setsWon, 7); assert.equal(old.setsLost, 3);
  const missing = cayitoStats(cayitoMembers[3], null, "No se encontró su ficha en SNP.");
  assert.equal(missing.points, null); assert.equal(missing.error, "No se encontró su ficha en SNP.");
});

test("orden y coronas", () => {
  const a = cayitoStats(cayitoMembers[0], profile);
  const b = { ...cayitoStats(cayitoMembers[1], profile), points: 60000, winRate: 50, setsWon: 5, setsLost: 6 };
  assert.deepEqual(sortCayitos([a, b], "points").map(row => row.key), ["hugo", "rafael"]);
  assert.deepEqual(sortCayitos([a, b], "winRate").map(row => row.key), ["rafael", "hugo"]);
  assert.deepEqual(crowns([a, b]), { points: "hugo", winRate: "rafael", sets: "rafael", streak: null });
});

test("la cuenta cayito solo abre el ranking, el buscador SNP y sus recursos", async () => {
  const { cayitoAllowed } = await import("../src/domain/cayitos");
  for (const path of ["/ranking-cayitos", "/competicion", "/competicion/equipos/3343", "/competicion/jugadores/1", "/api/account", "/api/snp/players/1", "/competicion/equipos/3343/sitio-oculto", "/api/rival-lineups/tomas", "/jugadores/381423.png", "/_next/data/x.json"]) assert.ok(cayitoAllowed(path), path);
  for (const path of ["/", "/equipos/a", "/equipos/a/sitio-oculto", "/mi-perfil", "/mvp", "/entrenador", "/api/results", "/api/account/stats", "/api/snp/sync", "/api/snp/connect", "/api/rival-lineups", "/api/rival-lineups/a", "/asistente"]) assert.ok(!cayitoAllowed(path), path);
  assert.equal(await canSeeCayitos({ account: async () => ({ id: "t", role: "cayito" }), link: async () => null }), true);
});

test("solo la cuenta de Tomás tiene creador de parejas, y solo en su equipo", async () => {
  const { canBuildGuestPairs } = await import("../src/lib/cayitos");
  const own = async () => "3343";
  assert.equal(await canBuildGuestPairs("3343", async () => ({ id: "t", role: "cayito" }), own), true);
  assert.equal(await canBuildGuestPairs("3349", async () => ({ id: "t", role: "cayito" }), own), false);
  assert.equal(await canBuildGuestPairs("3343", async () => ({ id: "r", role: "player" }), own), false);
  assert.equal(await canBuildGuestPairs("3343", async () => ({ id: "coach", role: "coach" }), own), false);
  assert.equal(await canBuildGuestPairs("3343", async () => null, own), false);
});

test("rounds SNP has not added yet count in the streak, the last results and the points", () => {
  const profile = { id: "381423", name: "R", photoUrl: null, nationalRank: "1", zoneRank: null, points: 60000, groups: [], group: "20",
    stats: [{ phase: "FASE REGULAR", played: 2, won: 1, lost: 1, setsWon: 2, setsLost: 2, jornadas: [{ label: "J1", points: 59000, played: 1, won: 1, lost: 0 }, { label: "J2", points: 60000, played: 1, won: 0, lost: 1 }] }],
    previousStats: [] };
  const row = cayitoStats(cayitoMembers[0], profile, undefined, { rounds: [{ round: 3, won: 1, lost: 0, setsWon: 2, setsLost: 0 }], points: { before: 60000, after: 61500 } });
  assert.deepEqual(row.last, ["W", "L", "W"]);
  assert.deepEqual(row.streak, { type: "W", count: 1 });
  assert.equal(row.points, 61500); assert.equal(row.trend, 1500); assert.equal(row.peak, 61500);
  assert.deepEqual(row.history, [59000, 60000, 61500]);
  assert.deepEqual(row.provisionalRounds, [3]);
  // Without a forecast the SNP points stay.
  const plain = cayitoStats(cayitoMembers[0], profile, undefined, { rounds: [{ round: 3, won: 0, lost: 1, setsWon: 0, setsLost: 2 }] });
  assert.equal(plain.points, 60000); assert.deepEqual(plain.streak, { type: "L", count: 2 });
});
