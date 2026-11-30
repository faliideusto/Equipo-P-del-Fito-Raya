import test from "node:test";
import assert from "node:assert/strict";
import { actaVenue } from "../src/domain/acta-venue";

test("the acta's club opens Google Maps", () => {
  const venue = actaVenue({ venue: "  Pádel  Arcos ", teams: ["Arcos A", "Fito Raya"] });
  assert.deepEqual(venue, { known: true, name: "Pádel Arcos", mapsUrl: "https://www.google.com/maps/search/?api=1&query=P%C3%A1del%20Arcos" });
});

test("without a published venue, search the home team's club", () => {
  const venue = actaVenue({ venue: null, teams: ["Global Pádel B", "Fito Raya"] });
  assert.equal(venue.known, false);
  assert.ok(!venue.known && venue.homeTeam === "Global Pádel B");
  assert.match(venue.mapsUrl, /query=Global%20P%C3%A1del%20B%20club%20de%20p%C3%A1del$/);
});
