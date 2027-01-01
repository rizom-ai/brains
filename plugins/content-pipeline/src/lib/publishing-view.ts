import { entityTypeLabel } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import {
  defineEntityCatalog,
  defineStudioWorkspace,
  workspaceActionOf,
  type ActionDefinition,
  type OperatorViewBlock,
  type StudioWorkspaceDefinition,
  type WorkspaceActionDefinition,
} from "@brains/sdk/services";
import {
  publicationPipelineSnapshotSchema,
  type PublicationPipelineSnapshot,
} from "../pipeline-snapshot";
import {
  PUBLICATION_LIFECYCLE,
  publishingPublish,
  publishingQueue,
  publishingRemove,
  publishingReorder,
  publishingRetry,
  publishingSchedule,
  publishingSendAgain,
  publishingUnschedule,
} from "./publishing-actions";

/** A Studio action, as the action definition it presents. */
type WorkspaceActionOf<T> =
  T extends ActionDefinition<infer TName, infer TInput, infer TOutput>
    ? WorkspaceActionDefinition<TName, TInput, TOutput>
    : never;

export const queueAction: WorkspaceActionOf<typeof publishingQueue> =
  workspaceActionOf(publishingQueue, {
    label: "Add to queue",
  });
export const removeAction: WorkspaceActionOf<typeof publishingRemove> =
  workspaceActionOf(publishingRemove, {
    label: "Remove from queue",
  });
export const retryAction: WorkspaceActionOf<typeof publishingRetry> =
  workspaceActionOf(publishingRetry, {
    label: "Retry publication",
  });
export const reorderAction: WorkspaceActionOf<typeof publishingReorder> =
  workspaceActionOf(publishingReorder, {
    label: "Reorder",
  });
export const scheduleAction: WorkspaceActionOf<typeof publishingSchedule> =
  workspaceActionOf(publishingSchedule, {
    label: "Schedule",
  });
export const unscheduleAction: WorkspaceActionOf<typeof publishingUnschedule> =
  workspaceActionOf(publishingUnschedule, {
    label: "Publish in turn",
  });
export const publishAction: WorkspaceActionOf<typeof publishingPublish> =
  workspaceActionOf(publishingPublish, {
    label: "Publish now",
  });
export const sendAgainAction: WorkspaceActionOf<typeof publishingSendAgain> =
  workspaceActionOf(publishingSendAgain, {
    label: "Send again…",
  });

const publishableEntities = defineEntityCatalog({
  id: "publishable-entities",
  label: "Publishable entities",
});

interface PublishingTargetLink {
  readonly catalog: typeof publishableEntities;
  readonly entityType: string;
  readonly id: string;
}

export function destinationLabel(destination: string): string {
  return destination === "internal" ? "This Brain" : destination;
}

export function emptyQueue(data: PublicationPipelineSnapshot): boolean {
  return [
    data.drafts,
    data.queue,
    data.generating,
    data.published,
    data.failures,
    data.unconfirmed,
  ].every((items) => items.length === 0);
}

function targetLink(
  entityType: string,
  entityId: string,
): PublishingTargetLink {
  return { catalog: publishableEntities, entityType, id: entityId };
}

type QueueQuerySchema = z.ZodObject<{
  view: z.ZodCatch<z.ZodOptional<z.ZodEnum<{ calendar: "calendar" }>>>;
}>;

/** How the queue is shown: the board, unless the calendar is asked for. */
export const queueQuerySchema: QueueQuerySchema = z.object({
  view: z.enum(["calendar"]).optional().catch(undefined),
});

type QueuePageSchema = z.ZodObject<
  typeof publicationPipelineSnapshotSchema.shape &
    QueueQuerySchema["shape"] & {
      draftType: z.ZodOptional<z.ZodString>;
    }
>;

const queuePageSchema: QueuePageSchema =
  publicationPipelineSnapshotSchema.extend({
    ...queueQuerySchema.shape,
    draftType: z.string().optional(),
  });

export const publishingWorkspace: StudioWorkspaceDefinition<
  "publishing",
  typeof queuePageSchema,
  readonly [
    typeof queueAction,
    typeof removeAction,
    typeof retryAction,
    typeof reorderAction,
    typeof publishAction,
    typeof scheduleAction,
    typeof unscheduleAction,
    typeof sendAgainAction,
  ],
  typeof queueQuerySchema
> = defineStudioWorkspace({
  id: "publishing",
  label: "Queue",
  keywords: ["Publishing", "Scheduled", "Drafts"],
  description: "What waits to go out, and what went out.",
  priority: 40,
  permission: "trusted",
  section: "publish",
  entityCatalog: publishableEntities,
  lifecycle: PUBLICATION_LIFECYCLE,
  // The agent reads and works Publishing through content-pipeline_list and _act.
  agent: false,
  query: queueQuerySchema,
  data: queuePageSchema,
  actions: [
    queueAction,
    removeAction,
    retryAction,
    reorderAction,
    publishAction,
    scheduleAction,
    unscheduleAction,
    sendAgainAction,
  ],
  view: ({ data }) => {
    const typeLabel = (entityType: string): string =>
      data.typeLabels[entityType] ?? entityTypeLabel(entityType);
    type PublishingAction =
      | typeof queueAction
      | typeof scheduleAction
      | typeof unscheduleAction
      | typeof removeAction
      | typeof retryAction
      | typeof reorderAction
      | typeof publishAction
      | typeof sendAgainAction;
    type PublishingBlock = OperatorViewBlock<PublishingAction>;
    const target = (item: {
      entityType: string;
      entityId: string;
    }): { entityType: string; entityId: string } => ({
      entityType: item.entityType,
      entityId: item.entityId,
    });
    // Picking a time: a moment in the browser's own time, sent as an instant.
    const scheduleItem = (
      item: { entityType: string; entityId: string },
      label: string,
    ): {
      action: typeof scheduleAction;
      label: string;
      input: { entityType: string; entityId: string };
      form: {
        submitLabel: string;
        fields: { at: { label: string; control: "datetime"; hint: string } };
      };
    } => ({
      action: scheduleAction,
      label,
      input: target(item),
      form: {
        submitLabel: "Schedule",
        fields: {
          at: {
            label: "Publish at (local time)",
            control: "datetime",
            hint: "Choose a time to schedule. The next queue run could be immediate.",
          },
        },
      },
    });
    const inTurn = data.queue.filter((item) => !item.scheduledFor);
    const scheduled = data.queue
      .filter((item) => item.scheduledFor)
      .sort((a, b) =>
        (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? ""),
      );
    const failed: Extract<
      PublishingBlock,
      { type: "matrix" }
    >["cells"][number] = {
      id: "failed",
      label: "Failed",
      tone: data.failures.length > 0 ? "error" : undefined,
      empty: "Nothing failed.",
      items: data.failures.map((failure) => ({
        id: `failure-${failure.entityType}-${failure.entityId}`,
        title: failure.title,
        description: failure.blocked ?? failure.error,
        metadata: [
          typeLabel(failure.entityType),
          `Retries: ${failure.retryCount}`,
        ],
        tone: "error",
        link: targetLink(failure.entityType, failure.entityId),
        actions: failure.blocked
          ? []
          : [
              {
                action: retryAction,
                input: target(failure),
                dropTarget: "queued",
              },
            ],
      })),
    };
    const unconfirmed: Extract<
      PublishingBlock,
      { type: "matrix" }
    >["cells"][number] = {
      id: "unconfirmed",
      label: "May have gone out",
      tone: "warn",
      empty: "Nothing is in doubt.",
      items: data.unconfirmed.map((item) => ({
        id: `unconfirmed-${item.entityType}-${item.entityId}`,
        title: item.title,
        description: item.blocked ?? item.reason,
        metadata: [
          typeLabel(item.entityType),
          destinationLabel(item.destination),
        ],
        tone: "warn",
        link: targetLink(item.entityType, item.entityId),
        // The shell holds the button to the entry's own status. Where that
        // says something else, the agent still sends it again.
        actions:
          item.blocked || !item.marked
            ? []
            : [{ action: sendAgainAction, input: target(item) }],
      })),
    };
    // The matrix stacks on phones. Keep unresolved deliveries above history,
    // but don't put an empty column ahead of drafts.
    const needsRetry = data.failures.length > 0;
    // One board from draft to out the door: a card moves on by its button,
    // or by dragging it to the column its move leads to.
    const board: PublishingBlock = {
      type: "matrix",
      id: "publishing-board",
      columns: 4,
      cells: [
        ...(data.unconfirmed.length > 0 ? [unconfirmed] : []),
        ...(needsRetry ? [failed] : []),
        {
          id: "drafts",
          label: "Drafts",
          empty: "No drafts.",
          items: data.drafts.map((draft) => {
            const reason = [
              draft.blocked,
              draft.missing.length
                ? `Needs ${joinedWords(draft.missing)}`
                : undefined,
            ]
              .filter(Boolean)
              .join(" ");
            return {
              id: `draft-${draft.entityType}-${draft.entityId}`,
              title: draft.title,
              ...(reason
                ? { description: reason }
                : { actionsLabel: "Schedule or queue" }),
              metadata: [
                typeLabel(draft.entityType),
                destinationLabel(draft.destination),
              ],
              link: targetLink(draft.entityType, draft.entityId),
              actions: reason
                ? []
                : [
                    scheduleItem(draft, "Schedule…"),
                    {
                      action: queueAction,
                      label: "Queue for next run",
                      input: target(draft),
                      dropTarget: "queued",
                    },
                  ],
            };
          }),
        },
        {
          id: "queued",
          label: "Queued",
          empty: "Nothing is queued.",
          items: inTurn.map((item) => {
            const destination = inTurn.filter(
              (candidate) => candidate.entityType === item.entityType,
            );
            const position = destination.indexOf(item) + 1;
            return {
              id: `queue-${item.entityType}-${item.position}`,
              title: item.title,
              metadata: [
                typeLabel(item.entityType),
                destinationLabel(item.destination),
                `Position ${position}`,
              ],
              link: targetLink(item.entityType, item.entityId),
              ...(item.blocked && { description: item.blocked }),
              actionsLabel: "Queue options",
              actions: [
                {
                  action: reorderAction,
                  label: "Move up",
                  input: {
                    ...target(item),
                    position: Math.max(1, position - 1),
                  },
                  disabled: position <= 1,
                },
                {
                  action: reorderAction,
                  label: "Move down",
                  input: { ...target(item), position: position + 1 },
                  disabled: position >= destination.length,
                },
                ...(!item.blocked ? [scheduleItem(item, "Schedule…")] : []),
                {
                  action: removeAction,
                  label: "Back to drafts",
                  input: target(item),
                  dropTarget: "drafts",
                },
              ],
            };
          }),
        },
        {
          id: "scheduled",
          label: "Scheduled",
          empty: "Nothing is scheduled.",
          items: scheduled.map((item) => ({
            id: `scheduled-${item.entityType}-${item.entityId}`,
            title: item.title,
            // The instant last, so the reader sees it in their own time.
            metadata: [
              typeLabel(item.entityType),
              destinationLabel(item.destination),
              item.scheduledFor ?? "",
            ],
            link: targetLink(item.entityType, item.entityId),
            ...(item.blocked && { description: item.blocked }),
            actionsLabel: "Schedule options",
            actions: [
              ...(item.blocked
                ? []
                : [
                    scheduleItem(item, "Change time"),
                    {
                      action: unscheduleAction,
                      label: "Queue for next run",
                      input: target(item),
                    },
                  ]),
              {
                action: removeAction,
                label: "Back to drafts",
                input: target(item),
              },
            ],
          })),
        },
        {
          id: "published",
          label: "Published",
          empty: "Nothing published yet.",
          items: data.published.map((entry) => ({
            id: `published-${entry.entityType}-${entry.entityId}`,
            title: entry.title,
            metadata: [
              typeLabel(entry.entityType),
              destinationLabel(entry.destination),
              ...(entry.publishedAt ? [shortDate(entry.publishedAt)] : []),
            ],
            link: targetLink(entry.entityType, entry.entityId),
          })),
        },
        ...(needsRetry ? [] : [failed]),
      ],
    };
    const preparing: PublishingBlock[] =
      data.generating.length > 0
        ? [
            {
              type: "card",
              id: "publishing-preparing",
              presentation: "disclosure",
              label:
                data.generating.length === 1
                  ? "One entry is being prepared"
                  : `${data.generating.length} entries are being prepared`,
              blocks: [
                {
                  type: "list",
                  id: "generating",
                  empty: "Nothing is being prepared.",
                  items: data.generating.map((job, index) => {
                    const [entityType, ...entityId] = job.target.split("/");
                    return {
                      id: `generating-${index + 1}`,
                      title: job.label,
                      metadata: [job.target, job.status],
                      ...(entityType && entityId.length > 0
                        ? { link: targetLink(entityType, entityId.join("/")) }
                        : {}),
                    };
                  }),
                },
              ],
            },
          ]
        : [];
    const { draftType } = data;
    if (!data.view && emptyQueue(data)) {
      return {
        title: "Queue",
        blocks: [
          {
            type: "notice",
            id: "publishing-empty",
            title: "Nothing is in flight",
            text: draftType
              ? "Save a draft to see it here. You can then schedule it or add it to the next publishing run."
              : "Drafts appear here when an author saves them. Open the board to see the publishing stages.",
          },
          ...(draftType
            ? [
                {
                  type: "links" as const,
                  id: "publishing-start",
                  items: [
                    {
                      label: "Start a draft",
                      target: {
                        launch: {
                          target: "create-entry" as const,
                          entityType: draftType,
                        },
                      },
                    },
                  ],
                },
              ]
            : []),
          {
            type: "card",
            id: "publishing-stages",
            presentation: "disclosure",
            label: "View board",
            blocks: [
              board,
              {
                type: "links",
                id: "publishing-calendar-link",
                items: [
                  {
                    label: "View calendar",
                    target: { query: { view: "calendar" } },
                  },
                ],
              },
            ],
          },
        ],
      };
    }
    return {
      kicker: "Publication operations",
      title: "Queue",
      viewQuery: {
        key: "view",
        label: "View",
        allLabel: "Board",
        allFirst: true,
        ...(data.view && { value: data.view }),
        options: [{ value: "calendar", label: "Calendar" }],
      },
      status: {
        label: [
          ...(data.summary.unconfirmed > 0
            ? [`${data.summary.unconfirmed} may have gone out`]
            : []),
          ...(needsRetry ? [`${data.summary.failed} failed`] : []),
          `${data.summary.published} published`,
        ].join(" · "),
        tone: needsRetry
          ? "error"
          : data.summary.unconfirmed > 0
            ? "warn"
            : "neutral",
      },
      blocks: [
        ...preparing,
        data.view === "calendar" ? calendarList(data, typeLabel) : board,
      ],
    };
  },
});

/** "excerpt and author" */
function joinedWords(words: readonly string[]): string {
  return words.length <= 1
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

/** "10 Jul": when it went out, read the same everywhere. */
function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      });
}

interface CalendarList {
  type: "list";
  id: string;
  presentation: "activity";
  empty: string;
  items: {
    id: string;
    title: string;
    metadata: string[];
    badges: { label: string; tone: "neutral" | "good" }[];
    link: PublishingTargetLink;
  }[];
}

/**
 * What went out and what is set to go, in time order: the scheduled ahead,
 * the published behind, each with its moment in the reader's own time.
 */
function calendarList(
  data: Pick<PublicationPipelineSnapshot, "queue" | "published">,
  typeLabel: (entityType: string) => string,
): CalendarList {
  const entries = [
    ...data.queue.flatMap((item) =>
      item.scheduledFor
        ? [
            {
              at: item.scheduledFor,
              item,
              state: "Scheduled" as const,
            },
          ]
        : [],
    ),
    ...data.published.flatMap((item) =>
      item.publishedAt
        ? [{ at: item.publishedAt, item, state: "Published" as const }]
        : [],
    ),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return {
    type: "list",
    id: "publishing-calendar",
    presentation: "activity",
    empty: "Nothing is scheduled, and nothing has gone out yet.",
    items: entries.map(({ at, item, state }) => ({
      id: `calendar-${item.entityType}-${item.entityId}`,
      title: item.title,
      // The instant last, so the reader sees it in their own time.
      metadata: [
        typeLabel(item.entityType),
        destinationLabel(item.destination),
        at,
      ],
      badges: [
        { label: state, tone: state === "Published" ? "good" : "neutral" },
      ],
      link: targetLink(item.entityType, item.entityId),
    })),
  };
}
