import {
  defineEntityCatalog,
  lifecycleStepsFrom,
  type OperatorEntityCatalogDefinition,
} from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import { truncateText } from "@brains/utils/string-utils";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemStatusSchema,
  formatShortDate,
  type ActionItemStatus,
} from "@brains/action-items";
import {
  ACTION_ITEM_LIFECYCLE,
  LINKABLE_ID_LENGTH,
  blockAction,
  dropAction,
  finishAction,
  reopenAction,
  startAction,
  statusLabel,
  type BoardCard,
} from "./board-actions";
import type { pageCardSchema, rowSchema } from "./board-data";
import type { NextStep } from "./next-steps";

export const boardSources: OperatorEntityCatalogDefinition =
  defineEntityCatalog({
    id: "board-sources",
    label: "Tasks and their sources",
  });

const moveResult = {
  title: "Move",
  fields: { status: { label: "Outcome" } },
} as const;

export interface CardLink {
  label: string;
  target: { catalog: typeof boardSources; entityType: string; id: string };
}

/** A move a card offers; dropping it on that column takes the same step. */
interface CardMoveOf<TAction> {
  action: TAction;
  label: string;
  input: { entityType: string; entityId: string; from: ActionItemStatus };
  result: typeof moveResult;
  dropTarget?: ActionItemStatus;
}

export type CardMove =
  | CardMoveOf<typeof startAction>
  | CardMoveOf<typeof blockAction>
  | CardMoveOf<typeof finishAction>
  | CardMoveOf<typeof reopenAction>
  | CardMoveOf<typeof dropAction>;

/** Where an open card leads: its editor, and the entity it came from. */
export function cardLinks(id: string, source: BoardCard["source"]): CardLink[] {
  return [
    ...(id.length <= LINKABLE_ID_LENGTH
      ? [
          {
            label: "Open in editor",
            target: {
              catalog: boardSources,
              entityType: ACTION_ITEM_ENTITY_TYPE,
              id,
            },
          },
        ]
      : []),
    ...sourceLinks(source),
  ];
}

/** The entity a card came from, where it can be linked to. */
function sourceLinks(source: BoardCard["source"]): CardLink[] {
  return [
    ...(source && source.id.length <= LINKABLE_ID_LENGTH
      ? [
          {
            label: source.label,
            target: {
              catalog: boardSources,
              entityType: source.entityType,
              id: source.id,
            },
          },
        ]
      : []),
  ];
}

/** The steps open from the card's column, as the lifecycle declares them. */
function cardMoves(id: string, status: ActionItemStatus): CardMove[] {
  const input = {
    entityType: ACTION_ITEM_ENTITY_TYPE,
    entityId: id,
    from: status,
  };
  return lifecycleStepsFrom(ACTION_ITEM_LIFECYCLE, status).flatMap(
    (step): CardMove[] => {
      const label = step.label;
      const to = actionItemStatusSchema.safeParse(step.to);
      if (!to.success) return [];
      const move = { label, input, result: moveResult, dropTarget: to.data };
      switch (step.action) {
        case startAction.name:
          return [{ ...move, action: startAction }];
        case blockAction.name:
          return [{ ...move, action: blockAction }];
        case finishAction.name:
          return [{ ...move, action: finishAction }];
        case reopenAction.name:
          return [{ ...move, action: reopenAction }];
        // Dropping takes a card off the board, not onto a column.
        case dropAction.name:
          return [{ action: dropAction, label, input, result: moveResult }];
        default:
          return [];
      }
    },
  );
}

type ButtonOf<TMove> = TMove extends CardMove
  ? Omit<TMove, "dropTarget">
  : never;
export type CardButton = ButtonOf<CardMove>;

/** The moves as buttons: dropping belongs to the Board's columns. */
export function cardButtons(
  card: Pick<BoardCard, "id" | "status">,
): CardButton[] {
  return cardMoves(card.id, card.status).map((move) => {
    if (!("dropTarget" in move)) return move;
    const { dropTarget: _drop, ...button } = move;
    return button;
  });
}

/** Another entry's next step: read like a task, and opened where it is done. */
export interface StepRow {
  id: string;
  title: string;
  metadata: string[];
  badges?: { label: string }[];
  link?: { catalog: typeof boardSources; entityType: string; id: string };
}

export function stepItem(
  { id, title, projects, entry }: NextStep,
  project: string | undefined,
): StepRow {
  const badges = projectBadges(projects, project);
  return {
    id,
    title,
    metadata: [`${entry.kind}: ${truncateText(entry.title, 160)}`],
    ...(badges.length > 0 ? { badges } : {}),
    ...(entry.id.length <= LINKABLE_ID_LENGTH
      ? {
          link: {
            catalog: boardSources,
            entityType: entry.entityType,
            id: entry.id,
          },
        }
      : {}),
  };
}

/** The projects a row is in, without the one the whole page is about. */
function projectBadges(
  projects: readonly string[],
  project: string | undefined,
): { label: string }[] {
  return projects
    .filter((name) => name !== project)
    .slice(0, 8)
    .map((label) => ({ label }));
}

export interface CardRow<TMove> {
  id: string;
  title: string;
  metadata: string[];
  badges?: { label: string; tone?: "warn" | "good" }[];
  link: { detail: { itemId: string } };
  actionsLabel: string;
  links: CardLink[];
  actions: TMove[];
}

/** A card in the list: where it stands first, as no column says it. */
export function listItem(
  card: z.output<typeof rowSchema>,
  project: string | undefined,
): CardRow<CardButton> | StepRow {
  if ("entry" in card) {
    const { badges = [], ...row } = stepItem(card, project);
    return { ...row, badges: [{ label: statusLabel(card.status) }, ...badges] };
  }
  const { badges = [], ...row } = cardItem(card, project);
  const tone = ACTION_ITEM_LIFECYCLE.states.find(
    ({ id }) => id === card.status,
  )?.tone;
  return {
    ...row,
    badges: [
      {
        label: statusLabel(card.status),
        ...(tone === "warn" || tone === "good" ? { tone } : {}),
      },
      // A row carries at most ten.
      ...badges.slice(0, 9),
    ],
    actions: card.readOnly ? [] : cardButtons(card),
  };
}

/** A card, without the name of the one project the whole page is about. */
export function cardItem(
  card: z.output<typeof pageCardSchema>,
  project: string | undefined,
): CardRow<CardMove> {
  const projects = (card.projects ?? []).filter((name) => name !== project);
  return {
    id: card.id,
    title: card.title,
    metadata: [
      ...(projects.length > 8 ? [`+${projects.length - 8} more projects`] : []),
      ...card.assignees,
      card.dueDate ? `due ${formatShortDate(card.dueDate)}` : "",
      card.age,
      card.place ?? "",
    ].filter((segment) => segment.length > 0),
    ...(card.overdue || projects.length > 0
      ? {
          badges: [
            ...(card.overdue
              ? [{ label: "Overdue", tone: "warn" as const }]
              : []),
            ...projectBadges(projects, project),
          ],
        }
      : {}),
    link: { detail: { itemId: card.id } },
    links: sourceLinks(card.source),
    actionsLabel: "Move",
    actions: card.readOnly ? [] : cardMoves(card.id, card.status),
  };
}
