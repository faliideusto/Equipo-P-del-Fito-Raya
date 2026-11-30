"use client";

import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { sortRows, type SortDirection, type SortValue } from "@/lib/sort-rows";

export type { SortDirection, SortValue };
export type SortState<K extends string> = { key: K; direction: SortDirection } | null;

// Sorting shared by every standings and ranking table: click a column header to sort by it,
// click again to flip the direction. Numbers start from the highest, names from A.
export function useSortableRows<T, K extends string>(
  rows: T[],
  accessors: Record<K, (row: T) => SortValue>,
  firstDirection: Partial<Record<K, SortDirection>> = {},
) {
  const [sort, setSort] = useState<SortState<K>>(null);

  // Sorted on every render: the tables are short, and values that arrive later (the winrates)
  // must move their rows as soon as they load.
  const sorted = sort ? sortRows(rows, accessors[sort.key], sort.direction) : rows;

  function toggle(key: K) {
    setSort(current => current?.key === key
      ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
      : { key, direction: firstDirection[key] ?? "desc" });
  }

  return { sorted, sort, toggle };
}

// A column header that sorts the table. The arrow shows the active column and its direction.
export function SortHeader<K extends string>({ column, sort, onSort, className, children, label }: {
  column: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  const active = sort?.key === column;
  const direction = active ? sort.direction : null;
  const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ArrowUpDown;
  return (
    <th className={className} aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}>
      <button
        type="button"
        className={`sort-header${active ? " active" : ""}`}
        onClick={() => onSort(column)}
        title={`Ordenar por ${label ?? (typeof children === "string" ? children.toLocaleLowerCase("es") : "esta columna")}`}
      >
        <span>{children}</span>
        <Icon size={12} aria-hidden="true" />
      </button>
    </th>
  );
}
