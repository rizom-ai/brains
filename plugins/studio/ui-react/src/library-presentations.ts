import type { RuntimeStudioOperatorPanelBlock } from "@brains/sdk/internal/service-runtime";
import {
  libraryPageSize,
  type LibraryPage,
  type LibraryViewMode,
  type LibraryViewRow,
} from "../../src/library-view-contract";
type Matrix = Extract<RuntimeStudioOperatorPanelBlock, { type: "matrix" }>;
type Month = Extract<RuntimeStudioOperatorPanelBlock, { type: "month" }>;
export const columnSize: number = libraryPageSize;
type Dated = LibraryViewRow & { date: string };
type Located = LibraryViewRow & { latitude: number; longitude: number };
export function timelineEntries(rows: readonly LibraryViewRow[]): {
  dated: Dated[];
  undated: LibraryViewRow[];
} {
  const dated = rows
    .filter((row): row is Dated => Boolean(row.date))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return { dated, undated: rows.filter((r) => !r.date) };
}
export function mapEntries(rows: readonly LibraryViewRow[]): {
  located: Located[];
  unlocated: LibraryViewRow[];
} {
  const hasPoint = (row: LibraryViewRow): row is Located =>
    row.latitude != null && row.longitude != null;
  return {
    located: rows.filter(hasPoint),
    unlocated: rows.filter((row) => !hasPoint(row)),
  };
}
export interface SelectionPage extends LibraryPage {
  totals: Record<string, number>;
}
/** A mixed page proves membership only when it is complete. For a larger
 * Board ask the provider for each lifecycle bucket and its own total. */
export async function selectionPage(
  mode: LibraryViewMode,
  states: readonly { id: string }[],
  filter: string,
  offsets: Readonly<Record<string, number>>,
  load: (status: string, offset: number) => Promise<LibraryPage>,
): Promise<SelectionPage> {
  const read = async (status: string): Promise<LibraryPage> => {
    const offset = Object.hasOwn(offsets, status) ? (offsets[status] ?? 0) : 0;
    const page = await load(status, offset);
    if (
      page.offset !== offset ||
      page.rows.some(
        (row) =>
          !states.some((s) => s.id === row.status) ||
          (status && status !== row.status),
      )
    )
      throw Error("Selection changed");
    return page;
  };
  const first = await read(mode === "board" ? filter : "");
  if (mode !== "board" || filter || first.next === null)
    return { ...first, totals: filter ? { [filter]: first.total } : {} };
  const pages = await Promise.all(
    states.map(async ({ id }) => ({ id, page: await read(id) })),
  );
  const rows = pages.flatMap(({ page }) => page.rows);
  if (
    pages.reduce((sum, { page }) => sum + page.total, 0) !== first.total ||
    new Set(rows.map((r) => r.id)).size !== rows.length
  )
    throw Error("Selection changed");
  return {
    ...first,
    next: null,
    rows,
    totals: Object.fromEntries(pages.map(({ id, page }) => [id, page.total])),
  };
}

/** Only navigation targets, never workspace actions or drop targets. */
export function boardPresentation(
  entityType: string,
  states: readonly { id: string; label: string }[],
  rows: readonly LibraryViewRow[],
  totals: Readonly<Record<string, number>>,
  compact = false,
): Matrix {
  // The compact renderer's filter badges count rendered cards. Once a column
  // spans pages, stack the columns with their complete totals instead.
  const stacked =
    compact && Object.values(totals).some((total) => total > columnSize);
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
      const total = Object.hasOwn(totals, id) ? totals[id] : inState.length;
      return {
        id,
        label: compact && !stacked ? label : `${label} · ${total}`,
        empty: "No entries.",
        items: inState.map((r) => ({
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
