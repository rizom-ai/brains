import type { RuntimeStudioOperatorPanelBlock } from "@brains/sdk/internal/service-runtime";
import type { LibraryViewRow } from "../../src/library-view-contract";
type Matrix = Extract<RuntimeStudioOperatorPanelBlock, { type: "matrix" }>;
type Month = Extract<RuntimeStudioOperatorPanelBlock, { type: "month" }>;
export const columnSize = 100;

/** Only navigation targets, never workspace actions or drop targets. */
export function boardPresentation(
  entityType: string,
  states: readonly { id: string; label: string }[],
  rows: readonly LibraryViewRow[],
  offsets: Readonly<Record<string, number>>,
  compact = false,
): Matrix {
  // The compact renderer's filter badges count rendered cards. Once a column
  // spans pages, stack the columns with their complete totals instead.
  const stacked =
    compact &&
    states.some(
      (state) =>
        rows.filter((row) => row.status === state.id).length > columnSize,
    );
  return {
    type: "matrix",
    id: "library-status",
    columns: stacked
      ? 1
      : states.length === 2
        ? 2
        : states.length === 3
          ? 3
          : 4,
    cells: states.map(({ id, label }) => {
      const inState = rows.filter((r) => r.status === id);
      const start = offsets[id] ?? 0;
      return {
        id,
        label: compact && !stacked ? label : `${label} · ${inState.length}`,
        empty: "No entries.",
        items: inState.slice(start, start + columnSize).map((r) => ({
          id: r.id,
          title: r.title,
          link: { kind: "entity" as const, entityType, id: r.id },
        })),
      };
    }),
  };
}

export function calendarPresentation(
  entityType: string,
  label: string,
  rows: readonly LibraryViewRow[],
  selected?: string,
): { grid: Month; months: string[]; undated: LibraryViewRow[] } {
  const months = [
    ...new Set(rows.flatMap((r) => (r.date ? [r.date.slice(0, 7)] : []))),
  ].sort();
  const month =
    selected && months.includes(selected)
      ? selected
      : (months[0] ?? new Date().toISOString().slice(0, 7));
  const grid: Month = {
    type: "month",
    id: "library-dates",
    month,
    label: `${label} · ${month}`,
    items: rows.flatMap(({ id, title, date }) =>
      date?.startsWith(month + "-")
        ? [
            {
              id,
              title,
              day: date,
              link: { kind: "entity" as const, entityType, id },
            },
          ]
        : [],
    ),
  };
  return { grid, months, undated: rows.filter((r) => !r.date) };
}
