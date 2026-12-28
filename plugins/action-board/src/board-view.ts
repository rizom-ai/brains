import {
  defineEntityCatalog,
  defineStudioWorkspace,
  lifecycleStepsFrom,
  workspaceAskOf,
  type OperatorRegionBlock,
  type StudioWorkspaceDefinition,
} from "@brains/sdk/services";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import { z } from "@brains/utils/zod";
import { queryOffsetSchema } from "@brains/utils/query";
import { definedFields } from "@brains/utils/strip-undefined";
import { truncateText } from "@brains/utils/string-utils";
import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemCapturedAt,
  actionItemParts,
  actionItemSource,
  actionItemStatusSchema,
  actionItemTitle,
  actionItemRevision,
  actionItemWordsHash,
  actionItemNotesHash,
  formatAge,
  formatShortDate,
  type ActionItemEntity,
  type ActionItemStatus,
} from "@brains/action-items";
import {
  ACTION_ITEM_LIFECYCLE,
  ACTION_ITEM_LIFECYCLE_INPUT,
  LINKABLE_ID_LENGTH,
  STEP_ACTIONS,
  blockAction,
  boardRead,
  cardSchema,
  createAction,
  dropAction,
  finishAction,
  memberSchema,
  noteAction,
  rewordAction,
  rewordInput,
  projectAction,
  planAction,
  takeAction,
  openCardSchema,
  readInput,
  reopenAction,
  startAction,
  statusLabel,
  trackAction,
  type BoardAction,
  type BoardCard,
  type BoardMember,
  type OpenCard,
} from "./board-actions";

import { nextStepSchema, type NextStep } from "./next-steps";
import { cardProjects } from "./projects";

/** The board's actions, in the order the workspace declares them. */
type BoardActions = readonly [
  ...typeof STEP_ACTIONS,
  typeof dropAction,
  typeof noteAction,
  typeof rewordAction,
  typeof trackAction,
  typeof createAction,
  typeof projectAction,
  typeof takeAction,
  typeof planAction,
];

export const COLUMNS: readonly {
  status: ActionItemStatus;
  label: string;
  empty: string;
}[] = [
  { status: "open", label: "To do", empty: "Nothing waiting to start." },
  { status: "doing", label: "Doing", empty: "Nobody is on anything yet." },
  { status: "blocked", label: "Blocked", empty: "Nothing is blocked." },
  { status: "done", label: "Done", empty: "Nothing finished yet." },
];

/** The Board reads the current item; only its identifiers travel in the URL. */
const trackSchema: z.ZodObject<{
  sourceId: z.ZodString;
  entityType: z.ZodString;
  entityId: z.ZodString;
  title: z.ZodString;
  summary: z.ZodString;
  tracked: z.ZodBoolean;
}> = z.object({
  sourceId: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  title: z.string(),
  summary: z.string(),
  /** The item already has its card. */
  tracked: z.boolean(),
});

/** The project the board is filtered to. */
const selectedProjectSchema: z.ZodObject<{
  hasBrief: z.ZodBoolean;
  inside: z.ZodBoolean;
  name: z.ZodString;
}> = z.object({
  name: z.string(),
  hasBrief: z.boolean(),
  /** The Board is this project's own tab, which names it already. */
  inside: z.boolean(),
});

const projectsSchema: z.ZodObject<{
  multiple: z.ZodOptional<z.ZodBoolean>;
  values: z.ZodOptional<z.ZodArray<z.ZodString>>;
  options: z.ZodArray<
    z.ZodObject<{ value: z.ZodString; label: z.ZodString; count: z.ZodNumber }>
  >;
  selected: z.ZodOptional<typeof selectedProjectSchema>;
}> = z.object({
  options: z.array(
    z.object({ value: z.string(), label: z.string(), count: z.number() }),
  ),
  selected: selectedProjectSchema.optional(),
  multiple: z.boolean().optional(),
  values: z.array(z.string()).optional(),
});

/** A card on the page, which may be a group's that the reader cannot change. */
const pageCardSchema: z.ZodObject<
  (typeof cardSchema)["shape"] & { readOnly: z.ZodBoolean }
> = z.object({ ...cardSchema.shape, readOnly: z.boolean() });
const pageOpenCardSchema: z.ZodObject<
  (typeof openCardSchema)["shape"] & { readOnly: z.ZodBoolean }
> = z.object({ ...openCardSchema.shape, readOnly: z.boolean() });

/** What stands in a column or the list: a card, or another entry's next step. */
const rowSchema: z.ZodUnion<[typeof pageCardSchema, typeof nextStepSchema]> =
  z.union([pageCardSchema, nextStepSchema]);

/** What the list is narrowed to and which of its pages shows. */
const listSchema: z.ZodObject<{
  q: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<typeof actionItemStatusSchema>;
  sort: z.ZodOptional<z.ZodLiteral<"due">>;
  offset: z.ZodNumber;
  limit: z.ZodNumber;
  total: z.ZodNumber;
}> = z.object({
  q: z.string().optional(),
  status: actionItemStatusSchema.optional(),
  sort: z.literal("due").optional(),
  offset: z.number(),
  limit: z.number(),
  total: z.number(),
});

const dataSchema: z.ZodObject<{
  rows: z.ZodArray<typeof rowSchema>;
  counts: z.ZodArray<z.ZodNumber>;
  list: z.ZodOptional<typeof listSchema>;
  canTake: z.ZodBoolean;
  members: z.ZodArray<typeof memberSchema>;
  you: z.ZodOptional<z.ZodString>;
  mine: z.ZodBoolean;
  cardVisibility: typeof contentVisibilitySchema;
  open: z.ZodOptional<typeof pageOpenCardSchema>;
  gone: z.ZodOptional<z.ZodString>;
  track: z.ZodOptional<typeof trackSchema>;
  projects: z.ZodOptional<typeof projectsSchema>;
}> = z.object({
  rows: z.array(rowSchema),
  /** How many each column holds, which may be more than it shows. */
  counts: z.array(z.number()),
  /** Present when the page shows its cards as a list. */
  list: listSchema.optional(),
  /** Whether the reader may take a card, as the action decides it. */
  canTake: z.boolean(),
  /** Who a card can be assigned to: the brain's members. */
  members: z.array(memberSchema),
  /** The caller's own member id, when they are a member, for a card that is theirs. */
  you: z.string().optional(),
  mine: z.boolean(),
  cardVisibility: contentVisibilitySchema,
  open: pageOpenCardSchema.optional(),
  /** The id of a card asked for that is not here, or not for this reader. */
  gone: z.string().optional(),
  track: trackSchema.optional(),
  /** Present when the brain defines a project grouping over action items. */
  projects: projectsSchema.optional(),
});

/**
 * The open card, the view and its filters live in the URL, so a reload shows
 * the same. `listAsked` reads those of the list.
 */
export const boardQuerySchema: z.ZodObject<{
  view: z.ZodOptional<z.ZodString>;
  q: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<z.ZodString>;
  sort: z.ZodOptional<z.ZodString>;
  offset: typeof queryOffsetSchema;
  assigned: z.ZodOptional<z.ZodString>;
  card: z.ZodOptional<z.ZodString>;
  projectKey: z.ZodOptional<z.ZodString>;
  project: z.ZodOptional<z.ZodString>;
  trackSource: z.ZodOptional<z.ZodString>;
  trackType: z.ZodOptional<z.ZodString>;
  trackId: z.ZodOptional<z.ZodString>;
}> = z.object({
  view: z.string().optional(),
  q: z.string().optional(),
  status: z.string().optional(),
  sort: z.string().optional(),
  offset: queryOffsetSchema,
  assigned: z.string().optional(),
  card: z.string().optional(),
  projectKey: z.string().optional(),
  project: z.string().optional(),
  trackSource: z.string().optional(),
  trackType: z.string().optional(),
  trackId: z.string().optional(),
});

/**
 * What the list is asked to show; nothing where the page is the Board. A
 * filter it does not know is none.
 */
export function listAsked({
  view,
  q,
  status,
  sort,
}: z.output<typeof boardQuerySchema>):
  { q?: string; status?: ActionItemStatus; sort?: "due" } | undefined {
  if (view !== "list") return undefined;
  const words = readInput.shape.q.catch(undefined).parse(q);
  const stands = actionItemStatusSchema.safeParse(status).data;
  return {
    ...(words ? { q: words } : {}),
    ...(stands ? { status: stands } : {}),
    ...(sort === "due" ? { sort } : {}),
  };
}

const boardSources = defineEntityCatalog({
  id: "board-sources",
  label: "Tasks and their sources",
});

const moveResult = {
  title: "Move",
  fields: { status: { label: "Outcome" } },
} as const;

const noteResult = {
  title: "Note",
  fields: { status: { label: "Outcome" } },
} as const;

const createResult = {
  title: "New task",
  fields: { status: { label: "Outcome" } },
} as const;

const trackResult = {
  title: "Track",
  fields: { status: { label: "Outcome" } },
} as const;

/** What the page can be narrowed to, and the way to a chosen project's page. */
function filterBlocks({
  list,
  projects,
}: Pick<
  z.output<typeof dataSchema>,
  "list" | "projects"
>): OperatorRegionBlock<BoardAction>[] {
  const selected = projects?.selected;
  const controls = [
    ...(list
      ? [
          {
            key: "status",
            label: "Status",
            allLabel: "Any status",
            ...(list.status ? { value: list.status } : {}),
            options: ACTION_ITEM_LIFECYCLE.states.map(({ id, label }) => ({
              value: id,
              label,
            })),
          },
        ]
      : []),
    // A project's own tab is that project's: there is nothing to choose.
    ...(projects && !selected?.inside
      ? [
          {
            key: "project",
            label: "Project",
            allLabel: "All projects",
            ...(selected ? { value: selected.name } : {}),
            options: projects.options,
          },
        ]
      : []),
    ...(list
      ? [
          {
            key: "sort",
            label: "Order",
            allLabel: "Last changed",
            allFirst: true,
            ...(list.sort ? { value: list.sort } : {}),
            options: [{ value: "due", label: "Due first" }],
          },
        ]
      : []),
  ];
  return [
    ...(controls.length > 0
      ? [
          {
            type: "query" as const,
            id: "board-filters",
            ...(list
              ? {
                  search: {
                    key: "q",
                    label: "Find a task",
                    ...(list.q ? { value: list.q } : {}),
                  },
                }
              : {}),
            controls,
          },
        ]
      : []),
    ...(selected?.hasBrief && !selected.inside
      ? [
          {
            type: "links" as const,
            id: "project-page",
            items: [
              {
                label: "Open the project",
                target: {
                  launch: {
                    target: "project" as const,
                    value: selected.name,
                  },
                },
              },
            ],
          },
        ]
      : []),
  ];
}

function projectField(values?: string[]):
  | { label: string; control: "text" }
  | {
      label: string;
      control: "select";
      options: { label: string; value: string }[];
    } {
  // Above the form option bound use exact entry, still checked at write time.
  return values &&
    values.length <= 100 &&
    values.every((value) => value.length <= 160 && value.trim() === value)
    ? {
        label: "Project",
        control: "select" as const,
        options: values.map((value) => ({ value, label: value })),
      }
    : { label: "Project", control: "text" as const };
}

/** The card's own text: edited where it stands, by whoever may change it. */
function cardWords(
  card: z.output<typeof pageOpenCardSchema>,
): OperatorRegionBlock<BoardAction>[] {
  const words = { title: card.title, text: card.text ?? "" };
  const input = { id: card.id, wordsRevision: card.wordsRevision, ...words };
  if (!card.readOnly && rewordInput.safeParse(input).success) {
    return [
      {
        type: "action",
        id: "card-words",
        action: rewordAction,
        label: card.text ? "Edit text" : "Add text",
        input,
        form: {
          presentation: "in-place",
          submitLabel: "Save",
          fields: {
            title: { label: "Title", control: "text" },
            text: { label: "Text", control: "textarea" },
          },
        },
      },
    ];
  }
  return card.text ? [{ type: "text", id: "card-text", text: card.text }] : [];
}

function openCardBlocks(
  card: z.output<typeof pageOpenCardSchema>,
  canTake: boolean,
  projects?: z.output<typeof projectsSchema>,
): OperatorRegionBlock<BoardAction>[] {
  return [
    ...cardWords(card),
    ...(card.readOnly
      ? []
      : [
          {
            type: "actions" as const,
            id: "card-moves",
            // In the open card a move is a button; dropping belongs to the board.
            items: cardButtons(card),
          },
        ]),
    {
      type: "key-values",
      id: "card-facts",
      items: [
        { label: "Status", value: statusLabel(card.status) },
        ...(card.projects?.length
          ? [
              {
                label: "Projects",
                value: truncateText(card.projects.join(", "), 500),
              },
            ]
          : []),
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
            // Stored as a Markdown list; a text panel shows each note as a line.
            text: card.notes.replace(/^[-*]\s+/gm, ""),
          },
        ]
      : []),
    ...(canTake &&
    projects?.selected &&
    card.status === "open" &&
    !card.assignees.length &&
    card.projects?.includes(projects.selected.name)
      ? [
          {
            type: "action" as const,
            id: "take-card",
            action: takeAction,
            label: "Take",
            input: { id: card.id, project: projects.selected.name },
            result: { ...noteResult, title: "Take" },
          },
        ]
      : []),
    ...(cardLinks(card.id, card.source).length > 0
      ? [
          {
            type: "links" as const,
            id: "card-links",
            items: cardLinks(card.id, card.source),
          },
        ]
      : []),
    ...(projects && !card.readOnly
      ? [
          ...(card.projects ?? []).slice(0, 10),
          ...(projects.multiple === false && card.projects?.length ? [] : [""]),
        ].map((previousProject, index) => ({
          type: "action" as const,
          id: `card-project-${index}`,
          action: projectAction,
          label: previousProject
            ? truncateText(`Change ${previousProject}`, 160)
            : "Add project",
          input: { id: card.id, revision: card.revision, previousProject },
          form: {
            presentation: "disclosure" as const,
            submitLabel: "Save project",
            fields: {
              project: {
                ...projectField(projects.values),
                label: previousProject
                  ? "Replace with (leave blank to remove)"
                  : "Project",
              },
            },
          },
          result: { ...noteResult, title: "Project" },
        }))
      : []),
    ...(card.readOnly
      ? []
      : [
          {
            type: "action" as const,
            id: "card-note",
            action: noteAction,
            label: "Add a note",
            input: {
              id: card.id,
              notesRevision: actionItemNotesHash(card.notes),
            },
            form: {
              presentation: "inline" as const,
              submitLabel: "Add note",
              fields: { text: { label: "Note", control: "text" as const } },
            },
            result: noteResult,
          },
        ]),
  ];
}

export const boardWorkspace: StudioWorkspaceDefinition<
  "board",
  typeof dataSchema,
  BoardActions,
  typeof boardQuerySchema
> = defineStudioWorkspace({
  id: "board",
  label: "Tasks",
  // What the page was called, and what people call one like it.
  keywords: ["Board", "Kanban", "Cards", "Action items", "To do"],
  description: "What has to be done, and who does it.",
  priority: 15,
  permission: "trusted",
  section: "home",
  entityCatalog: boardSources,
  query: boardQuerySchema,
  data: dataSchema,
  actions: [
    ...STEP_ACTIONS,
    dropAction,
    noteAction,
    rewordAction,
    trackAction,
    createAction,
    projectAction,
    takeAction,
    planAction,
  ],
  lifecycle: ACTION_ITEM_LIFECYCLE_INPUT,
  opens: {
    entityType: ACTION_ITEM_ENTITY_TYPE,
    queryKey: "card",
    projectBoard: true,
    // Every task is in the page's own list, so the Library keeps none.
    list: { view: "list" },
  },
  ask: workspaceAskOf(
    boardRead,
    (query) => {
      const asked = query.get(boardQuerySchema);
      const { assigned, project } = asked;
      const narrowed = listAsked(asked);
      return {
        ...(narrowed && { view: "list" as const, ...narrowed }),
        ...(asked.projectKey && { projectKey: asked.projectKey }),
        assigned: assigned === "me" ? assigned : undefined,
        project: readInput.shape.project.catch(undefined).parse(project),
      };
    },
    { presents: true },
  ),
  // The agent reads and works the Board through action-board_list and _act.
  agent: false,
  view: ({ data }) => {
    const selected = data.projects?.selected?.name;
    return {
      title: "Tasks",
      description: "What has to be done, and who does it.",
      viewQuery: {
        key: "view",
        label: "View",
        allLabel: "Board",
        allFirst: true,
        ...(data.list ? { value: "list" } : {}),
        options: [{ value: "list", label: "List" }],
      },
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
        // Inside a project the page says already where the card goes.
        label:
          data.projects?.selected && !data.projects.selected.inside
            ? truncateText(`New task in ${data.projects.selected.name}`, 160)
            : "New task",
        input: {
          ...(!data.projects || data.projects.selected
            ? { project: data.projects?.selected?.name ?? "" }
            : {}),
          ...unassignable(data.members),
          expectedVisibility: data.cardVisibility,
          sourceNoteId: "",
          sourceNoteHash: "",
          sourceDecisionId: "",
          sourceDecisionHash: "",
        },
        form: {
          presentation: "disclosure" as const,
          submitLabel: "Add to To do",
          fields: {
            title: { label: "Title", control: "text" as const },
            text: { label: "Details", control: "textarea" as const },
            ...assigneeField(data.members),
            ...(data.projects && !data.projects.selected
              ? { project: projectField(data.projects.values) }
              : {}),
            dueDate: { label: "Due", control: "date" as const },
          },
        },
        result: createResult,
      },
      blocks: [
        ...filterBlocks(data),
        ...(data.track
          ? [
              {
                type: "card" as const,
                id: "track",
                label: "Track as a task",
                presentation: "feature" as const,
                blocks: data.track.tracked
                  ? [
                      {
                        type: "text" as const,
                        id: "track-done",
                        text: "This Inbox item is in Tasks.",
                      },
                    ]
                  : [
                      {
                        type: "text" as const,
                        id: "track-source",
                        text:
                          data.cardVisibility === "restricted"
                            ? "Only admins can read this task."
                            : data.cardVisibility === "shared"
                              ? "Trusted readers can see this task. Remove private details first."
                              : "Everyone can read this task. Remove private details first.",
                      },
                      {
                        type: "action" as const,
                        id: "track-form",
                        action: trackAction,
                        label: "Add to Tasks",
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
                          submitLabel:
                            data.cardVisibility === "restricted"
                              ? "Add to Tasks"
                              : data.cardVisibility === "shared"
                                ? "Create shared task"
                                : "Create public task",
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
          empty: "Select a task to read it.",
          master: data.list
            ? {
                type: "list",
                id: "board-list",
                empty:
                  (data.list.q ?? data.list.status)
                    ? "No task like that."
                    : "No tasks yet.",
                items: data.rows.map((row) => listItem(row, selected)),
              }
            : {
                type: "matrix",
                id: "board",
                columns: 4,
                cells: COLUMNS.map((column, index) => {
                  const items = data.rows.filter(
                    (row) => row.status === column.status,
                  );
                  const count = data.counts[index] ?? items.length;
                  return {
                    id: column.status,
                    label: column.label,
                    ...(column.status === "blocked"
                      ? { tone: "warn" as const }
                      : {}),
                    count,
                    empty: column.empty,
                    items: items.map((row) =>
                      "entry" in row
                        ? stepItem(row, selected)
                        : cardItem(row, selected),
                    ),
                    ...(count > items.length
                      ? {
                          more: {
                            label: `All ${count} tasks`,
                            target: {
                              query: { view: "list", status: column.status },
                            },
                          },
                        }
                      : {}),
                  };
                }),
              },
          ...(data.open
            ? {
                open: {
                  forId: data.open.id,
                  title: data.open.title,
                  // The card is a record of its own: Studio offers Share on it.
                  record: { entityType: "action-item", id: data.open.id },
                  blocks: openCardBlocks(
                    data.open,
                    data.canTake,
                    data.projects,
                  ),
                },
              }
            : data.gone
              ? {
                  open: {
                    forId: data.gone,
                    title: "Not here",
                    blocks: [
                      {
                        type: "text",
                        id: "card-gone",
                        text: "This task is not here, or it is not yours to read.",
                      },
                    ],
                  },
                }
              : {}),
        },
        ...(data.list && data.list.total > data.list.limit
          ? [
              {
                type: "query" as const,
                id: "board-pages",
                controls: [],
                pagination: {
                  offset: data.list.offset,
                  limit: data.list.limit,
                  total: data.list.total,
                },
              },
            ]
          : []),
      ],
    };
  },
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

/** Where an open card leads: its editor, and the entity it came from. */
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
type CardButton = ButtonOf<CardMove>;

/** The moves as buttons: dropping belongs to the Board's columns. */
function cardButtons(card: Pick<BoardCard, "id" | "status">): CardButton[] {
  return cardMoves(card.id, card.status).map((move) => {
    if (!("dropTarget" in move)) return move;
    const { dropTarget: _drop, ...button } = move;
    return button;
  });
}

/** Another entry's next step: read like a task, and opened where it is done. */
interface StepRow {
  id: string;
  title: string;
  metadata: string[];
  badges?: { label: string }[];
  link?: { catalog: typeof boardSources; entityType: string; id: string };
}

function stepItem(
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

interface CardRow<TMove> {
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
function listItem(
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
function cardItem(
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

/** Still to do or under way, and its due date has passed (UTC days). */
function isOverdue(entity: ActionItemEntity, now: Date): boolean {
  const due = entity.metadata.dueDate;
  const finished =
    entity.metadata.status === "done" || entity.metadata.status === "dropped";
  return !!due && !finished && due < now.toISOString().slice(0, 10);
}

export function toCard(
  entity: ActionItemEntity,
  now: Date,
  field?: string,
): BoardCard {
  const source = actionItemSource(entity);
  return {
    ...(field ? { projects: cardProjects(entity, field) } : {}),
    id: entity.id,
    title: actionItemTitle(entity),
    status: entity.metadata.status,
    assignees: (entity.metadata.assignedTo ?? []).map(
      (assignee) => assignee.name,
    ),
    ...(entity.metadata.dueDate ? { dueDate: entity.metadata.dueDate } : {}),
    overdue: isOverdue(entity, now),
    ...(actionItemParts(entity.content).notes ? { hasNotes: true } : {}),
    age: formatAge(actionItemCapturedAt(entity), now),
    ...(source.place ? { place: source.place } : {}),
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

export function toOpenCard(entity: ActionItemEntity, field?: string): OpenCard {
  const { text, notes } = actionItemParts(entity.content);
  return {
    ...(field ? { projects: cardProjects(entity, field) } : {}),
    id: entity.id,
    revision: actionItemRevision(entity),
    wordsRevision: actionItemWordsHash(entity),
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
    channel: actionItemSource(entity).place ?? "Added by hand",
    ...(notes ? { notes } : {}),
    // A move changes status, not the description. Keep the distinction
    // alongside the live read, never in the author's text or notes.
    ...definedFields({
      statusContext: STATUS_CONTEXT.get(entity.metadata.status),
    }),
    ...cardSource(entity),
  };
}

/** How far a card's own words still hold once it has moved on from them. */
const STATUS_CONTEXT: ReadonlyMap<ActionItemStatus, string> = new Map([
  [
    "doing",
    "Work on this card is under way, so whatever its text or notes say it waits for or lacks may already be settled. Don't report that as a blocker or recommend chasing it. The first move for this card is to ask how the work is going and whether those points are settled.",
  ],
  [
    "done",
    "The named task is complete. Waiting described in its text is historical: don't call it a risk, question it or recommend verifying it. That settles only the named task. Other requirements need separate evidence.",
  ],
]);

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
