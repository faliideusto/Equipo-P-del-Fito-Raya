import { mapsSearchUrl } from "./team-result-message";

export type ActaVenue =
  | { known: true; name: string; mapsUrl: string }
  | { known: false; homeTeam: string; mapsUrl: string };

// Where the match is played. SNP writes the club in the acta's "Lugar" (usually the home team's club).
// Without it, a Google Maps search for the home team's club is the best hint we can give.
export function actaVenue(match: { venue?: string | null; teams: [string, string] }): ActaVenue {
  const name = match.venue?.replace(/\s+/g, " ").trim();
  if (name) return { known: true, name, mapsUrl: mapsSearchUrl(name) };
  const homeTeam = match.teams[0];
  return { known: false, homeTeam, mapsUrl: mapsSearchUrl(`${homeTeam} club de pádel`) };
}
