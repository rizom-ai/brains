import { defineEntity } from "@brains/sdk/entities";
import { truncateText } from "@brains/utils/string-utils";
import {
  SdkError,
  defineAction,
  defineStudioWorkspace,
  workspaceActionOf,
  z,
  type ActionDefinition,
  type OperatorCaller,
  type OperatorCapabilityDefinition,
  type OperatorQueryReader,
  type OperatorViewBlock,
  type StudioWorkspaceDefinition,
  type WorkspaceActionDefinition,
  type WorkspacePreparedConfirmation,
} from "@brains/sdk/services";
import type { InboxOperatorService } from "./operator-service";
import {
  inboxDetailOutcomeSchema,
  inboxRowId,
  inboxWorkspaceQuerySchema,
  inboxWorkspaceSnapshotSchema,
  splitInboxRowId,
  type InboxDetailOutcome,
  type InboxWorkspaceSnapshot,
} from "./schemas";

const inboxActionInputSchema: z.ZodObject<{
  sourceId: z.ZodString;
  itemId: z.ZodString;
  actionId: z.ZodString;
}> = z.object({
  sourceId: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe("The item's sourceId, as unified-inbox_list lists it."),
  itemId: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .describe("The item's itemId, as unified-inbox_list lists it."),
  actionId: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .describe("The id of one of the item's actions, as listed."),
});

const runInboxActionOutputSchema: z.ZodObject<{
  kind: z.ZodLiteral<"completed">;
}> = z.object({ kind: z.literal("completed") });

/**
 * Run one of an Inbox item's actions, offered by its own source: the agent's
 * `unified-inbox_act`, and each item's buttons in Studio.
 */
export const inboxItemAction: ActionDefinition<
  "run",
  typeof inboxActionInputSchema,
  typeof runInboxActionOutputSchema
> = defineAction({
  name: "run",
  description:
    "Run an Inbox item's listed action only when requested. For blocked cards, taking care of work is not permission to resume, finish or drop it. Ask what help is needed instead.",
  agentRequest: (items) => {
    const batch = z.array(inboxActionInputSchema).safeParse(items);
    if (!batch.success) return undefined; // The operation rejects invalid batches.
    const moves = new Set(
      batch.data
        .filter((item) => item.sourceId === "action-items")
        .map((item) => item.actionId),
    );
    const requested = ["resume", "done", "drop"].filter((move) =>
      moves.has(move),
    );
    if (!requested.length) return undefined;
    return `Does the person explicitly ask for all these Board status changes: ${requested.join(", ")}? Resume means moving work to Doing, not continuing a conversation. Accept clear equivalents in any language. A request to handle work or follow up, or news about a blocker, does not authorize changing a card's status.`;
  },
  permission: "admin",
  // Studio asks only where the source's action confirms; the agent asks
  // for every batch.
  confirmation: { kind: "prepared", conditional: true },
  input: inboxActionInputSchema,
  output: runInboxActionOutputSchema,
});

/** The same action, as the Inbox page offers it on each item. */
export const runInboxAction: WorkspaceActionDefinition<
  "run",
  typeof inboxActionInputSchema,
  typeof runInboxActionOutputSchema
> = workspaceActionOf(inboxItemAction, {
  label: "Act on an Inbox item",
  catalog: true,
});

/** How much source text the reading pane shows before saying it stopped. */
const DETAIL_TEXT_LIMIT = 4000;

const personEntity = defineEntity({
  type: "person",
  purpose: "A known person associated with operator work",
  metadata: z.object({}),
});

function normalizeFlatInboxQuery(input: unknown): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return input;
  }
  const base: Record<string, unknown> = {};
  const facets: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key.startsWith("facet.")) facets[key.slice("facet.".length)] = value;
    else base[key] = value;
  }
  return {
    ...base,
    ...(Object.keys(facets).length > 0 ? { facets } : {}),
  };
}

const declarativeInboxQuerySchema: z.ZodPreprocess<
  typeof inboxWorkspaceQuerySchema
> = z.preprocess(normalizeFlatInboxQuery, inboxWorkspaceQuerySchema);
const declarativeInboxDataSchema: z.ZodObject<{
  query: typeof inboxWorkspaceQuerySchema;
  snapshot: typeof inboxWorkspaceSnapshotSchema;
  detail: z.ZodOptional<typeof inboxDetailOutcomeSchema>;
}> = z.object({
  query: inboxWorkspaceQuerySchema,
  snapshot: inboxWorkspaceSnapshotSchema,
  detail: inboxDetailOutcomeSchema.optional(),
});

/**
 * The filter is where a source is chosen, so it carries what distinguishes one:
 * its open count, its urgent share, and whether it can be read at all. The
 * option list covers every registered source regardless of the active filter,
 * so an unreachable source stays visible even while filtered away from it.
 */
function sourceOptionLabel(
  source: InboxWorkspaceSnapshot["sources"][number],
): string {
  const name = source.source.displayName;
  if (!source.available) return `${name} · unavailable`;
  return source.high > 0 ? `${name} · ${source.high} high` : name;
}

type InboxEntry = InboxWorkspaceSnapshot["entries"][number];
type InboxViewBlock = OperatorViewBlock<typeof runInboxAction>;
type InboxLink = Extract<InboxViewBlock, { type: "links" }>["items"][number];
type InboxPanelBlock = NonNullable<
  Extract<InboxViewBlock, { type: "detail" }>["open"]
>["blocks"][number];
type InboxCardBlock = Extract<InboxPanelBlock, { type: "card" }>;

/** The verbs that clear an item, offered by its own source. */
function entryActions(entry: InboxEntry): {
  action: typeof runInboxAction;
  capability: OperatorCapabilityDefinition;
  input: InboxActionInput;
}[] {
  return entry.item.actions.map((action) => {
    const capability: OperatorCapabilityDefinition = {
      id: action.id,
      label: action.label,
      ...(action.confirm === true ? { confirmation: "prepared" } : {}),
    };
    return {
      action: runInboxAction,
      capability,
      input: {
        sourceId: entry.source.sourceId,
        itemId: entry.item.id,
        actionId: action.id,
      },
    };
  });
}

/** The follow-up an item declares to say where its entries are in Memory. */
const OPEN_IN_MEMORY = "open-in-memory";

/** Where an item can be taken next, once it has been read. */
function entryFollowUps(entry: InboxEntry): InboxLink[] {
  const entityRef = entry.item.entityRef;
  const links: InboxLink[] = [];
  if (entry.item.contact?.personId) {
    links.push({
      label: `Open contact ${entry.item.contact.label}`,
      target: { entity: personEntity, id: entry.item.contact.personId },
    });
  }
  for (const followUp of entry.followUps ?? []) {
    if (followUp.kind === "discuss-in-chat") {
      links.push({
        label: followUp.label,
        target: {
          launch: {
            target: "inbox-discuss-in-chat",
            sourceId: entry.source.sourceId,
            itemId: entry.item.id,
            label: entry.item.title,
          },
        },
      });
    } else if (followUp.kind === OPEN_IN_MEMORY && entry.memory) {
      links.push({
        label: followUp.label,
        target: { launch: { target: "memory", ...entry.memory } },
      });
    } else if (followUp.kind === "open-entity" && entityRef) {
      links.push({
        label: followUp.label,
        target: {
          launch: {
            target: "inbox-open-entity",
            entityType: entityRef.entityType,
            entityId: entityRef.entityId,
          },
        },
      });
    } else if (followUp.kind === "track-as-action-item" && entityRef) {
      links.push({
        label: followUp.label,
        target: {
          launch: {
            target: "inbox-track-action-item",
            sourceId: entry.source.sourceId,
            title: entry.item.title,
            ...(entry.item.summary ? { summary: entry.item.summary } : {}),
            entityType: entityRef.entityType,
            entityId: entityRef.entityId,
          },
        },
      });
    } else if (followUp.kind === "capture-as-note" && entityRef) {
      links.push({
        label: followUp.label,
        target: {
          launch: {
            target: "inbox-capture-note",
            title: entry.item.title,
            ...(entry.item.summary ? { summary: entry.item.summary } : {}),
            entityType: entityRef.entityType,
            entityId: entityRef.entityId,
          },
        },
      });
    }
  }
  return links;
}

function followUpsCard(items: InboxLink[]): InboxCardBlock {
  return {
    type: "card",
    id: "inbox-detail-follow-ups",
    label: "Follow up",
    blocks: [
      {
        type: "links",
        id: "inbox-follow-up-links",
        items,
      },
    ],
  };
}

function actionsCard(items: ReturnType<typeof entryActions>): InboxCardBlock {
  return {
    type: "card",
    id: "inbox-detail-actions",
    label: "Available actions",
    blocks: [
      {
        type: "actions",
        id: "inbox-action-controls",
        items,
      },
    ],
  };
}

/** Canonical absolute time lets the shared metadata view retain a semantic
 * <time> value while presenting a readable date in the reader's timezone. */
export function formatReceivedAt(iso: string): string {
  const received = new Date(iso);
  if (Number.isNaN(received.getTime())) return iso;
  return received.toISOString();
}

export const inboxWorkspace: StudioWorkspaceDefinition<
  "inbox",
  typeof declarativeInboxDataSchema,
  readonly [typeof runInboxAction],
  typeof declarativeInboxQuerySchema
> = defineStudioWorkspace({
  id: "inbox",
  label: "Inbox",
  priority: 20,
  permission: "admin",
  section: "home",
  // The agent reads and acts through unified-inbox_list and _act.
  agent: false,
  query: declarativeInboxQuerySchema,
  data: declarativeInboxDataSchema,
  actions: [runInboxAction],
  badge: ({ data }) => data.snapshot.summary.open,
  // Home lists the inbox while something is open in it, urgent first.
  attention: ({ data }) => {
    const { open, high } = data.snapshot.summary;
    if (open === 0) return [];
    const holding = data.snapshot.sources.filter((source) => source.open > 0);
    const detail = [
      high > 0 ? `${high} ${high === 1 ? "is" : "are"} marked urgent.` : "",
      holding
        .map(({ source, open: count }) => `${source.displayName}: ${count}`)
        .join(" · "),
    ]
      .filter(Boolean)
      .join(" ");
    return [
      {
        id: "open",
        title: `${open} ${open === 1 ? "item" : "items"} in your inbox`,
        ...(detail ? { detail: truncateText(detail, 500) } : {}),
        severity: high > 0 ? "warn" : "info",
        ...(holding.length > 0
          ? { inboxSources: holding.map(({ source }) => source.sourceId) }
          : {}),
        action: { label: "Open inbox" },
      },
    ];
  },
  view: ({ data }) => {
    const { query, snapshot } = data;
    const online = snapshot.sources.filter((source) => source.available).length;
    // An empty inbox blames the filters only when some are set.
    const filtered =
      query.sourceId !== undefined ||
      query.urgency !== undefined ||
      Object.keys(query.facets ?? {}).length > 0;
    const emptyTitle = filtered
      ? "Nothing needs attention for these filters."
      : "Nothing needs you right now.";
    const selectedSource = snapshot.sources.find(
      (source) => source.source.sourceId === query.sourceId,
    );
    const queryControls: Extract<
      InboxViewBlock,
      { type: "query" }
    >["controls"] = [
      {
        key: "sourceId",
        label: "Source",
        value: query.sourceId,
        allLabel: "All sources",
        options: snapshot.sources.map((source) => ({
          value: source.source.sourceId,
          label: sourceOptionLabel(source),
          count: source.open,
        })),
      },
      {
        key: "urgency",
        label: "Priority",
        value: query.urgency,
        allLabel: "Any priority",
        options: [
          {
            value: "high",
            label: "High",
            count: snapshot.summary.high,
          },
          { value: "normal", label: "Normal" },
        ],
      },
      ...(selectedSource?.source.facets ?? []).map((facet) => ({
        key: `facet.${facet.key}`,
        label: facet.label,
        value: query.facets?.[facet.key],
        allLabel: "All",
        options: facet.values,
      })),
    ];
    const errorBlocks: InboxViewBlock[] = snapshot.errors.map(
      (error, index) => ({
        type: "notice",
        id: `source-error-${index + 1}`,
        title: error.source.displayName,
        text: "This inbox source is temporarily unavailable.",
        tone: "warn",
      }),
    );
    const detailPanels: InboxPanelBlock[] | undefined = data.detail
      ? data.detail.kind === "detail"
        ? [
            {
              type: "text",
              id: "inbox-detail-text",
              label: "Original content",
              text: data.detail.detail.text.slice(0, DETAIL_TEXT_LIMIT),
              truncated:
                data.detail.detail.truncated ||
                data.detail.detail.text.length > DETAIL_TEXT_LIMIT,
            },
          ]
        : [
            {
              type: "notice",
              id: "inbox-detail-unavailable",
              title: "Original content",
              text: data.detail.error,
              tone: "warn",
            },
          ]
      : undefined;
    const selectedEntry = query.selected
      ? (snapshot.selectedEntry ??
        snapshot.entries.find(
          (entry) =>
            inboxRowId(entry.source.sourceId, entry.item.id) === query.selected,
        ))
      : undefined;
    const selectedTitle = selectedEntry?.item.title;
    // The pane is where the item is read, so it carries where it can go next
    // and the verbs that clear it — no going back to the row to act.
    const selectedFollowUps = selectedEntry
      ? entryFollowUps(selectedEntry)
      : [];
    // The open item keeps what its row showed: who it is from, when it came
    // and how pressing it is.
    const paneBlocks: InboxPanelBlock[] = [
      ...(selectedEntry && detailPanels
        ? [
            {
              type: "key-values" as const,
              id: "inbox-detail-facts",
              items: [
                { label: "From", value: selectedEntry.source.displayName },
                {
                  label: "Received",
                  value: formatReceivedAt(selectedEntry.item.receivedAt),
                },
                {
                  label: "Priority",
                  value:
                    selectedEntry.item.urgency === "high" ? "High" : "Normal",
                },
                ...(selectedEntry.item.threadOrdinal === undefined
                  ? []
                  : [
                      {
                        label: "Thread",
                        value: `Message ${selectedEntry.item.threadOrdinal}`,
                      },
                    ]),
              ],
            },
          ]
        : []),
      ...(detailPanels ?? []),
    ];
    if (selectedFollowUps.length > 0) {
      paneBlocks.push(followUpsCard(selectedFollowUps));
    }
    const selectedActions = selectedEntry ? entryActions(selectedEntry) : [];
    if (selectedActions.length > 0) {
      paneBlocks.push(actionsCard(selectedActions));
    }
    const blocks: InboxViewBlock[] = [
      {
        type: "stats",
        id: "inbox-summary",
        items: [
          {
            label: "Open",
            value: snapshot.summary.open,
          },
          {
            label: "High priority",
            value: snapshot.summary.high,
            tone: snapshot.summary.high > 0 ? "warn" : "good",
          },
          {
            label: "Matching",
            value: snapshot.total,
          },
          {
            label: "Sources online",
            value: `${online} of ${snapshot.sources.length}`,
            tone: online < snapshot.sources.length ? "warn" : "neutral",
          },
        ],
      },
      // A dead source sits above the work it would have contributed, so the
      // operator sees it before scanning rows — but below the summary, whose
      // leading stats block is what the page head promotes into its totals.
      ...errorBlocks,
      {
        type: "query",
        id: "inbox-query",
        controls: queryControls,
      },
      ...(snapshot.total === 0 && !query.selected
        ? [
            {
              type: "notice" as const,
              id: "inbox-empty",
              ...(snapshot.errors.length > 0
                ? {
                    text: "No matching items from available sources. Unavailable sources are not an all-clear.",
                  }
                : {
                    title: emptyTitle,
                    text: filtered
                      ? "Change Source or Priority to inspect other incoming work."
                      : "Incoming messages from your sources appear here as they arrive.",
                  }),
            },
          ]
        : [
            {
              type: "detail" as const,
              id: "inbox-detail",
              queryKey: "selected",
              empty: "Select an item to read its source content.",
              ...(query.selected && paneBlocks.length > 0
                ? {
                    open: {
                      forId: query.selected,
                      title: selectedTitle ?? "Original content",
                      blocks: paneBlocks,
                    },
                  }
                : {}),
              master: {
                type: "list" as const,
                id: "inbox-items",
                presentation: "editorial" as const,
                empty:
                  snapshot.errors.length > 0
                    ? "No matching items from available sources. Unavailable sources are not an all-clear."
                    : emptyTitle,
                // A row carries what you scan and the verbs that clear it. Follow-ups
                // — go elsewhere and do something — are decisions made after reading,
                // so they live in the pane where the reading happens.
                items: snapshot.entries.map((entry) => ({
                  id: inboxRowId(entry.source.sourceId, entry.item.id),
                  title: entry.item.title,
                  ...(entry.item.urgency === "high"
                    ? { tone: "warn" as const }
                    : {}),
                  link: {
                    detail: {
                      itemId: inboxRowId(entry.source.sourceId, entry.item.id),
                    },
                  },
                  description: entry.item.summary,
                  metadata: [
                    entry.source.displayName,
                    formatReceivedAt(entry.item.receivedAt),
                    `${entry.item.urgency} priority`,
                    ...(entry.item.threadOrdinal === undefined
                      ? []
                      : [`Message ${entry.item.threadOrdinal} in thread`]),
                  ],
                  actions: entryActions(entry),
                })),
              },
            },
          ]),
      ...(snapshot.total > 0
        ? [
            {
              type: "query" as const,
              id: "inbox-pagination",
              controls: [],
              pagination: {
                offset: snapshot.offset,
                limit: snapshot.limit,
                total: snapshot.total,
              },
            },
          ]
        : []),
    ];
    return {
      kicker: "Live source-owned attention",
      title: "Inbox",
      description:
        "Triage incoming work without creating a second copy of source state.",
      blocks,
    };
  },
});

/** What the Inbox workspace loads: the filtered snapshot and the open item. */
export type InboxWorkspaceData = z.input<typeof declarativeInboxDataSchema>;

/** The workspace's data for its caller, as the class's binding loaded it. */
export async function loadInboxWorkspace(
  operator: InboxOperatorService,
  {
    query,
    caller,
    signal,
  }: {
    readonly query: OperatorQueryReader;
    readonly caller: OperatorCaller | null;
    readonly signal: AbortSignal;
  },
): Promise<InboxWorkspaceData> {
  if (!caller) throw new Error("Unified inbox requires authentication");
  const normalized = query.get(declarativeInboxQuerySchema);
  const actor = { permissionLevel: caller.permission };
  const snapshot = await operator.workspace(normalized, actor);
  const selection = normalized.selected
    ? splitInboxRowId(normalized.selected)
    : undefined;
  // A source that cannot be read is answered from the snapshot, so the
  // pane opens at once instead of waiting on a fetch that will fail.
  const selectedEntry = selection
    ? (snapshot.selectedEntry ??
      snapshot.entries.find(
        (entry) =>
          entry.source.sourceId === selection.sourceId &&
          entry.item.id === selection.itemId,
      ))
    : undefined;
  const detail: InboxDetailOutcome | undefined = !selection
    ? undefined
    : selectedEntry?.detailAvailable === false
      ? {
          kind: "detail-unavailable",
          error: "Original content is unavailable",
        }
      : await operator.detail(
          {
            type: "detail",
            sourceId: selection.sourceId,
            itemId: selection.itemId,
          },
          actor,
          signal,
        );
  return {
    query: normalized,
    snapshot,
    ...(detail ? { detail } : {}),
  };
}

/** The input a run of an Inbox action is handed. */
export type InboxActionInput = z.output<typeof inboxActionInputSchema>;

/** Run a source's action on an item, as its caller. */
export async function runInboxActionFor(
  operator: InboxOperatorService,
  {
    input,
    caller,
    confirmed,
  }: {
    readonly input: InboxActionInput;
    readonly caller: OperatorCaller | null;
    readonly confirmed: boolean;
  },
): Promise<{ readonly kind: "completed" }> {
  if (!caller) {
    throw new Error("Unified inbox requires authentication");
  }
  const outcome = await operator.act(
    {
      sourceId: input.sourceId,
      itemId: input.itemId,
      actionId: input.actionId,
      // Confirmed only by a confirmation the runtime checked: a run that
      // brings none does not skip the source's own.
      confirmed,
    },
    { permissionLevel: caller.permission },
  );
  if (outcome.kind !== "completed") {
    throw new SdkError("invalid_input", {
      publicMessage: "This Inbox action needs its confirmation",
    });
  }
  return outcome;
}

/** Ask the source what confirming its action on an item means. */
export async function prepareInboxAction(
  operator: InboxOperatorService,
  { input }: { readonly input: InboxActionInput },
): Promise<WorkspacePreparedConfirmation> {
  return operator.prepareAction({
    sourceId: input.sourceId,
    itemId: input.itemId,
    actionId: input.actionId,
  });
}
