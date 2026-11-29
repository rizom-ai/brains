import {
  channelLabel,
  formatShortDate,
  type MemoryActorReference,
} from "@brains/action-items";
import { defineStudioWorkspace } from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import type {
  ContentVisibility,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { firstSentence } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { decision, insight } from "../../memory-entities";
import {
  decisionSchema,
  insightSchema,
  type DecisionEntity,
  type InsightEntity,
} from "../../schemas/conversation-memory";
import { DECISION_ENTITY_TYPE, INSIGHT_ENTITY_TYPE } from "../constants";
import type { MemoryEntityService } from "../memory-context";
import { headingAndText } from "../channel-pickup/own-claims";

/** How many entries of each kind the page reads, newest first. */
const KIND_LIMIT = 200;

const kindSchema = z.enum(["decision", "insight"]);
type Kind = z.output<typeof kindSchema>;

const standingSchema = z.enum(["holds", "all"]);

/**
 * The page's URL state. Not strict: Studio keeps its own keys in the query
 * too. An empty value is a select's "all".
 */
const memoryQuerySchema: z.ZodObject<{
  kind: z.ZodOptional<z.ZodString>;
  channel: z.ZodOptional<z.ZodString>;
  standing: z.ZodOptional<z.ZodString>;
  selected: z.ZodOptional<z.ZodString>;
}> = z.object({
  kind: z.string().optional(),
  channel: z.string().optional(),
  standing: z.string().optional(),
  selected: z.string().optional(),
});

type MemoryQuery = z.output<typeof memoryQuerySchema>;

const entryShape = {
  id: z.string(),
  kind: kindSchema,
  title: z.string(),
  text: z.string(),
  /** Who decided or stated it, in words; none when nobody is named. */
  people: z.string().optional(),
  /** The channel it came from, or that it was recorded by hand. */
  origin: z.string(),
  at: z.string(),
  status: z.enum(["active", "superseded"]),
};

const entrySchema = z.object(entryShape);
const relatedSchema = z.object({
  id: z.string(),
  kind: kindSchema,
  title: z.string(),
});

const dataSchema = z.object({
  query: memoryQuerySchema,
  /** How many of each kind hold, whatever kind is asked for. */
  kinds: z.object({ decision: z.number(), insight: z.number() }),
  /** The channels what holds came from, by name. */
  channels: z.array(
    z.object({ value: z.string(), label: z.string(), count: z.number() }),
  ),
  entries: z.array(entrySchema),
  selected: z
    .object({
      ...entryShape,
      /** What this entry overturned. */
      replaces: z.array(relatedSchema),
      /** What overturned this entry. */
      replacedBy: relatedSchema.optional(),
    })
    .optional(),
});

type MemoryData = z.output<typeof dataSchema>;
type Entry = z.output<typeof entrySchema>;

type Claim = DecisionEntity | InsightEntity;

const names = new Intl.ListFormat("en", { type: "conjunction" });

function named(
  verb: string,
  people: readonly MemoryActorReference[],
): string | undefined {
  const known = people.flatMap(({ displayName }) =>
    displayName ? [displayName] : [],
  );
  return known.length > 0 ? `${verb} ${names.format(known)}` : undefined;
}

/** Who decided or stated a claim; who mentioned it when nobody did. */
function peopleOf(claim: Claim): string | undefined {
  const said =
    claim.entityType === DECISION_ENTITY_TYPE
      ? named("Decided by", claim.metadata.decidedBy ?? [])
      : named("Stated by", claim.metadata.statedBy ?? []);
  return said ?? named("Mentioned by", claim.metadata.mentionedBy ?? []);
}

function entryOf(claim: Claim): Entry {
  const { channelId, channelName, timeRange, status } = claim.metadata;
  const people = peopleOf(claim);
  return {
    id: claim.id,
    kind: claim.entityType,
    ...headingAndText(claim.content),
    ...(people ? { people } : {}),
    origin: channelId
      ? channelLabel(channelName, channelId)
      : "Recorded by hand",
    // When it was said, or when it was recorded by hand.
    at: timeRange?.end ?? claim.created,
    status,
  };
}

function related(claim: Claim): z.output<typeof relatedSchema> {
  return {
    id: claim.id,
    kind: claim.entityType,
    title: headingAndText(claim.content).title,
  };
}

/**
 * What the Memory page shows a reader: the decisions and insights they may
 * see, newest first, those that hold unless everything is asked for, with
 * the entry they opened and what it replaced or was replaced by.
 */
async function loadMemory(
  deps: { entityService: Pick<MemoryEntityService, "listEntities"> },
  visibilityScope: ContentVisibility,
  query: MemoryQuery,
): Promise<MemoryData> {
  const options = {
    filter: { visibilityScope },
    sortFields: [{ field: "created" as const, direction: "desc" as const }],
    limit: KIND_LIMIT,
  };
  const [decisions, insights] = await Promise.all([
    deps.entityService.listEntities(
      { entityType: DECISION_ENTITY_TYPE, options },
      decisionSchema,
    ),
    deps.entityService.listEntities(
      { entityType: INSIGHT_ENTITY_TYPE, options },
      insightSchema,
    ),
  ]);
  const claims: Claim[] = [...decisions, ...insights];
  const holding = claims.filter((claim) => claim.metadata.status === "active");

  const kind = kindSchema.safeParse(query.kind).data;
  const everything = standingSchema.safeParse(query.standing).data === "all";
  const shown = (everything ? claims : holding)
    .filter((claim) => !kind || claim.entityType === kind)
    .filter(
      (claim) => !query.channel || claim.metadata.channelId === query.channel,
    )
    .map(entryOf)
    .sort((a, b) => b.at.localeCompare(a.at));

  const channels = [
    ...holding
      .reduce((byChannel, { metadata }) => {
        if (!metadata.channelId) return byChannel;
        const known = byChannel.get(metadata.channelId);
        return byChannel.set(metadata.channelId, {
          value: metadata.channelId,
          label: channelLabel(metadata.channelName, metadata.channelId),
          count: (known?.count ?? 0) + 1,
        });
      }, new Map<string, MemoryData["channels"][number]>())
      .values(),
  ].sort((a, b) => a.label.localeCompare(b.label));

  const opened = claims.find((claim) => claim.id === query.selected);
  const replacedBy = opened
    ? claims.find((claim) => claim.id === opened.metadata.supersededBy)
    : undefined;
  return {
    query,
    kinds: {
      decision: holding.filter(
        (claim) => claim.entityType === DECISION_ENTITY_TYPE,
      ).length,
      insight: holding.filter(
        (claim) => claim.entityType === INSIGHT_ENTITY_TYPE,
      ).length,
    },
    channels,
    entries: shown,
    ...(opened
      ? {
          selected: {
            ...entryOf(opened),
            replaces: claims
              .filter((claim) => claim.metadata.supersededBy === opened.id)
              .map(related),
            ...(replacedBy ? { replacedBy: related(replacedBy) } : {}),
          },
        }
      : {}),
  };
}

const KIND_LABEL: Record<Kind, string> = {
  decision: "Decision",
  insight: "Insight",
};

const day = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function entityOf(kind: Kind): typeof decision | typeof insight {
  return kind === "insight" ? insight : decision;
}

/**
 * Memory, under Home beside the Board: what the brain's channels decided and
 * found out, read as a record. Nothing here waits for approval; the channel
 * was told when each entry was picked up.
 */
const memoryWorkspace = defineStudioWorkspace({
  id: "memory",
  label: "Memory",
  description: "What your channels decided and found out.",
  priority: 16,
  permission: "trusted",
  section: "home",
  entities: [decision, insight],
  query: memoryQuerySchema,
  data: dataSchema,
  actions: [],
  view: ({ data }) => {
    const { selected } = data;
    return {
      title: "Memory",
      description: "What your channels decided and found out.",
      blocks: [
        {
          type: "query",
          id: "memory-filters",
          controls: [
            {
              key: "kind",
              label: "Kind",
              value: kindSchema.safeParse(data.query.kind).data,
              allLabel: "Decisions and insights",
              options: [
                {
                  value: "decision",
                  label: "Decisions",
                  count: data.kinds.decision,
                },
                {
                  value: "insight",
                  label: "Insights",
                  count: data.kinds.insight,
                },
              ],
            },
            {
              key: "channel",
              label: "Channel",
              value: data.query.channel === "" ? undefined : data.query.channel,
              allLabel: "All channels",
              options: data.channels,
            },
            {
              key: "standing",
              label: "Standing",
              value:
                standingSchema.safeParse(data.query.standing).data ?? "holds",
              options: [
                { value: "holds", label: "Still holds" },
                { value: "all", label: "Everything" },
              ],
            },
          ],
        },
        {
          type: "detail",
          id: "memory-entries",
          queryKey: "selected",
          empty: "Open an entry to see where it came from.",
          master: {
            type: "list",
            id: "memory-list",
            presentation: "editorial",
            empty:
              "Nothing here yet. Decisions and insights appear as your channels reach them.",
            items: data.entries.map((entry) => {
              const description = firstSentence(entry.text);
              return {
                id: entry.id,
                title: entry.title,
                ...(description ? { description } : {}),
                metadata: [
                  ...(entry.people ? [entry.people] : []),
                  entry.origin,
                  formatShortDate(entry.at),
                ],
                at: entry.at,
                badges: [
                  {
                    label: KIND_LABEL[entry.kind],
                    tone:
                      entry.kind === "decision"
                        ? ("warn" as const)
                        : ("neutral" as const),
                  },
                  ...(entry.status === "superseded"
                    ? [{ label: "Overturned", tone: "neutral" as const }]
                    : []),
                ],
                link: { detail: { itemId: entry.id } },
              };
            }),
          },
          ...(selected
            ? {
                open: {
                  forId: selected.id,
                  title: selected.title,
                  blocks: [
                    ...(selected.text
                      ? [
                          {
                            // Prose, as a notice draws it; a text block is
                            // set as preformatted output.
                            type: "notice" as const,
                            id: "memory-entry-text",
                            text: selected.text,
                          },
                        ]
                      : []),
                    {
                      type: "key-values" as const,
                      id: "memory-entry-facts",
                      items: [
                        {
                          label: "Standing",
                          value:
                            selected.status === "active"
                              ? "Holds"
                              : selected.replacedBy
                                ? `Overturned by “${selected.replacedBy.title}”`
                                : "Overturned",
                        },
                        ...(selected.people
                          ? [
                              {
                                label: KIND_LABEL[selected.kind],
                                value: selected.people,
                              },
                            ]
                          : []),
                        { label: "Came from", value: selected.origin },
                        {
                          label: "When",
                          value: day.format(new Date(selected.at)),
                        },
                      ],
                    },
                    ...(selected.replaces.length > 0
                      ? [
                          {
                            type: "list" as const,
                            id: "memory-entry-replaces",
                            empty: "It replaced nothing.",
                            items: selected.replaces.map((replaced) => ({
                              id: replaced.id,
                              title: replaced.title,
                              badges: [
                                { label: "Replaced", tone: "neutral" as const },
                              ],
                              link: {
                                entity: entityOf(replaced.kind),
                                id: replaced.id,
                              },
                            })),
                          },
                        ]
                      : []),
                    {
                      type: "links" as const,
                      id: "memory-entry-links",
                      items: [
                        {
                          label: "Edit",
                          target: {
                            entity: entityOf(selected.kind),
                            id: selected.id,
                          },
                        },
                        ...(selected.replacedBy
                          ? [
                              {
                                label: `Open “${selected.replacedBy.title}”`,
                                target: {
                                  entity: entityOf(selected.replacedBy.kind),
                                  id: selected.replacedBy.id,
                                },
                              },
                            ]
                          : []),
                      ],
                    },
                  ],
                },
              }
            : {}),
        },
      ],
    };
  },
});

/** The Memory page's id among Studio's workspaces. */
export const MEMORY_WORKSPACE_ID = "conversation-memory:memory";

/** Registers the Memory page; a no-op where Studio does not run. */
export async function registerMemoryWorkspace(
  runtime: Pick<ServiceRuntime, "studio">,
  context: {
    readonly entityService: Pick<MemoryEntityService, "listEntities">;
  },
): Promise<string | undefined> {
  const { studio } = runtime;
  if (!studio.isAvailable()) return undefined;
  return studio.register(
    studio.source({
      definition: memoryWorkspace,
      bind: (bindingContext) =>
        memoryWorkspace.bind(bindingContext, {
          load: ({ caller, query }) => {
            if (!caller) throw new Error("Memory requires a signed-in member");
            return loadMemory(
              context,
              permissionToVisibilityScope(caller.permission),
              query.get(memoryQuerySchema),
            );
          },
          actions: [],
        }),
    }),
  );
}
