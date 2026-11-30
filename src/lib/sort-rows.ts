export type SortDirection = "asc" | "desc";
export type SortValue = number | string | null | undefined;

const isEmpty = (value: SortValue) => value === null || value === undefined || value === "" || (typeof value === "number" && Number.isNaN(value));

// Sorts table rows by one column. Empty values (a winrate still loading, a team without games)
// always go to the bottom whatever the direction, and ties keep the original order.
export function sortRows<T>(rows: T[], read: (row: T) => SortValue, direction: SortDirection): T[] {
  const factor = direction === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: read(row) }))
    .sort((a, b) => {
      const aEmpty = isEmpty(a.value);
      const bEmpty = isEmpty(b.value);
      if (aEmpty || bEmpty) return aEmpty === bEmpty ? a.index - b.index : aEmpty ? 1 : -1;
      const order = typeof a.value === "number" && typeof b.value === "number"
        ? a.value - b.value
        : String(a.value).localeCompare(String(b.value), "es", { sensitivity: "base" });
      return order * factor || a.index - b.index;
    })
    .map(entry => entry.row);
}
