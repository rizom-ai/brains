import type { BoardContext, CardView } from "./board-context";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemSchema,
  type ActionItemEntity,
  type ActionItemStatus,
} from "@brains/action-items";
import type { NextStep } from "./next-steps";
import { COLUMNS } from "./board-data";

/** A matrix cell holds at most 100 items. */
export const COLUMN_LIMIT = 100;
/** Done shows only the most recently finished cards. */
const DONE_LIMIT = 20;

export function columnLimit(status: ActionItemStatus): number {
  return status === "done" ? DONE_LIMIT : COLUMN_LIMIT;
}

export function assignedTo(
  entity: ActionItemEntity,
  assignee: string | undefined,
): boolean {
  return (
    !assignee ||
    entity.metadata.assignedTo?.some(({ id }) => id === assignee) === true
  );
}

/** Which cards a read is after, before any limit. */
interface CardFilter {
  view: CardView;
  /** Matched in the query, so a busy team's Board reads only that member's. */
  assignee?: string | undefined;
  status?: ActionItemStatus | undefined;
  /** Words the card holds. */
  text?: string | undefined;
}

type CardListFilter = NonNullable<
  NonNullable<
    Parameters<BoardContext["entityService"]["countEntities"]>[0]["options"]
  >["filter"]
>;

function storedFilter({
  view,
  assignee,
  status,
  text,
}: CardFilter): CardListFilter {
  return {
    ...(status ? { metadata: { status } } : {}),
    ...(assignee ? { metadataIncludes: { assignedTo: { id: assignee } } } : {}),
    ...(text ? { contentContains: text } : {}),
    ...view,
  };
}

/** One attention item, even if a blocked task is also overdue. */
export async function taskPriorities(
  context: BoardContext,
  view: CardView,
  assignee: string,
  today: string,
): Promise<string[]> {
  const heads = await Promise.all(
    (["open", "doing", "blocked"] as const).map(async (status) => {
      const [first] = await context.entityService.listEntities(
        {
          entityType: ACTION_ITEM_ENTITY_TYPE,
          options: {
            filter: storedFilter({ view, status, assignee }),
            sortFields: [
              { field: "dueDate", direction: "asc", nullsLast: true },
            ],
            limit: 1,
          },
        },
        actionItemSchema,
      );
      const due = first?.metadata.dueDate;
      const overdue = !!due && due < today;
      // Only an earlier deadline can hide a task due today in this column.
      const dueToday =
        due === today ||
        (overdue &&
          (await context.entityService.countEntities({
            entityType: ACTION_ITEM_ENTITY_TYPE,
            options: {
              filter: {
                ...storedFilter({ view, assignee }),
                metadata: { status, dueDate: today },
              },
            },
          })) > 0);
      return { overdue, dueToday, blocked: status === "blocked" && !!first };
    }),
  );
  return [
    ...(heads.some((head) => head.overdue) ? ["Overdue"] : []),
    ...(heads.some((head) => head.dueToday) ? ["Due today"] : []),
    ...(heads.some((head) => head.blocked) ? ["Blocked"] : []),
  ];
}

async function boardColumn(
  context: BoardContext,
  filter: CardFilter & { status: ActionItemStatus },
): Promise<ActionItemEntity[]> {
  return context.entityService.listEntities(
    {
      entityType: ACTION_ITEM_ENTITY_TYPE,
      options: {
        filter: storedFilter(filter),
        sortFields: [{ field: "updated", direction: "desc" }],
        limit: columnLimit(filter.status),
      },
    },
    actionItemSchema,
  );
}

/** A column's cards and how many it holds, which may be more than it shows. */
async function countedColumn(
  context: BoardContext,
  filter: CardFilter & { status: ActionItemStatus },
): Promise<{ cards: ActionItemEntity[]; count: number }> {
  const cards = await boardColumn(context, filter);
  return {
    cards,
    count:
      cards.length < columnLimit(filter.status)
        ? cards.length
        : await context.entityService.countEntities({
            entityType: ACTION_ITEM_ENTITY_TYPE,
            options: { filter: storedFilter(filter) },
          }),
  };
}

/** A next step has no date of its own: its entry's is on the Calendar. */
function dueDateOf(row: ActionItemEntity | NextStep): string | undefined {
  return "entry" in row ? undefined : row.metadata.dueDate;
}

type RowOrder = (
  one: ActionItemEntity | NextStep,
  other: ActionItemEntity | NextStep,
) => number;

export const byLastChange: RowOrder = (one, other) =>
  other.updated.localeCompare(one.updated);

/** The earliest due date first; one without comes after those with. */
const byDueDate: RowOrder = (one, other) => {
  const [a, b] = [dueDateOf(one), dueDateOf(other)];
  if (a === b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b);
};

export const listOrder =
  (sort: "due" | undefined): RowOrder =>
  (one, other) =>
    (sort ? byDueDate(one, other) : 0) || byLastChange(one, other);

/** Which row of the page each card and step is, from 1: on the board, of its column. */
export function pageRows(
  cards: readonly ActionItemEntity[],
  steps: readonly NextStep[],
  perspective: "board" | "list",
  sort: "due" | undefined,
): Map<ActionItemEntity | NextStep, number> {
  const columns =
    perspective === "list"
      ? [[...cards, ...steps].sort(listOrder(sort))]
      : COLUMNS.map(({ status }) => {
          const inside = cards.filter(
            (card) => card.metadata.status === status,
          );
          return status === "open"
            ? [...inside, ...steps].sort(byLastChange)
            : inside;
        });
  return new Map(
    columns.flatMap((rows) =>
      rows.map((shown, index) => [shown, index + 1] as const),
    ),
  );
}

/**
 * One page of the cards a filter leaves, last changed first unless asked by
 * due date. A project's cards are read by their membership, so they come in
 * and are narrowed here.
 */
export async function listedCards(
  context: BoardContext,
  filter: CardFilter,
  page: { offset: number; limit: number; sort?: "due" | undefined },
  within: ActionItemEntity[] | undefined,
): Promise<{ cards: ActionItemEntity[]; total: number }> {
  const { offset, limit, sort } = page;
  if (within) {
    const text = filter.text?.toLowerCase();
    const cards = within.filter(
      (card) =>
        assignedTo(card, filter.assignee) &&
        (!filter.status || card.metadata.status === filter.status) &&
        (!text || card.content.toLowerCase().includes(text)),
    );
    return {
      cards: (sort ? [...cards].sort(byDueDate) : cards).slice(
        offset,
        offset + limit,
      ),
      total: cards.length,
    };
  }
  const stored = storedFilter(filter);
  const [cards, total] = await Promise.all([
    context.entityService.listEntities(
      {
        entityType: ACTION_ITEM_ENTITY_TYPE,
        options: {
          filter: stored,
          sortFields: [
            ...(sort
              ? [
                  {
                    field: "dueDate",
                    direction: "asc" as const,
                    nullsLast: true,
                  },
                ]
              : []),
            { field: "updated", direction: "desc" },
          ],
          limit,
          offset,
        },
      },
      actionItemSchema,
    ),
    context.entityService.countEntities({
      entityType: ACTION_ITEM_ENTITY_TYPE,
      options: { filter: stored },
    }),
  ]);
  return { cards, total };
}

/** A project's members, split into the board's columns in their stored order. */
function byStatus(entities: ActionItemEntity[]): ActionItemEntity[][] {
  return COLUMNS.map(({ status }) =>
    entities.filter((entity) => entity.metadata.status === status),
  );
}

/** Both the tool and the page count complete columns before trimming the preview. */
export async function cardColumns(
  context: BoardContext,
  view: CardView,
  assignee: string | undefined,
  inProject: ActionItemEntity[] | undefined,
): Promise<{ cards: ActionItemEntity[]; count: number }[]> {
  return inProject
    ? byStatus(inProject.filter((card) => assignedTo(card, assignee))).map(
        (cards) => ({ cards, count: cards.length }),
      )
    : Promise.all(
        COLUMNS.map(({ status }) =>
          countedColumn(context, { status, view, assignee }),
        ),
      );
}
