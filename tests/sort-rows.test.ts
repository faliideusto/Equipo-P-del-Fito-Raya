import { test } from "node:test";
import assert from "node:assert/strict";
import { sortRows } from "../src/lib/sort-rows";

const rows = [
  { name: "Fali", winRate: 83.3 },
  { name: "Daniel", winRate: null },
  { name: "Cobos", winRate: 85.7 },
  { name: "Álvaro", winRate: undefined },
  { name: "Galvan", winRate: 100 },
  { name: "Ivan", winRate: 83.3 },
];

test("sorts by a numeric column in both directions with empty values last", () => {
  assert.deepEqual(sortRows(rows, row => row.winRate, "desc").map(row => row.name), ["Galvan", "Cobos", "Fali", "Ivan", "Daniel", "Álvaro"]);
  assert.deepEqual(sortRows(rows, row => row.winRate, "asc").map(row => row.name), ["Fali", "Ivan", "Cobos", "Galvan", "Daniel", "Álvaro"]);
});

test("sorts names alphabetically in Spanish, ignoring accents and case", () => {
  assert.deepEqual(sortRows(rows, row => row.name, "asc").map(row => row.name), ["Álvaro", "Cobos", "Daniel", "Fali", "Galvan", "Ivan"]);
});

test("does not change the original rows", () => {
  const copy = [...rows];
  sortRows(rows, row => row.winRate, "desc");
  assert.deepEqual(rows, copy);
});
