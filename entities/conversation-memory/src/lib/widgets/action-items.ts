import {
  actionItemSchema,
  actionItemStatusSchema,
  type ActionItemStatus,
  ACTION_ITEM_ENTITY_TYPE,
  ACTION_ITEM_INBOX_SOURCE,
  formatAge,
  actionItemCapturedAt,
  actionItemSource,
} from "@brains/action-items";
import { defineDashboardWidget } from "@brains/sdk/services";
import type {
  ContentVisibility,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { MemoryEntityService } from "../memory-context";
import { z } from "@brains/utils/zod";
import { listBlockItems, listItemOf } from "./list-item";

const MAX_ITEMS = 6;
const WIDGET_ID = "action-items";

const actionItemsWidgetDataSchema: z.ZodObject<{
  items: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      name: z.ZodString;
      description: z.ZodOptional<z.ZodString>;
      meta: z.ZodArray<z.ZodString>;
      status: typeof actionItemStatusSchema;
    }>
  >;
  unfinishedCount: z.ZodNumber;
  blockedCount: z.ZodNumber;
}> = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().optional(),
      meta: z.array(z.string()),
      status: actionItemStatusSchema,
    }),
  ),
  /** Open, doing and blocked items, uncapped (the list is truncated for display). */
  unfinishedCount: z.number().int().nonnegative(),
  blockedCount: z.number().int().nonnegative(),
});

export type ActionItemsWidgetData = z.output<
  typeof actionItemsWidgetDataSchema
>;

const actionItemsWidget = defineDashboardWidget({
  id: WIDGET_ID,
  title: "Open tasks",
  group: "knowledge",
  placement: "secondary",
  priority: 25,
  // Action items are shared or restricted memory; members read them in Studio
  // Overview, where blocked items ask for attention.
  permission: "trusted",
  data: actionItemsWidgetDataSchema,
  digest: ({ data }) => ({
    items: [
      { label: "Open tasks", value: String(data.unfinishedCount) },
      {
        label: "Blocked",
        value: String(data.blockedCount),
        ...(data.blockedCount > 0 ? { tone: "warn" } : {}),
      },
    ],
    // Open work is the board's business; a blocker is what needs someone.
    attention: data.blockedCount,
    attentionInInbox: ACTION_ITEM_INBOX_SOURCE,
  }),
  view: ({ data }) => ({
    blocks: [
      {
        type: "list",
        id: "action-items",
        empty: "No tasks yet.",
        items: listBlockItems(data.items, (status) =>
          status === "blocked" ? "warn" : "neutral",
        ),
      },
      {
        type: "links",
        items: [
          { label: "Open Tasks", target: { launch: { target: "board" } } },
        ],
      },
    ],
  }),
});

const UNFINISHED: ReadonlySet<ActionItemStatus> = new Set([
  "blocked",
  "doing",
  "open",
]);

/** Blockers first: they are what the widget is for. */
function statusOrder(status: ActionItemStatus): number {
  switch (status) {
    case "blocked":
      return 0;
    case "doing":
      return 1;
    default:
      return 2;
  }
}

export async function buildActionItemsWidgetData(
  context: {
    readonly entityService: Pick<MemoryEntityService, "listEntities">;
  },
  visibilityScope: ContentVisibility,
  now: Date = new Date(),
): Promise<ActionItemsWidgetData> {
  const items = await context.entityService.listEntities(
    {
      entityType: ACTION_ITEM_ENTITY_TYPE,
      options: { filter: { visibilityScope } },
    },
    actionItemSchema,
  );

  const unfinished = items.filter((entity) =>
    UNFINISHED.has(entity.metadata.status),
  );
  const sorted = [...unfinished].sort((a, b) => {
    const statusDiff =
      statusOrder(a.metadata.status) - statusOrder(b.metadata.status);
    if (statusDiff !== 0) return statusDiff;
    return actionItemCapturedAt(b).localeCompare(actionItemCapturedAt(a));
  });

  return {
    items: sorted.slice(0, MAX_ITEMS).map((entity) => ({
      ...listItemOf(
        entity,
        [
          actionItemSource(entity).place,
          formatAge(actionItemCapturedAt(entity), now),
        ].filter((part) => part !== undefined),
      ),
      status: entity.metadata.status,
    })),
    unfinishedCount: unfinished.length,
    blockedCount: unfinished.filter(
      (entity) => entity.metadata.status === "blocked",
    ).length,
  };
}

export function registerActionItemsWidget(
  runtime: Pick<ServiceRuntime, "dashboardWidget">,
  context: {
    readonly entityService: Pick<MemoryEntityService, "listEntities">;
  },
): void {
  runtime.dashboardWidget({
    definition: actionItemsWidget,
    load: ({ visibilityScope, signal }) => {
      signal.throwIfAborted();
      return buildActionItemsWidgetData(context, visibilityScope);
    },
  });
}
