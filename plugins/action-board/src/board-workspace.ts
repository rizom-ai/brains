import {
  defineEntityCatalog,
  defineStudioWorkspace,
  defineAction,
  defineRead,
  workspaceActionOf,
  type ActionDefinition,
  type ReadDefinition,
  entityLifecycleSchema,
  lifecycleStepsFrom,
  type EntityLifecycle,
  type EntityLifecycleInput,
  type OperatorCaller,
  type OperatorRegionBlock,
} from "@brains/sdk/services";
import {
  permissionToVisibilityScope,
  type ContentVisibility,
} from "@brains/sdk/internal/service-runtime";
import type { BoardContext } from "./board-context";
import { z } from "@brains/utils/zod";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import { ACTION_ITEM_ENTITY_TYPE } from "@brains/action-items";
import {
  addActionItemNote,
  inboxCardId,
  moveActionItem,
  trackInboxItem,
  createActionItem,
} from "@brains/action-items";
import {
  actionItemBody,
  actionItemCapturedAt,
  actionItemSource,
  actionItemTitle,
} from "@brains/action-items";
import { formatAge, formatShortDate } from "@brains/action-items";
import {
  actionItemSchema,
  actionItemStatusSchema,
  type ActionItemEntity,
  type ActionItemStatus,
} from "@brains/action-items";
import {
  definedProjectGrouping,
  projectMembers,
  projectOptions,
} from "./projects";

const COLUMNS = [
  { status: "open", label: "To do", empty: "Nothing waiting to start." },
  { status: "doing", label: "Doing", empty: "Nobody is on anything yet." },
  { status: "blocked", label: "Blocked", empty: "Nothing is blocked." },
  {
    status: "done",
    label: "Done",
    empty: "Nothing finished in the last 14 days.",
  },
] as const satisfies readonly {
  status: ActionItemStatus;
  label: string;
  empty: string;
}[];

/** A matrix cell holds at most 100 items. */
const COLUMN_LIMIT = 100;
/** Done shows only the most recently finished cards. */
const DONE_LIMIT = 20;
/** Catalog links accept entity ids up to this length. */
const LINKABLE_ID_LENGTH = 120;

/**
 * Where an action item stands, and the steps between. The board's card moves
 * follow it, the shell refuses a step the card's state does not allow, and
 * Studio draws it on the item's own page.
 */
const ACTION_ITEM_LIFECYCLE_INPUT = {
  entityType: ACTION_ITEM_ENTITY_TYPE,
  initial: "open",
  states: [
    { id: "open", label: "To do" },
    { id: "doing", label: "Doing" },
    { id: "blocked", label: "Blocked", tone: "warn" },
    { id: "done", label: "Done", tone: "good" },
    { id: "dropped", label: "Dropped", aside: true },
  ],
  // In the order a card shows them.
  steps: [
    { action: "start", label: "Start", from: ["open"], to: "doing" },
    { action: "start", label: "Resume", from: ["blocked"], to: "doing" },
    { action: "block", label: "Block", from: ["open", "doing"], to: "blocked" },
    {
      action: "finish",
      label: "Mark done",
      from: ["open", "doing", "blocked"],
      to: "done",
      primary: true,
    },
    { action: "reopen", label: "To do", from: ["doing"], to: "open" },
    { action: "reopen", label: "Reopen", from: ["done"], to: "open" },
    {
      action: "drop",
      label: "Drop",
      from: ["open", "doing", "blocked", "done"],
      to: "dropped",
    },
  ],
} satisfies EntityLifecycleInput;

const ACTION_ITEM_LIFECYCLE: EntityLifecycle = entityLifecycleSchema.parse(
  ACTION_ITEM_LIFECYCLE_INPUT,
);

function statusLabel(status: ActionItemStatus): string {
  return (
    ACTION_ITEM_LIFECYCLE.states.find((state) => state.id === status)?.label ??
    status
  );
}

const cardSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  status: typeof actionItemStatusSchema;
  assignees: z.ZodArray<z.ZodString>;
  dueDate: z.ZodOptional<z.ZodString>;
  overdue: z.ZodBoolean;
  age: z.ZodString;
  place: z.ZodString;
  source: z.ZodOptional<
    z.ZodObject<{
      label: z.ZodString;
      entityType: z.ZodString;
      id: z.ZodString;
    }>
  >;
}> = z.object({
  id: z.string(),
  title: z.string(),
  status: actionItemStatusSchema,
  assignees: z.array(z.string()),
  /** When it is due, as YYYY-MM-DD; most cards have none. */
  dueDate: z.string().optional(),
  /** Still to do and past its due date. */
  overdue: z.boolean(),
  age: z.string(),
  place: z.string(),
  /** The entity the card came from; a card added on the board has none. */
  source: z
    .object({
      label: z.string(),
      entityType: z.string(),
      id: z.string(),
    })
    .optional(),
});

const openCardSchema: z.ZodObject<{
  id: z.ZodString;
  title: z.ZodString;
  text: z.ZodOptional<z.ZodString>;
  status: typeof actionItemStatusSchema;
  assignees: z.ZodArray<z.ZodString>;
  requesters: z.ZodArray<z.ZodString>;
  dueDate: z.ZodOptional<z.ZodString>;
  channel: z.ZodString;
  notes: z.ZodOptional<z.ZodString>;
  source: z.ZodOptional<
    z.ZodObject<{
      label: z.ZodString;
      entityType: z.ZodString;
      id: z.ZodString;
    }>
  >;
}> = z.object({
  id: z.string(),
  title: z.string(),
  /** The card's own words, when they say more than its title. */
  text: z.string().optional(),
  status: actionItemStatusSchema,
  assignees: z.array(z.string()),
  requesters: z.array(z.string()),
  dueDate: z.string().optional(),
  channel: z.string(),
  notes: z.string().optional(),
  /** The entity the card came from; a card added on the board has none. */
  source: z
    .object({ label: z.string(), entityType: z.string(), id: z.string() })
    .optional(),
});

/** An Inbox item a follow-up asked to track, carried in the URL. */
const trackSchema = z.object({
  sourceId: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  title: z.string(),
  summary: z.string(),
  /** The item already has its card. */
  tracked: z.boolean(),
});

/** The project the board is filtered to, rolled up. */
const rollupSchema = z.object({
  name: z.string(),
  counts: z.array(
    z.object({
      status: actionItemStatusSchema,
      label: z.string(),
      count: z.number(),
    }),
  ),
  blocked: z.array(z.object({ id: z.string(), title: z.string() })),
});

const projectsSchema = z.object({
  options: z.array(
    z.object({ value: z.string(), label: z.string(), count: z.number() }),
  ),
  selected: rollupSchema.optional(),
});

const memberSchema: z.ZodObject<{ id: z.ZodString; name: z.ZodString }> =
  z.object({ id: z.string(), name: z.string() });

/** A brain member a card can be assigned to. */
export type BoardMember = z.output<typeof memberSchema>;

const dataSchema = z.object({
  cards: z.array(cardSchema),
  /** Who a card can be assigned to: the brain's members. */
  members: z.array(memberSchema),
  /** The caller's own member id, when they are a member, for a card that is theirs. */
  you: z.string().optional(),
  mine: z.boolean(),
  cardVisibility: contentVisibilitySchema,
  open: openCardSchema.optional(),
  track: trackSchema.optional(),
  /** Present when the brain defines a project grouping over action items. */
  projects: projectsSchema.optional(),
});

/** The open card lives in the URL, so a reload reopens it. */
const boardQuerySchema = z.object({
  assigned: z.string().optional(),
  card: z.string().optional(),
  project: z.string().optional(),
  trackSource: z.string().optional(),
  trackType: z.string().optional(),
  trackId: z.string().optional(),
  trackTitle: z.string().optional(),
  trackSummary: z.string().optional(),
});

type OpenCard = z.output<typeof openCardSchema>;

type Projects = z.output<typeof projectsSchema>;

type BoardCard = z.output<typeof cardSchema>;

const boardSources = defineEntityCatalog({
  id: "board-sources",
  label: "Action items and their sources",
});

/**
 * What went wrong with a board action, in a sentence for the person who ran
 * it. An action that worked says nothing: the board itself shows the change.
 */
const moveResultSchema: z.ZodObject<{ status: z.ZodOptional<z.ZodString> }> =
  z.object({ status: z.string().optional() });

const moveResult = {
  title: "Move",
  fields: { status: { label: "Outcome" } },
} as const;

/**
 * A step on a card: the entry it moves and, from the board, the column the
 * card was seen in. Studio names only the entry.
 */
const stepInput: z.ZodObject<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  from: z.ZodOptional<typeof actionItemStatusSchema>;
}> = z.object({
  entityType: z.string(),
  entityId: z.string(),
  from: actionItemStatusSchema.optional(),
});

type BoardStep<TName extends string> = ActionDefinition<
  TName,
  typeof stepInput,
  typeof moveResultSchema
>;

/** A card's step, as the agent takes it: the action item it moves. */
function stepAction<const TName extends string>(
  name: TName,
  description: string,
): BoardStep<TName> {
  return defineAction({
    name,
    description: `${description} Takes the card as { entityType: "action-item", entityId }.`,
    permission: "trusted",
    lifecycle: ACTION_ITEM_LIFECYCLE_INPUT,
    input: stepInput,
    output: moveResultSchema,
  });
}

export const boardStart: BoardStep<"start"> = stepAction(
  "start",
  "Start a card, or resume a blocked one: it moves to Doing.",
);
export const boardBlock: BoardStep<"block"> = stepAction(
  "block",
  "Mark a card to do or under way as blocked.",
);
export const boardFinish: BoardStep<"finish"> = stepAction(
  "finish",
  "Mark a card done.",
);
export const boardReopen: BoardStep<"reopen"> = stepAction(
  "reopen",
  "Move a card under way or done back to To do.",
);
export const boardDrop: BoardStep<"drop"> = defineAction({
  name: "drop",
  description:
    'Drop a card off the board; the Library keeps it. Takes the card as { entityType: "action-item", entityId }.',
  permission: "trusted",
  destructive: true,
  confirmation: {
    kind: "static",
    message:
      "Drop this action item? It leaves the board; the Library keeps it.",
  },
  lifecycle: ACTION_ITEM_LIFECYCLE_INPUT,
  input: stepInput,
  output: moveResultSchema,
});

const noteInput: z.ZodObject<{ id: z.ZodString; text: z.ZodString }> = z.object(
  {
    id: z.string().describe("The card's id."),
    text: z.string().trim().min(1).max(2_000),
  },
);
export const boardNote: ActionDefinition<
  "note",
  typeof noteInput,
  typeof moveResultSchema
> = defineAction({
  name: "note",
  description: "Add a note to a card, under the caller's name.",
  permission: "trusted",
  input: noteInput,
  output: moveResultSchema,
});

const trackInput: z.ZodObject<{
  sourceId: z.ZodString;
  entityType: z.ZodString;
  entityId: z.ZodString;
  title: z.ZodString;
  text: z.ZodString;
  assigneeId: z.ZodOptional<z.ZodString>;
}> = z.object({
  sourceId: z.string().min(1),
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  title: z.string().trim().min(1).max(500),
  text: z.string().max(4_000),
  /** The member who should do it. */
  assigneeId: z.string().max(200).optional(),
});
export const boardTrack: ActionDefinition<
  "track",
  typeof trackInput,
  typeof moveResultSchema
> = defineAction({
  name: "track",
  description:
    "Track an Inbox item as a card that links back to it: the item's sourceId, and the entity it names as entityType and entityId.",
  permission: "trusted",
  input: trackInput,
  output: moveResultSchema,
});

const createInput: z.ZodObject<{
  sourceNoteId: z.ZodOptional<z.ZodString>;
  sourceNoteHash: z.ZodOptional<z.ZodString>;
  expectedVisibility: z.ZodOptional<typeof contentVisibilitySchema>;
  title: z.ZodString;
  text: z.ZodOptional<z.ZodString>;
  assigneeId: z.ZodOptional<z.ZodString>;
  dueDate: z.ZodOptional<z.ZodISODate>;
}> = z.object({
  sourceNoteId: z.string().max(LINKABLE_ID_LENGTH).optional(),
  sourceNoteHash: z.string().max(256).optional(),
  expectedVisibility: contentVisibilitySchema.optional(),
  title: z.string().trim().min(1).max(500),
  text: z.string().max(4_000).optional(),
  /** The member who should do it. */
  assigneeId: z
    .string()
    .max(200)
    .optional()
    .describe("A member's id, as action-board_list lists them."),
  /** When it is due, as a calendar date (YYYY-MM-DD). */
  dueDate: z.iso.date().optional(),
});
export const boardCreate: ActionDefinition<
  "create",
  typeof createInput,
  typeof moveResultSchema
> = defineAction({
  name: "create",
  description:
    "Add a card to To do: a title, and text, dueDate (YYYY-MM-DD) and assigneeId when asked. The caller's own member id is action-board_list's `you`; with no `you`, the caller is not a member, so add their card unassigned and say so rather than ask.",
  permission: "trusted",
  input: createInput,
  output: moveResultSchema,
});

const readInput: z.ZodObject<{
  status: z.ZodOptional<
    z.ZodEnum<{
      open: "open";
      doing: "doing";
      blocked: "blocked";
      done: "done";
    }>
  >;
  card: z.ZodOptional<z.ZodString>;
}> = z.object({
  status: z
    .enum(["open", "doing", "blocked", "done"])
    .optional()
    .describe("Only the cards in this column."),
  card: z
    .string()
    .optional()
    .describe("A card's id, to read its text and notes as well."),
});
const readOutput: z.ZodObject<{
  cards: z.ZodArray<typeof cardSchema>;
  members: z.ZodArray<typeof memberSchema>;
  you: z.ZodOptional<z.ZodString>;
  open: z.ZodOptional<typeof openCardSchema>;
}> = z.object({
  cards: z.array(cardSchema),
  /** Who a card can be assigned to: the brain's members. */
  members: z.array(memberSchema),
  /** The caller's own member id, when they are a member. */
  you: z.string().optional(),
  open: openCardSchema.optional(),
});
export const boardRead: ReadDefinition<
  "list",
  typeof readInput,
  typeof readOutput
> = defineRead({
  name: "list",
  description:
    "Read the Board: the team's action items (cards) in To do, Doing, Blocked and Done, each with its id, status, assignees and due date; the members a card can be assigned to; and `you`, the caller's own member id. Use the listed id and status directly to move a card or add a note. Pass `card` only to read its text and existing notes.",
  permission: "trusted",
  input: readInput,
  output: readOutput,
});

const startAction = workspaceActionOf(boardStart, { label: "Start" });
const blockAction = workspaceActionOf(boardBlock, { label: "Block" });
const finishAction = workspaceActionOf(boardFinish, { label: "Mark done" });
const reopenAction = workspaceActionOf(boardReopen, { label: "Reopen" });

const STEP_ACTIONS = [
  startAction,
  blockAction,
  finishAction,
  reopenAction,
] as const;
type StepAction = (typeof STEP_ACTIONS)[number];

const noteAction = workspaceActionOf(boardNote, { label: "Add a note" });

const noteResult = {
  title: "Note",
  fields: { status: { label: "Outcome" } },
} as const;

const trackAction = workspaceActionOf(boardTrack, {
  label: "Track as action item",
});

const createAction = workspaceActionOf(boardCreate, { label: "New card" });

const createResult = {
  title: "New card",
  fields: { status: { label: "Outcome" } },
} as const;

const trackResult = {
  title: "Track",
  fields: { status: { label: "Outcome" } },
} as const;

const dropAction = workspaceActionOf(boardDrop, { label: "Drop" });

type BoardAction =
  | StepAction
  | typeof dropAction
  | typeof noteAction
  | typeof trackAction
  | typeof createAction;

/** The project filter and, once a project is chosen, its roll-up. */
function projectBlocks(projects: Projects): OperatorRegionBlock<BoardAction>[] {
  const selected = projects.selected;
  return [
    {
      type: "query",
      id: "board-projects",
      controls: [
        {
          key: "project",
          label: "Project",
          allLabel: "All projects",
          ...(selected ? { value: selected.name } : {}),
          options: projects.options,
        },
      ],
    },
    ...(selected
      ? [
          {
            type: "card" as const,
            id: "project-rollup",
            label: selected.name,
            presentation: "section" as const,
            blocks: [
              {
                type: "stats" as const,
                id: "project-counts",
                items: selected.counts.map(({ status, label, count }) => ({
                  label,
                  value: count,
                  ...(status === "blocked" && count > 0
                    ? { tone: "warn" as const }
                    : {}),
                })),
              },
              {
                type: "list" as const,
                id: "project-blocked",
                presentation: "attention" as const,
                empty: "Nothing in this project is blocked.",
                items: selected.blocked.map((card) => ({
                  id: card.id,
                  title: card.title,
                })),
              },
            ],
          },
        ]
      : []),
  ];
}

/** The open card's panels: its text, facts, notes, and a note form. */
function openCardBlocks(card: OpenCard): OperatorRegionBlock<BoardAction>[] {
  return [
    ...(card.text
      ? [{ type: "text" as const, id: "card-text", text: card.text }]
      : []),
    {
      type: "key-values",
      id: "card-facts",
      items: [
        { label: "Status", value: statusLabel(card.status) },
        ...(card.assignees.length > 0
          ? [{ label: "Assigned to", value: card.assignees.join(", ") }]
          : []),
        ...(card.requesters.length > 0
          ? [{ label: "Requested by", value: card.requesters.join(", ") }]
          : []),
        ...(card.dueDate
          ? [{ label: "Due", value: formatShortDate(card.dueDate) }]
          : []),
        { label: "From", value: card.channel },
      ],
    },
    ...(card.notes
      ? [
          {
            type: "text" as const,
            id: "card-notes",
            label: "Notes",
            text: card.notes,
          },
        ]
      : []),
    {
      type: "actions",
      id: "card-moves",
      // In the open card a move is a button; dropping belongs to the board.
      items: cardMoves(card.id, card.status).map((move) => {
        if (!("dropTarget" in move)) return move;
        const { dropTarget: _drop, ...button } = move;
        return button;
      }),
    },
    ...(cardLinks(card.id, card.source).length > 0
      ? [
          {
            type: "links" as const,
            id: "card-links",
            items: cardLinks(card.id, card.source),
          },
        ]
      : []),
    {
      type: "action",
      id: "card-note",
      action: noteAction,
      label: "Add a note",
      input: { id: card.id },
      form: {
        presentation: "inline",
        submitLabel: "Add note",
        fields: { text: { label: "Note", control: "text" } },
      },
      result: noteResult,
    },
  ];
}

const boardWorkspace = defineStudioWorkspace({
  id: "board",
  label: "Board",
  description: "The team's action items, by where they stand.",
  priority: 15,
  permission: "trusted",
  section: "home",
  entityCatalog: boardSources,
  query: boardQuerySchema,
  data: dataSchema,
  actions: [...STEP_ACTIONS, dropAction, noteAction, trackAction, createAction],
  lifecycle: ACTION_ITEM_LIFECYCLE_INPUT,
  // The agent reads and works the Board through action-board_list and _act.
  agent: false,
  view: ({ data }) => ({
    title: "Board",
    description: "Action items from the team's conversations.",
    ...(data.you
      ? {
          headQuery: {
            key: "assigned",
            label: "Assignment",
            allLabel: "Everyone",
            allFirst: true,
            ...(data.mine ? { value: "me" } : {}),
            options: [{ value: "me", label: "Assigned to me" }],
          },
        }
      : {}),
    // The board's one primary action, in the head as every page has it.
    primaryAction: {
      action: createAction,
      label: "New card",
      input: {
        ...unassignable(data.members),
        expectedVisibility: data.cardVisibility,
        sourceNoteId: "",
        sourceNoteHash: "",
      },
      form: {
        presentation: "disclosure" as const,
        submitLabel: "Add to To do",
        fields: {
          title: { label: "Title", control: "text" as const },
          text: { label: "Details", control: "textarea" as const },
          ...assigneeField(data.members),
          dueDate: { label: "Due", control: "date" as const },
        },
      },
      result: createResult,
    },
    blocks: [
      ...(data.projects ? projectBlocks(data.projects) : []),
      ...(data.track
        ? [
            {
              type: "card" as const,
              id: "track",
              label: "Track as action item",
              presentation: "feature" as const,
              blocks: data.track.tracked
                ? [
                    {
                      type: "text" as const,
                      id: "track-done",
                      text: "This Inbox item is on the board.",
                    },
                  ]
                : [
                    {
                      type: "text" as const,
                      id: "track-source",
                      text: `From the Inbox: ${data.track.title}`,
                    },
                    {
                      type: "action" as const,
                      id: "track-form",
                      action: trackAction,
                      label: "Track on the board",
                      input: {
                        ...unassignable(data.members),
                        sourceId: data.track.sourceId,
                        entityType: data.track.entityType,
                        entityId: data.track.entityId,
                        title: data.track.title,
                        text: data.track.summary,
                      },
                      form: {
                        presentation: "inline" as const,
                        submitLabel: "Track on the board",
                        fields: {
                          title: { label: "Title", control: "text" as const },
                          text: {
                            label: "Details",
                            control: "textarea" as const,
                          },
                          ...assigneeField(data.members),
                        },
                      },
                      result: trackResult,
                    },
                  ],
            },
          ]
        : []),
      {
        type: "detail",
        id: "board-detail",
        queryKey: "card",
        empty: "Select a card to read it.",
        master: {
          type: "matrix",
          id: "board",
          columns: 4,
          cells: COLUMNS.map((column) => ({
            id: column.status,
            label: column.label,
            ...(column.status === "blocked" ? { tone: "warn" as const } : {}),
            empty: column.empty,
            items: data.cards
              .filter((card) => card.status === column.status)
              .map(cardItem),
          })),
        },
        ...(data.open
          ? {
              open: {
                forId: data.open.id,
                title: data.open.title,
                blocks: openCardBlocks(data.open),
              },
            }
          : {}),
      },
    ],
  }),
});

/** The Assign to choice, among the brain's members; none when it has none. */
function assigneeField(members: readonly BoardMember[]): {
  assigneeId?: {
    label: string;
    control: "select";
    options: { value: string; label: string }[];
  };
} {
  if (members.length === 0) return {};
  return {
    assigneeId: {
      label: "Assign to",
      control: "select",
      options: members.map((member) => ({
        value: member.id,
        label: member.name,
      })),
    },
  };
}

/**
 * With no members to choose from, the form offers no Assign to, so the action
 * input carries the empty choice instead: Studio needs every input field
 * either on the form or bound.
 */
function unassignable(members: readonly BoardMember[]): {
  assigneeId?: string;
} {
  return members.length === 0 ? { assigneeId: "" } : {};
}

interface CardLink {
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

type CardMove =
  | CardMoveOf<typeof startAction>
  | CardMoveOf<typeof blockAction>
  | CardMoveOf<typeof finishAction>
  | CardMoveOf<typeof reopenAction>
  | CardMoveOf<typeof dropAction>;

/** Where a card leads: its editor, and the entity it came from. */
function cardLinks(id: string, source: BoardCard["source"]): CardLink[] {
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

function cardItem(card: BoardCard): {
  id: string;
  title: string;
  metadata: string[];
  link: { detail: { itemId: string } };
  actionsLabel: string;
  links: CardLink[];
  actions: CardMove[];
} {
  return {
    id: card.id,
    title: card.title,
    metadata: [
      ...card.assignees,
      card.dueDate ? `due ${formatShortDate(card.dueDate)}` : "",
      card.age,
      card.place,
    ].filter((segment) => segment.length > 0),
    ...(card.overdue ? { badges: [{ label: "Overdue", tone: "warn" }] } : {}),
    link: { detail: { itemId: card.id } },
    links: cardLinks(card.id, card.source),
    actionsLabel: "Move",
    actions: cardMoves(card.id, card.status),
  };
}

/** Still to do or under way, and its due date has passed (UTC days). */
function isOverdue(entity: ActionItemEntity, now: Date): boolean {
  const due = entity.metadata.dueDate;
  const finished =
    entity.metadata.status === "done" || entity.metadata.status === "dropped";
  return !!due && !finished && due < now.toISOString().slice(0, 10);
}

function toCard(entity: ActionItemEntity, now: Date): BoardCard {
  const source = actionItemSource(entity);
  return {
    id: entity.id,
    title: actionItemTitle(entity),
    status: entity.metadata.status,
    assignees: (entity.metadata.assignedTo ?? []).map(
      (assignee) => assignee.name,
    ),
    ...(entity.metadata.dueDate ? { dueDate: entity.metadata.dueDate } : {}),
    overdue: isOverdue(entity, now),
    age: formatAge(actionItemCapturedAt(entity), now),
    place: source.place,
    ...(source.link
      ? {
          source: {
            label: source.link.label,
            entityType: source.link.entityType,
            id: source.link.entityId,
          },
        }
      : {}),
  };
}

/** The card text and its Notes section, from the markdown body. */
function splitBody(entity: ActionItemEntity): { text: string; notes?: string } {
  const body = actionItemBody(entity.content)
    .trimStart()
    .replace(/^#\s+.+\n+/, "");
  const [text = "", notes] = body.split(/^## Notes\s*$/m);
  const trimmedNotes = notes?.trim();
  return {
    text: text.trim(),
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  };
}

function toOpenCard(entity: ActionItemEntity): OpenCard {
  const { text, notes } = splitBody(entity);
  return {
    id: entity.id,
    title: actionItemTitle(entity),
    ...(text.length > 0 && text !== actionItemTitle(entity) ? { text } : {}),
    status: entity.metadata.status,
    assignees: (entity.metadata.assignedTo ?? []).map(
      (assignee) => assignee.name,
    ),
    requesters: (entity.metadata.requestedBy ?? []).flatMap((requester) =>
      requester.name ? [requester.name] : [],
    ),
    ...(entity.metadata.dueDate ? { dueDate: entity.metadata.dueDate } : {}),
    channel: actionItemSource(entity).place,
    ...(notes ? { notes } : {}),
    ...cardSource(entity),
  };
}

function assignedTo(
  entity: ActionItemEntity,
  assignee: string | undefined,
): boolean {
  return (
    !assignee ||
    entity.metadata.assignedTo?.some(({ id }) => id === assignee) === true
  );
}

/** Match the member id before the display limit, even on a busy team’s Board. */
async function boardColumn(
  context: BoardContext,
  status: ActionItemStatus,
  visibilityScope: ContentVisibility,
  assignee: string | undefined,
): Promise<ActionItemEntity[]> {
  const column: ActionItemEntity[] = [];
  const limit = status === "done" ? DONE_LIMIT : COLUMN_LIMIT;
  for (let offset = 0; column.length < limit; offset += COLUMN_LIMIT) {
    const page = await context.entityService.listEntities(
      {
        entityType: ACTION_ITEM_ENTITY_TYPE,
        options: {
          filter: { metadata: { status }, visibilityScope },
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: COLUMN_LIMIT,
          offset,
        },
      },
      actionItemSchema,
    );
    column.push(...page.filter((entity) => assignedTo(entity, assignee)));
    if (page.length < COLUMN_LIMIT) break;
  }
  return column.slice(0, limit);
}

/** A project's members, split into the board's columns in their stored order. */
function byStatus(entities: ActionItemEntity[]): ActionItemEntity[][] {
  return COLUMNS.map(({ status }) =>
    entities.filter((entity) => entity.metadata.status === status),
  );
}

export interface BoardWorkspaceDeps {
  now?: () => Date;
  /** The grouping whose values are projects; the board offers none until the brain defines it. */
  projectGrouping?: string;
  /** The visibility the brain gives action items, for cards tracked from the Inbox. */
  visibility: ContentVisibility;
  /** The brain's members, who cards can be assigned to; none where unknown. */
  members?: () => Promise<readonly BoardMember[]>;
}

const NOT_A_MEMBER = "That person is not a member of this brain.";

type MoveOutcome = z.output<typeof moveResultSchema>;

/** What the Board does, for its page and the agent alike, as the caller. */
export interface BoardHandlers {
  now(): Date;
  members(): Promise<BoardMember[]>;
  /** Takes a declared step; the shell has checked the card's state allows it. */
  step(
    caller: OperatorCaller | null,
    action: string,
    input: { entityId: string; from?: ActionItemStatus | undefined },
  ): Promise<MoveOutcome>;
  note(
    caller: OperatorCaller | null,
    input: z.output<typeof noteInput>,
  ): Promise<MoveOutcome>;
  track(
    caller: OperatorCaller | null,
    input: z.output<typeof trackInput>,
  ): Promise<MoveOutcome>;
  create(
    caller: OperatorCaller | null,
    input: z.output<typeof createInput>,
  ): Promise<MoveOutcome>;
  /** The cards by column, newest first, Done only its latest. */
  read(
    caller: OperatorCaller | null,
    input: z.output<typeof readInput>,
  ): Promise<z.input<typeof readOutput>>;
}

export function createBoardHandlers(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
): BoardHandlers {
  const now = (): Date => deps.now?.() ?? new Date();
  const members = async (): Promise<BoardMember[]> => [
    ...((await deps.members?.()) ?? []),
  ];
  /** The member an action names, or false when it names someone else. */
  const assigneeFor = async (
    assigneeId: string | undefined,
  ): Promise<{ name: string; id: string } | undefined | false> => {
    if (!assigneeId) return undefined;
    const member = (await members()).find(({ id }) => id === assigneeId);
    return member ? { name: member.name, id: `user:${member.id}` } : false;
  };

  const move = async (
    caller: OperatorCaller,
    request: { id: string; from: ActionItemStatus; to: ActionItemStatus },
  ): Promise<MoveOutcome> => {
    const result = await moveActionItem(
      {
        entityService: context.entityService,
        visibilityScope: permissionToVisibilityScope(caller.permission),
        now,
      },
      request,
    );
    // Outcomes travel as the action result: the host redacts thrown errors.
    switch (result.status) {
      case "moved":
        return {};
      case "not-found":
        return { status: "This card is no longer on the board." };
      case "conflict":
        return {
          status: `This card is now ${statusLabel(result.current)}; your move was not applied.`,
        };
    }
  };

  return {
    now,
    members,
    async step(caller, actionName, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Moving a card requires a signed-in member");
      const to = actionItemStatusSchema.safeParse(
        ACTION_ITEM_LIFECYCLE.steps.find(
          (declared) => declared.action === actionName,
        )?.to,
      );
      if (!to.success) throw new Error(`The board has no step "${actionName}"`);
      // From Studio and the agent the card's column is whatever it is now.
      const from =
        input.from ??
        (
          await context.entityService.getEntity(
            {
              entityType: ACTION_ITEM_ENTITY_TYPE,
              id: input.entityId,
              visibilityScope: permissionToVisibilityScope(caller.permission),
            },
            actionItemSchema,
          )
        )?.metadata.status;
      if (!from) return { status: "This card is no longer on the board." };
      return move(caller, { id: input.entityId, from, to: to.data });
    },
    async track(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Tracking requires a signed-in member");
      const assignee = await assigneeFor(input.assigneeId);
      if (assignee === false) return { status: NOT_A_MEMBER };
      const result = await trackInboxItem(
        {
          entityService: context.entityService,
          visibility: deps.visibility,
          now,
        },
        {
          sourceRef: {
            sourceId: input.sourceId,
            entityType: input.entityType,
            entityId: input.entityId,
          },
          title: input.title,
          text: input.text,
          assignee,
          actor: caller.ref,
          actorName: caller.actor.displayName,
        },
      );
      return result.status === "tracked"
        ? {}
        : { status: "This Inbox item is already on the board." };
    },
    async create(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Adding a card requires a signed-in member");
      if (
        input.expectedVisibility &&
        input.expectedVisibility !== deps.visibility
      )
        return {
          status:
            "The card audience changed. Review the card before adding it.",
        };
      if (input.sourceNoteId || input.sourceNoteHash) {
        // Never widen the note’s audience, even if it changed after the handoff.
        const note =
          input.sourceNoteId &&
          (await context.entityService.getEntity({
            entityType: "note",
            id: input.sourceNoteId,
            visibilityScope: permissionToVisibilityScope(caller.permission),
          }));
        if (
          !note ||
          !input.sourceNoteHash ||
          note.contentHash !== input.sourceNoteHash ||
          !input.expectedVisibility ||
          (note.visibility !== "public" && note.visibility !== "shared") ||
          (deps.visibility === "public" && note.visibility !== "public") ||
          (deps.visibility === "restricted" && caller.permission !== "admin")
        )
          return {
            status:
              "The source note changed or cannot be shared with this audience. Review the note before creating a new card.",
          };
      }
      const assignee = await assigneeFor(input.assigneeId);
      if (assignee === false) return { status: NOT_A_MEMBER };
      await createActionItem(
        {
          entityService: context.entityService,
          visibility: deps.visibility,
          now,
        },
        {
          title: input.title,
          text: input.text ?? "",
          assignee,
          dueDate: input.dueDate,
          actor: caller.ref,
          actorName: caller.actor.displayName,
          // Asked for in a conversation, the card names it, as one the
          // brain found there does.
          origin: input.sourceNoteId
            ? {
                kind: "board",
                sourceRef: {
                  sourceId: "note",
                  entityType: "note",
                  entityId: input.sourceNoteId,
                },
              }
            : caller.conversation
              ? { kind: "conversation", ...caller.conversation }
              : { kind: "board" },
        },
      );
      return {};
    },
    async note(caller, input): Promise<MoveOutcome> {
      if (!caller) throw new Error("Adding a note requires a signed-in member");
      const result = await addActionItemNote(
        {
          entityService: context.entityService,
          visibilityScope: permissionToVisibilityScope(caller.permission),
          now,
        },
        { id: input.id, text: input.text, actorName: caller.actor.displayName },
      );
      return result.status === "noted"
        ? {}
        : {
            status:
              result.status === "not-found"
                ? "This card is no longer on the board."
                : "This card changed while you wrote; add the note again.",
          };
    },
    async read(caller, input): Promise<z.input<typeof readOutput>> {
      if (!caller) throw new Error("The board requires a signed-in member");
      const visibilityScope = permissionToVisibilityScope(caller.permission);
      const at = now();
      const listed = await Promise.all(
        COLUMNS.filter(
          ({ status }) => input.status === undefined || status === input.status,
        ).map(async ({ status }) => {
          const entities = await context.entityService.listEntities(
            {
              entityType: ACTION_ITEM_ENTITY_TYPE,
              options: {
                filter: { metadata: { status }, visibilityScope },
                sortFields: [{ field: "updated", direction: "desc" }],
                limit: COLUMN_LIMIT,
              },
            },
            actionItemSchema,
          );
          return status === "done" ? entities.slice(0, DONE_LIMIT) : entities;
        }),
      );
      const opened = input.card
        ? await context.entityService.getEntity(
            {
              entityType: ACTION_ITEM_ENTITY_TYPE,
              id: input.card,
              visibilityScope,
            },
            actionItemSchema,
          )
        : null;
      const everyone = await members();
      return {
        cards: listed.flat().map((entity) => toCard(entity, at)),
        members: everyone,
        ...(everyone.some((member) => member.id === caller.actor.id)
          ? { you: caller.actor.id }
          : {}),
        ...(opened ? { open: toOpenCard(opened) } : {}),
      };
    },
  };
}

/** Registers the Board workspace; a no-op where Studio does not run. */
export async function registerBoardWorkspace(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
  handlers: BoardHandlers = createBoardHandlers(context, deps),
): Promise<string | undefined> {
  const { now, members } = handlers;

  if (!context.studio.isAvailable()) return undefined;
  return context.studio.register(
    context.studio.source({
      definition: boardWorkspace,
      bind: (bindingContext) =>
        boardWorkspace.bind(bindingContext, {
          // A card links to whatever its source is: a summary or an Inbox item's entity.
          listEntityTypes: () => context.entityService.getEntityTypes(),
          load: async ({ caller, query }) => {
            if (!caller)
              throw new Error("The board requires a signed-in member");
            const visibilityScope = permissionToVisibilityScope(
              caller.permission,
            );
            const at = now();
            const asked = query.get(boardQuerySchema);
            const grouping = deps.projectGrouping
              ? await definedProjectGrouping(context, deps.projectGrouping)
              : undefined;
            const options = grouping
              ? await projectOptions(context, grouping, visibilityScope)
              : [];
            const project = options.find(
              (option) => option.value === asked.project,
            )?.value;
            const everyone = await members();
            const you = everyone.find(
              (member) => member.id === caller.actor.id,
            )?.id;
            const mine = Boolean(you && asked.assigned === "me");
            const assignee = mine ? `user:${you}` : undefined;
            const columns =
              grouping && project
                ? byStatus(
                    (
                      await projectMembers(context, {
                        grouping,
                        value: project,
                        visibilityScope,
                      })
                    ).filter((entity) => assignedTo(entity, assignee)),
                  )
                : await Promise.all(
                    COLUMNS.map(({ status }) =>
                      boardColumn(context, status, visibilityScope, assignee),
                    ),
                  );
            const [open = [], doing = [], blocked = [], done = []] = columns;
            // Both reads come newest first, so Done keeps the latest finished.
            const finished = done.slice(0, DONE_LIMIT);
            const shown = [open, doing, blocked, finished];
            const selected = asked.card;
            const track =
              asked.trackSource && asked.trackType && asked.trackId
                ? {
                    sourceId: asked.trackSource,
                    entityType: asked.trackType,
                    entityId: asked.trackId,
                    title: asked.trackTitle ?? "",
                    summary: asked.trackSummary ?? "",
                    tracked:
                      (await context.entityService.getEntity({
                        entityType: ACTION_ITEM_ENTITY_TYPE,
                        id: inboxCardId({
                          sourceId: asked.trackSource,
                          entityType: asked.trackType,
                          entityId: asked.trackId,
                        }),
                        visibilityScope,
                      })) !== null,
                  }
                : undefined;
            const opened = selected
              ? await context.entityService.getEntity(
                  {
                    entityType: ACTION_ITEM_ENTITY_TYPE,
                    id: selected,
                    visibilityScope,
                  },
                  actionItemSchema,
                )
              : null;
            return {
              members: everyone,
              mine,
              cardVisibility: deps.visibility,
              ...(you ? { you } : {}),
              cards: shown
                .flatMap((cards) => cards.slice(0, COLUMN_LIMIT))
                .map((entity) => toCard(entity, at)),
              ...(opened ? { open: toOpenCard(opened) } : {}),
              ...(track ? { track } : {}),
              ...(grouping
                ? {
                    projects: {
                      options,
                      ...(project
                        ? {
                            selected: {
                              name: project,
                              counts: COLUMNS.map((column, index) => ({
                                status: column.status,
                                label: column.label,
                                count: shown[index]?.length ?? 0,
                              })),
                              blocked: blocked.map((entity) => ({
                                id: entity.id,
                                title: actionItemTitle(entity),
                              })),
                            },
                          }
                        : {}),
                    },
                  }
                : {}),
            };
          },
          actions: [
            ...STEP_ACTIONS.map((action) =>
              action.bind(bindingContext, ({ caller, input }) =>
                handlers.step(caller, action.name, input),
              ),
            ),
            dropAction.bind(bindingContext, ({ caller, input }) =>
              handlers.step(caller, dropAction.name, input),
            ),
            trackAction.bind(bindingContext, ({ caller, input }) =>
              handlers.track(caller, input),
            ),
            createAction.bind(bindingContext, ({ caller, input }) =>
              handlers.create(caller, input),
            ),
            noteAction.bind(bindingContext, ({ caller, input }) =>
              handlers.note(caller, input),
            ),
          ],
        }),
    }),
  );
}
export const BOARD_WORKSPACE_ID = "action-board:board";

/** The Board link a "Track as action item" follow-up opens, prefilled from the Inbox item. */
export function trackHref(
  boardUrl: string,
  sourceId: string,
  item: {
    title: string;
    summary?: string | undefined;
    entityRef?: { entityType: string; entityId: string } | undefined;
  },
): string | undefined {
  if (!item.entityRef) return undefined;
  const query = new URLSearchParams({
    trackSource: sourceId,
    trackType: item.entityRef.entityType,
    trackId: item.entityRef.entityId,
    trackTitle: item.title.slice(0, 160),
    trackSummary: (item.summary ?? "").slice(0, 500),
  });
  return `${boardUrl}?${query.toString()}`;
}

/** The entity a card came from, for its open view's links. */
function cardSource(entity: ActionItemEntity): Pick<OpenCard, "source"> {
  const link = actionItemSource(entity).link;
  return link
    ? {
        source: {
          label: link.label,
          entityType: link.entityType,
          id: link.entityId,
        },
      }
    : {};
}
