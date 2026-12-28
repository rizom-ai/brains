import type { OperatorCaller, OperatorQueryReader } from "@brains/sdk/services";
import { isVisibleWithinScope } from "@brains/sdk/internal/service-runtime";
import type { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemSchema,
  type ActionItemEntity,
} from "@brains/action-items";
import type { BoardContext, CardView } from "./board-context";
import type { BoardScope } from "./board-scope";
import {
  COLUMNS,
  boardQuerySchema,
  listAsked,
  type dataSchema,
} from "./board-data";
import { toCard, toOpenCard } from "./board-cards";
import {
  byLastChange,
  cardColumns,
  columnLimit,
  listOrder,
  listedCards,
  taskPriorities,
} from "./card-queries";
import { inboxPreview } from "./inbox-tracking";
import { nextSteps, withNextSteps, type NextStep } from "./next-steps";
import {
  activeProject,
  definedProjectGrouping,
  projectMembers,
  projectOptions,
} from "./projects";

/** The list shows its cards this many at a time. */
const PAGE_LIMIT = 50;

/** What the list is narrowed to, and which of its pages it shows. */
interface ListShown extends NonNullable<ReturnType<typeof listAsked>> {
  offset: number;
  limit: number;
  total: number;
}

/** The cards a page shows, as columns or as a list. */
interface CardsShown {
  shown: (ActionItemEntity | NextStep)[];
  counts: number[];
  list?: ListShown;
}

/** What the columns show and how many each holds. */
async function readColumns(
  context: BoardContext,
  view: CardView,
  assignee: string | undefined,
  inProject: ActionItemEntity[] | undefined,
  steps: readonly NextStep[],
): Promise<CardsShown> {
  const columns = await cardColumns(context, view, assignee, inProject);
  return {
    // Reads come newest first, so Done keeps the latest finished.
    shown: COLUMNS.flatMap(({ status }, index) => {
      const cards = columns[index]?.cards ?? [];
      const rows =
        status === "open" ? [...cards, ...steps].sort(byLastChange) : cards;
      return rows.slice(0, columnLimit(status));
    }),
    counts: COLUMNS.map(
      ({ status }, index) =>
        (columns[index]?.count ?? 0) + (status === "open" ? steps.length : 0),
    ),
  };
}

/** The page of the list that was asked for, as it was narrowed. */
async function readList(
  context: BoardContext,
  asked: Omit<ListShown, "limit" | "total">,
  view: CardView,
  assignee: string | undefined,
  inProject: ActionItemEntity[] | undefined,
  steps: readonly NextStep[],
): Promise<CardsShown> {
  const { q, status, sort, offset } = asked;
  const { rows, total } = await withNextSteps<ActionItemEntity>(
    steps,
    { offset, limit: PAGE_LIMIT },
    listOrder(sort),
    (page) =>
      listedCards(
        context,
        { view, assignee, status, text: q },
        { ...page, sort },
        inProject,
      ),
  );
  return {
    shown: rows,
    counts: [],
    list: { ...asked, limit: PAGE_LIMIT, total },
  };
}

/** What the page shows its reader, as its query asks. */
export async function loadBoardPage(
  { context, deps, now, members }: BoardScope,
  caller: OperatorCaller | null,
  query: OperatorQueryReader,
  navigation: boolean,
): Promise<z.input<typeof dataSchema>> {
  if (!caller) throw new Error("The board requires a signed-in member");
  const { view, canUpdate, viewOf } = await context.cardReach(caller);
  const { visibilityScope } = view;
  /** Read through a group alone: theirs to change only by right. */
  const readOnly = (entity: ActionItemEntity): boolean =>
    !canUpdate && !isVisibleWithinScope(entity.visibility, visibilityScope);
  const at = now();
  const everyone = await members();
  const you = everyone.find((member) => member.id === caller.actor.id)?.id;
  if (navigation) {
    // Home needs only the member's priorities, not titles or board columns.
    const today = at.toISOString().slice(0, 10);
    const priorities = you
      ? await taskPriorities(context, view, `user:${you}`, today)
      : [];
    return {
      priorities,
      rows: [],
      counts: [],
      members: [],
      mine: true,
      canTake: false,
      cardVisibility: deps.visibility,
    };
  }
  const asked = query.get(boardQuerySchema);
  const definition = await definedProjectGrouping(
    context,
    deps.projectGrouping,
  );
  const grouping = definition?.key;
  const project =
    definition &&
    asked.project?.trim() &&
    asked.project.length <= 160 &&
    (!definition.values || definition.values.includes(asked.project))
      ? asked.project
      : undefined;
  if (
    (asked.project && !project) ||
    (asked.projectKey !== undefined && asked.projectKey !== grouping)
  )
    throw new Error(
      "Project unavailable. Open its tasks again from the project.",
    );
  const hasBrief = await activeProject(context, deps, view, grouping, project);
  if (asked.projectKey !== undefined && !hasBrief)
    throw new Error(
      "Project unavailable. Open its tasks again from the project.",
    );
  const options = grouping
    ? await projectOptions(context, grouping, view, project)
    : [];
  if (asked.assigned === "me" && !you)
    throw new Error("Your Board membership is unavailable.");
  const mine = asked.assigned === "me";
  const assignee = mine ? `user:${you}` : undefined;
  const inProject =
    grouping && project
      ? await projectMembers(context, {
          grouping,
          value: project,
          view,
        })
      : undefined;
  const narrowed = listAsked(asked);
  // Nobody is named on a next step, and it is always still to do.
  const steps =
    mine || (narrowed?.status && narrowed.status !== "open")
      ? []
      : await nextSteps(context, viewOf, {
          grouping: definition,
          project,
          text: narrowed?.q,
        });
  const { shown, counts, list } = narrowed
    ? await readList(
        context,
        { ...narrowed, offset: asked.offset },
        view,
        assignee,
        inProject,
        steps,
      )
    : await readColumns(context, view, assignee, inProject, steps);
  const selected = asked.card;
  const track = await inboxPreview(context, caller, asked, view);
  const opened = selected
    ? inProject
      ? inProject.find((item) => item.id === selected)
      : await context.entityService.getEntity(
          {
            entityType: ACTION_ITEM_ENTITY_TYPE,
            id: selected,
            ...view,
          },
          actionItemSchema,
        )
    : null;
  return {
    members: everyone,
    mine,
    cardVisibility: deps.visibility,
    ...(you ? { you } : {}),
    rows: shown.map((row) =>
      "entry" in row
        ? row
        : {
            ...toCard(row, at, definition?.field),
            readOnly: readOnly(row),
          },
    ),
    counts,
    ...(list ? { list } : {}),
    ...(opened
      ? {
          open: {
            ...toOpenCard(opened, definition?.field),
            readOnly: readOnly(opened),
          },
        }
      : selected
        ? { gone: selected }
        : {}),
    canTake: canUpdate,
    ...(track ? { track } : {}),
    ...(grouping
      ? {
          projects: {
            options,
            values: definition.values,
            multiple: definition.multiple,
            ...(project
              ? {
                  selected: {
                    name: project,
                    hasBrief,
                    // Studio names the grouping for its own tab.
                    inside: asked.projectKey !== undefined,
                  },
                }
              : {}),
          },
        }
      : {}),
  };
}
