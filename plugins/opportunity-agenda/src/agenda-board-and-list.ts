import { lifecycleStepsFrom } from "@brains/sdk/services";
import type {
  AgendaBlock,
  BoardItem,
  BoardMove,
  ListItem,
} from "./agenda-actions";
import { catalogLink, openLink, projectLinks } from "./agenda-links";
import { recordMoves } from "./agenda-moves";
import {
  BOARD_STATUSES,
  OPPORTUNITY_LIFECYCLE,
  openStatusSchema,
  statusLabel,
  type AgendaData,
  type ListedRow,
  type OpenStatus,
} from "./agenda-schemas";
import {
  DESCRIPTION_LENGTH,
  LINE_LENGTH,
  rowBadges,
  short,
} from "./agenda-wording";

const COLUMN_EMPTY: Record<OpenStatus, string> = {
  watch: "Nothing to decide.",
  in: "Nothing you said yes to is waiting to start.",
  drafting: "Nothing is being drafted.",
  submitted: "Nothing is out for a decision.",
};

/** What the board and the list say of a record alike. */
function listedItem(row: ListedRow): Pick<
  BoardItem,
  "id" | "title" | "link" | "metadata" | "links"
> & {
  description?: string;
} {
  const says =
    row.reason ??
    row.suggestion?.reason ??
    (row.nextStep ? `Next: ${row.nextStep}` : undefined);
  return {
    id: row.id,
    title: short(row.title, LINE_LENGTH),
    ...openLink(row.id),
    metadata: [row.kind, row.organization ?? "", row.amount ?? ""]
      .filter((segment) => segment.length > 0)
      .map((segment) => short(segment, LINE_LENGTH)),
    ...(says ? { description: short(says, DESCRIPTION_LENGTH) } : {}),
    links: [...projectLinks(row), ...(row.from ? [catalogLink(row.from)] : [])],
  };
}

/** The board's moves: one that asks nothing first also runs by its column. */
function boardMoves(row: ListedRow, data: AgendaData): BoardMove[] {
  const steps = lifecycleStepsFrom(OPPORTUNITY_LIFECYCLE, row.status);
  return recordMoves(row, data).map((move) => {
    const to = openStatusSchema.safeParse(
      steps.find(({ action }) => action === move.action.name)?.to,
    );
    return to.success && !move.form ? { ...move, dropTarget: to.data } : move;
  });
}

/** Everything still on its way, in a column for where it stands. */
export function boardBlock(
  { rows, counts }: NonNullable<AgendaData["shown"]>,
  data: AgendaData,
): Extract<AgendaBlock, { type: "matrix" }> {
  return {
    type: "matrix",
    id: "opportunity-board",
    columns: 4,
    cells: BOARD_STATUSES.map((status, index) => {
      const column = rows.filter((row) => row.status === status);
      const total = counts[index] ?? column.length;
      return {
        id: status,
        label: statusLabel(status),
        count: total,
        empty: COLUMN_EMPTY[status],
        items: column.map((row) => {
          const badges = rowBadges(row);
          return {
            ...listedItem(row),
            ...(badges.length > 0 ? { badges } : {}),
            actions: boardMoves(row, data),
            actionsLabel: "Move",
          };
        }),
        ...(total > column.length
          ? {
              more: {
                label: `All ${total}`,
                target: { query: { view: "list", status } },
              },
            }
          : {}),
      };
    }),
  };
}

/** Every record, and where each stands, as no column says it. */
export function listBlock(
  { rows, faulty, list }: NonNullable<AgendaData["shown"]>,
  data: AgendaData,
): Extract<AgendaBlock, { type: "list" }> {
  return {
    type: "list",
    id: "opportunity-list",
    empty:
      (list?.q ?? list?.status ?? data.lens)
        ? "No opportunity like that."
        : "No opportunities yet.",
    items: [
      ...faulty.map(({ id, title }) => ({
        id,
        title: short(title, LINE_LENGTH),
        ...openLink(id),
        badges: [{ label: "Needs correcting", tone: "error" as const }],
      })),
      ...rows.map((row): ListItem => {
        const moves = recordMoves(row, data);
        const tone = OPPORTUNITY_LIFECYCLE.states.find(
          ({ id }) => id === row.status,
        )?.tone;
        return {
          ...listedItem(row),
          badges: [
            {
              label: statusLabel(row.status),
              ...(tone === "warn" || tone === "good" ? { tone } : {}),
            },
            ...rowBadges(row),
          ],
          ...(moves.length > 0 ? { actions: moves, actionsLabel: "Move" } : {}),
        };
      }),
    ],
  };
}

/** What the list can be narrowed to, and its order. */
export function listFilters(
  list: NonNullable<NonNullable<AgendaData["shown"]>["list"]>,
): AgendaBlock {
  return {
    type: "query",
    id: "opportunity-filters",
    search: {
      key: "q",
      label: "Find an opportunity",
      ...(list.q ? { value: list.q } : {}),
    },
    controls: [
      {
        key: "status",
        label: "Status",
        allLabel: "Any status",
        ...(list.status ? { value: list.status } : {}),
        options: OPPORTUNITY_LIFECYCLE.states.map(({ id, label }) => ({
          value: id,
          label,
        })),
      },
      {
        key: "sort",
        label: "Order",
        allLabel: "Last changed",
        allFirst: true,
        ...(list.sort ? { value: list.sort } : {}),
        options: [{ value: "due", label: "Due first" }],
      },
    ],
  };
}
