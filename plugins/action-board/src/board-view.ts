import {
  defineStudioWorkspace,
  workspaceAskOf,
  type OperatorRegionBlock,
  type StudioWorkspaceDefinition,
} from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import { truncateText } from "@brains/utils/string-utils";
import { ACTION_ITEM_ENTITY_TYPE } from "@brains/action-items";
import {
  ACTION_ITEM_LIFECYCLE,
  ACTION_ITEM_LIFECYCLE_INPUT,
  STEP_ACTIONS,
  boardRead,
  createAction,
  dropAction,
  noteAction,
  rewordAction,
  projectAction,
  planAction,
  takeAction,
  readInput,
  trackAction,
  type BoardAction,
} from "./board-actions";
import { COLUMNS, boardQuerySchema, dataSchema, listAsked } from "./board-data";
import { boardSources, cardItem, listItem, stepItem } from "./card-rows";
import { openCardBlocks } from "./open-card-view";
import { assigneeField, projectField, unassignable } from "./task-form-fields";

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
  attention: ({ data }) =>
    data.priorities?.length
      ? [
          {
            id: "assigned",
            title: "Your tasks need attention",
            detail: data.priorities.join(" · "),
            severity: "warn",
            action: {
              label: "See my tasks",
              query: { view: "list", assigned: "me", sort: "due" },
            },
          },
        ]
      : [],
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
