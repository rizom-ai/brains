import { SdkError, type OperatorCaller } from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemSchema,
  actionItemRevision,
} from "@brains/action-items";
import { levelView } from "./board-context";
import type { readInput, readOutput } from "./board-actions";
import type { BoardScope } from "./board-scope";
import { COLUMNS } from "./board-data";
import { toCard, toOpenCard } from "./board-cards";
import {
  COLUMN_LIMIT,
  cardColumns,
  columnLimit,
  listedCards,
  pageRows,
} from "./card-queries";
import { nextSteps } from "./next-steps";
import {
  activeProject,
  projectExists,
  projectMembers,
  unknownProject,
} from "./projects";

/** The brain is told of this many next steps, the last changed first. */
const STEPS_LISTED = 25;

/**
 * The cards by column, newest first, Done only its latest; asked for words
 * or for what was dropped, the cards wherever they stand.
 */
export async function readBoard(
  { context, deps, now, members, definition }: BoardScope,
  caller: OperatorCaller | null,
  input: z.output<typeof readInput>,
): Promise<z.input<typeof readOutput>> {
  if (!caller) throw new Error("The board requires a signed-in member");
  const view = levelView(caller);
  const at = now();
  const grouping = await definition();
  const assignee =
    input.assigned === "me" ? `user:${caller.actor.id}` : undefined;
  const inProject = input.project
    ? grouping
      ? await projectMembers(context, {
          grouping: grouping.key,
          value: input.project,
          view,
        })
      : []
    : undefined;
  const everyone = await members();
  const steps =
    input.card || input.assigned || (input.status && input.status !== "open")
      ? []
      : await nextSteps(context, () => view, {
          grouping,
          project: input.project,
          text: input.q,
        });
  const { present, card, projectKey, ...requested } = input;
  // Only the list takes words, a status or an order, so they mean the list.
  const narrowed = [input.q, input.sort, input.status].some(
    (asked) => asked !== undefined,
  );
  const perspective = narrowed ? "list" : (input.view ?? "board");
  // Says only that the page is the project's own, and grants nothing.
  const inside =
    projectKey !== undefined &&
    projectKey === grouping?.key &&
    (await activeProject(context, deps, view, grouping.key, input.project));
  const refuseUnknown = async (project: string): Promise<never> => {
    throw new SdkError("invalid_input", {
      publicMessage: await unknownProject(
        context,
        grouping?.key,
        view,
        project,
      ),
    });
  };
  if (present) {
    if (card !== undefined || (narrowed && input.view === "board"))
      throw new SdkError("invalid_input", {
        publicMessage:
          "The board takes no q, status or sort: leave them out, or read the list. A card is not opened with present.",
      });
    if (assignee && !everyone.some((member) => member.id === caller.actor.id))
      throw new SdkError("permission_denied", {
        publicMessage: "Only a member has tasks of their own here.",
      });
    if (
      input.project &&
      (!grouping ||
        (grouping.values && !grouping.values.includes(input.project)) ||
        (!inside &&
          !inProject?.length &&
          !steps.length &&
          !(await activeProject(
            context,
            deps,
            view,
            grouping.key,
            input.project,
          ))))
    )
      await refuseUnknown(input.project);
  } else if (
    input.project &&
    !inProject?.length &&
    !(grouping && (await projectExists(context, view, grouping, input.project)))
  ) {
    // No tasks here would read as none at all, when the name is not one.
    await refuseUnknown(input.project);
  }
  const columns =
    perspective === "board"
      ? await cardColumns(context, view, assignee, inProject)
      : undefined;
  const { cards: listed, total: cardCount } = columns
    ? {
        cards: COLUMNS.flatMap(
          ({ status }, index) =>
            columns[index]?.cards.slice(0, columnLimit(status)) ?? [],
        ),
        total: columns.reduce((sum, column) => sum + column.count, 0),
      }
    : await listedCards(
        context,
        { view, assignee, status: input.status, text: input.q },
        { offset: 0, limit: COLUMN_LIMIT, sort: input.sort },
        inProject,
      );
  const total = cardCount + steps.length;
  const opened = input.card
    ? inProject
      ? inProject.find((item) => item.id === input.card)
      : await context.entityService.getEntity(
          {
            entityType: ACTION_ITEM_ENTITY_TYPE,
            id: input.card,
            ...view,
          },
          actionItemSchema,
        )
    : null;
  // The page mixes the steps between the cards, so each says its row there.
  const row = steps.length
    ? pageRows(listed, steps, perspective, input.sort)
    : undefined;
  const cards = listed.map((entity) => ({
    ...(row && { row: row.get(entity) }),
    ...toCard(entity, at, grouping?.field),
    revision: actionItemRevision(entity),
  }));
  const open = opened ? toOpenCard(opened, grouping?.field) : undefined;
  // Chat omits the columns on a detail read. Keep pointers to possible
  // answers, not other cards' notes or deadlines. A shared source isn't
  // evidence that a requirement was met.
  const source = open?.status === "blocked" ? open.source : undefined;
  const references =
    source && !input.status && !input.project
      ? cards
          .filter(
            (card) =>
              card.status === "done" &&
              card.hasNotes &&
              card.source?.entityType === source.entityType &&
              card.source.id === source.id,
          )
          .map(({ id, title }) => ({ id, title }))
      : [];
  return {
    cards,
    ...(steps.length
      ? {
          nextSteps: steps.slice(0, STEPS_LISTED).map((step) => ({
            row: row?.get(step),
            nextStep: step.title,
            entityType: step.entry.entityType,
            entityId: step.entry.id,
            title: step.entry.title,
          })),
        }
      : {}),
    total,
    ...(present && {
      pageView: {
        query: Object.fromEntries(
          Object.entries({
            ...requested,
            ...(inside && { projectKey }),
            view: perspective,
          }).filter(
            (pair): pair is [string, string] => typeof pair[1] === "string",
          ),
        ),
        total,
      },
    }),
    members: everyone,
    ...(everyone.some((member) => member.id === caller.actor.id)
      ? { you: caller.actor.id }
      : {}),
    ...(open ? { open } : {}),
    ...(references.length ? { sameSourceDoneCardsWithNotes: references } : {}),
  };
}
