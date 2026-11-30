"use client";

import Link from "next/link";
import type { Standing } from "@/domain/types";
import { TeamLogo } from "./team-logo";
import { SortHeader, useSortableRows } from "./sortable-table";

export function StandingsTable({ rows, division, compact = false, ownLabel = "NOSOTROS" }: { rows: Standing[]; division?: string; compact?: boolean; ownLabel?: string }) {
  const ranked = rows.map((row, index) => ({ ...row, rank: index + 1 }));
  const { sorted, sort, toggle } = useSortableRows(ranked, {
    rank: row => row.rank,
    team: row => row.name,
    played: row => row.played,
    won: row => row.won,
    lost: row => row.lost,
    points: row => row.points,
  }, { rank: "asc", team: "asc" });
  const header = { sort, onSort: toggle };
  return (
    <div className="table-scroll">
      <table className={`standings ${compact ? "compact" : ""}`}>
        <thead>
          <tr>
            <SortHeader column="rank" label="posición" {...header}>POS.</SortHeader>
            <SortHeader column="team" label="equipo" {...header}>EQUIPO</SortHeader>
            <SortHeader column="played" label="partidos jugados" {...header}>PJ</SortHeader>
            <SortHeader column="won" label="victorias" {...header}>V</SortHeader>
            <SortHeader column="lost" label="derrotas" {...header}>D</SortHeader>
            <SortHeader column="points" label="puntos" {...header}>PTS</SortHeader>
          </tr>
        </thead>
        <tbody>
          {sorted.map(row => (
            <tr key={row.name} className={row.own ? "own-team" : ""}>
              <td>
                <span className="rank">{row.rank}</span>
              </td>
              <td>
                <Link href={row.teamId?`/competicion/equipos/${row.teamId}${division ? `?division=${division}` : ""}`:"/competicion"} className="standing-team">
                  <TeamLogo name={row.name} />
                  <span>
                    {row.name}
                    {row.own && <span className="you-badge">{ownLabel}</span>}
                  </span>
                </Link>
              </td>
              <td>{row.played}{row.provisional && <span title="Incluye un resultado provisional">*</span>}</td>
              <td>{row.won}</td>
              <td>{row.lost}</td>
              <td>
                <strong>{row.points}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.some(row => row.provisional) && <p className="data-note">* Incluye enfrentamientos ya jugados que SNP todavía no ha cerrado, con los sets del acta y los resultados de la app. Provisional hasta que SNP publique.</p>}
    </div>
  );
}
