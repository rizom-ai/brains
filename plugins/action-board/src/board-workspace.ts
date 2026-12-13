import {
  defineEntityCatalog,
  defineStudioWorkspace,
  defineWorkspaceAction,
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

const cardSchema = z.object({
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

const openCardSchema = z.object({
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
  open: openCardSchema.optional(),
  track: trackSchema.optional(),
  /** Present when the brain defines a project grouping over action items. */
  projects: projectsSchema.optional(),
});

/** The open card lives in the URL, so a reload reopens it. */
const boardQuerySchema = z.object({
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
const moveResultSchema = z.object({ status: z.string().optional() });

const moveResult = {
  title: "Move",
  fields: { status: { label: "Outcome" } },
} as const;

/**
 * A step on a card: the entry it moves and, from the board, the column the
 * card was seen in. Studio names only the entry.
 */
const stepInput = z.object({
  entityType: z.string(),
  entityId: z.string(),
  from: actionItemStatusSchema.optional(),
});

const startAction = defineWorkspaceAction({
  name: "start",
  label: "Start",
  input: stepInput,
  output: moveResultSchema,
});
const blockAction = defineWorkspaceAction({
  name: "block",
  label: "Block",
  input: stepInput,
  output: moveResultSchema,
});
const finishAction = defineWorkspaceAction({
  name: "finish",
  label: "Mark done",
  input: stepInput,
  output: moveResultSchema,
});
const reopenAction = defineWorkspaceAction({
  name: "reopen",
  label: "Reopen",
  input: stepInput,
  output: moveResultSchema,
});

const STEP_ACTIONS = [
  startAction,
  blockAction,
  finishAction,
  reopenAction,
] as const;
type StepAction = (typeof STEP_ACTIONS)[number];

const noteAction = defineWorkspaceAction({
  name: "note",
  label: "Add a note",
  input: z.object({
    id: z.string(),
    text: z.string().trim().min(1).max(2_000),
  }),
  output: moveResultSchema,
});

const noteResult = {
  title: "Note",
  fields: { status: { label: "Outcome" } },
} as const;

const trackAction = defineWorkspaceAction({
  name: "track",
  label: "Track as action item",
  input: z.object({
    sourceId: z.string().min(1),
    entityType: z.string().min(1),
    entityId: z.string().min(1),
    title: z.string().trim().min(1).max(500),
    text: z.string().max(4_000),
    /** The member who should do it. */
    assigneeId: z.string().max(200).optional(),
  }),
  output: moveResultSchema,
});

const createAction = defineWorkspaceAction({
  name: "create",
  label: "New card",
  input: z.object({
    title: z.string().trim().min(1).max(500),
    text: z.string().max(4_000).optional(),
    /** The member who should do it. */
    assigneeId: z.string().max(200).optional(),
    /** When it is due, as a calendar date (YYYY-MM-DD). */
    dueDate: z.iso.date().optional(),
  }),
  output: moveResultSchema,
});

const createResult = {
  title: "New card",
  fields: { status: { label: "Outcome" } },
} as const;

const trackResult = {
  title: "Track",
  fields: { status: { label: "Outcome" } },
} as const;

const dropAction = defineWorkspaceAction({
  name: "drop",
  destructive: true,
  label: "Drop",
  confirmation: {
    kind: "static",
    message:
      "Drop this action item? It leaves the board; the Library keeps it.",
  },
  input: stepInput,
  output: moveResultSchema,
});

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
  view: ({ data }) => ({
    title: "Board",
    description: "Action items from the team's conversations.",
    // The board's one primary action, in the head as every page has it.
    primaryAction: {
      action: createAction,
      label: "New card",
      input: unassignable(data.members),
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

/** Registers the Board workspace; a no-op where Studio does not run. */
export async function registerBoardWorkspace(
  context: BoardContext,
  deps: BoardWorkspaceDeps,
): Promise<string | undefined> {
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

  /** Takes a declared step; the shell has checked the card's state allows it. */
  const step = async (
    caller: OperatorCaller | null,
    actionName: string,
    input: { entityId: string; from?: ActionItemStatus | undefined },
  ): Promise<{ status?: string }> => {
    if (!caller) throw new Error("Moving a card requires a signed-in member");
    const to = actionItemStatusSchema.safeParse(
      ACTION_ITEM_LIFECYCLE.steps.find(
        (declared) => declared.action === actionName,
      )?.to,
    );
    if (!to.success) throw new Error(`The board has no step "${actionName}"`);
    // From Studio the card's column is whatever it is now.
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
  };

  const move = async (
    caller: OperatorCaller,
    request: { id: string; from: ActionItemStatus; to: ActionItemStatus },
  ): Promise<{ status?: string }> => {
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
            const columns =
              grouping && project
                ? byStatus(
                    await projectMembers(context, {
                      grouping,
                      value: project,
                      visibilityScope,
                    }),
                  )
                : await Promise.all(
                    COLUMNS.map(({ status }) =>
                      context.entityService.listEntities(
                        {
                          entityType: ACTION_ITEM_ENTITY_TYPE,
                          options: {
                            filter: { metadata: { status }, visibilityScope },
                            sortFields: [
                              { field: "updated", direction: "desc" },
                            ],
                            limit: COLUMN_LIMIT,
                          },
                        },
                        actionItemSchema,
                      ),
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
            const everyone = await members();
            return {
              members: everyone,
              ...(everyone.some((member) => member.id === caller.actor.id)
                ? { you: caller.actor.id }
                : {}),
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
            startAction.bind(bindingContext, ({ caller, input }) =>
              step(caller, startAction.name, input),
            ),
            blockAction.bind(bindingContext, ({ caller, input }) =>
              step(caller, blockAction.name, input),
            ),
            finishAction.bind(bindingContext, ({ caller, input }) =>
              step(caller, finishAction.name, input),
            ),
            reopenAction.bind(bindingContext, ({ caller, input }) =>
              step(caller, reopenAction.name, input),
            ),
            dropAction.bind(bindingContext, ({ caller, input }) =>
              step(caller, dropAction.name, input),
            ),
            trackAction.bind(bindingContext, async ({ caller, input }) => {
              if (!caller) {
                throw new Error("Tracking requires a signed-in member");
              }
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
                  actor: { kind: "user", userId: caller.actor.id },
                  actorName: caller.actor.displayName,
                },
              );
              return result.status === "tracked"
                ? {}
                : { status: "This Inbox item is already on the board." };
            }),
            createAction.bind(bindingContext, async ({ caller, input }) => {
              if (!caller) {
                throw new Error("Adding a card requires a signed-in member");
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
                  actor: { kind: "user", userId: caller.actor.id },
                  actorName: caller.actor.displayName,
                  // Asked for in a conversation, the card names it, as one
                  // the brain found there does.
                  origin: caller.conversation
                    ? { kind: "conversation", ...caller.conversation }
                    : { kind: "board" },
                },
              );
              return {};
            }),
            noteAction.bind(bindingContext, async ({ caller, input }) => {
              if (!caller)
                throw new Error("Adding a note requires a signed-in member");
              const result = await addActionItemNote(
                {
                  entityService: context.entityService,
                  visibilityScope: permissionToVisibilityScope(
                    caller.permission,
                  ),
                  now,
                },
                {
                  id: input.id,
                  text: input.text,
                  actorName: caller.actor.displayName,
                },
              );
              return result.status === "noted"
                ? {}
                : {
                    status:
                      result.status === "not-found"
                        ? "This card is no longer on the board."
                        : "This card changed while you wrote; add the note again.",
                  };
            }),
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
