import {
  ACTION_ITEM_ENTITY_TYPE,
  actionItemSchema,
  actionItemTitle,
  channelLabel,
  flatId,
  formatShortDate,
  type ActionItemStatus,
  type MemoryActorReference,
} from "@brains/action-items";
import {
  defineRead,
  defineStudioWorkspace,
  type OperatorCaller,
  type ReadDefinition,
} from "@brains/sdk/services";
import { SdkError, type BaseEntity } from "@brains/contracts";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import type {
  ContentVisibility,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { pageVisit, pageVisitSchema } from "@brains/utils/page-visit";
import { queryOffsetSchema } from "@brains/utils/query";
import { firstSentence } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { actionItem, decision, insight } from "../../memory-entities";
import {
  decisionSchema,
  insightSchema,
  type DecisionEntity,
  type InsightEntity,
} from "../../schemas/conversation-memory";
import { DECISION_ENTITY_TYPE, INSIGHT_ENTITY_TYPE } from "../constants";
import type { MemoryEntityService, MemoryContext } from "../memory-context";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { projectsOf, projectMemory } from "../memory-projects";
import { sourcePositionOf } from "../channel-pickup/messages";
import { headingAndText } from "../channel-pickup/own-claims";

/** How many entries of each kind the page reads, newest first. */
const KIND_LIMIT = 200;
/** How many entries the page lists at once. */
const PAGE_LIMIT = 100;
/** How many entries a search answers with. */
const SEARCH_LIMIT = 50;

const kindSchema = z.enum(["decision", "insight"]);
type Kind = z.output<typeof kindSchema>;

const standingSchema = z.enum(["holds", "all"]);

/**
 * The page's URL state. Not strict: Studio keeps its own keys in the query
 * too. An empty value is a select's "all".
 */
const memoryQuerySchema: z.ZodObject<{
  q: z.ZodOptional<z.ZodString>;
  kind: z.ZodOptional<z.ZodString>;
  channel: z.ZodOptional<z.ZodString>;
  project: z.ZodOptional<z.ZodString>;
  standing: z.ZodOptional<z.ZodString>;
  selected: z.ZodOptional<z.ZodString>;
}> = z.object({
  q: z.string().optional(),
  kind: z.string().optional(),
  channel: z.string().optional(),
  project: z.string().optional(),
  standing: z.string().optional(),
  selected: z.string().optional(),
});

export type MemoryQuery = z.output<typeof memoryQuerySchema>;

/** The page lists entries a page at a time; the agent reads them all. */
const memoryPageQuerySchema = memoryQuerySchema.extend({
  offset: queryOffsetSchema,
});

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
  /** Recorded since the reader was last here. */
  fresh: z.boolean(),
  /** What it overturned, by title, when it overturned something. */
  replaced: z.string().optional(),
};

const entrySchema = z.object(entryShape);
const relatedSchema = z.object({
  id: z.string(),
  kind: kindSchema,
  title: z.string(),
});

const dataSchema = z.object({
  query: memoryQuerySchema,
  /** When the reader was last here, once they have been here before. */
  since: z.string().optional(),
  /** How much that holds was recorded since then, whatever the filters. */
  fresh: z.number(),
  /** What a search found: how much of it holds, and how much no longer does. */
  found: z.object({ holds: z.number(), gone: z.number() }).optional(),
  /** How many of each kind hold, whatever kind is asked for. */
  kinds: z.object({ decision: z.number(), insight: z.number() }),
  /** The channels what holds came from, by name. */
  projects: z
    .array(z.object({ value: z.string(), label: z.string() }))
    .optional(),
  channels: z.array(
    z.object({ value: z.string(), label: z.string(), count: z.number() }),
  ),
  entries: z.array(entrySchema),
  /** Whether older ones were left unread, which only a search finds. */
  older: z.boolean(),
  selected: z
    .object({
      ...entryShape,
      projects: z.array(z.string()).optional(),
      /** What this entry overturned. */
      replaces: z.array(relatedSchema),
      /**
       * What else the brain picked up from the same stretch of the
       * conversation: decisions and insights that hold, and the cards made.
       */
      alongside: z.array(
        z.object({
          id: z.string(),
          kind: z.enum(["decision", "insight", "action-item"]),
          title: z.string(),
          /** A card's place on the board, and who it is for. */
          standing: z.string().optional(),
          owner: z.string().optional(),
        }),
      ),
      /** What overturned this entry. */
      replacedBy: relatedSchema.optional(),
    })
    .optional(),
});

type MemoryData = z.output<typeof dataSchema>;
type Entry = z.output<typeof entrySchema>;

/** A decision or an insight, with who made it: no type's schema names that. */
type Claim = (DecisionEntity | InsightEntity) & Pick<BaseEntity, "createdBy">;

const claimSchema: z.ZodUnion<[typeof decisionSchema, typeof insightSchema]> =
  z.union([decisionSchema, insightSchema]);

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

/** Whether a claim was recorded after the reader was last here. */
function isFresh(claim: Claim, since: string | undefined): boolean {
  return since !== undefined && claim.created > since;
}

/** The brain's members by id, as the page names whoever recorded an entry. */
type MemberNames = ReadonlyMap<string, string>;

/**
 * Where an entry with no channel came from: the member who recorded it,
 * when the brain was told and they are still a member; by hand otherwise.
 */
function recordedBy({ createdBy }: Claim, members: MemberNames): string {
  const name =
    createdBy?.kind === "user" ? members.get(createdBy.userId) : undefined;
  return name ? `Recorded by ${name}` : "Recorded by hand";
}

function entryOf(
  claim: Claim,
  since: string | undefined,
  replaced: ReadonlyMap<string, string>,
  members: MemberNames,
): Entry {
  const { channelId, channelName, timeRange, status } = claim.metadata;
  const people = peopleOf(claim);
  return {
    id: claim.id,
    kind: claim.entityType,
    ...headingAndText(claim.content),
    ...(people ? { people } : {}),
    origin: channelId
      ? channelLabel(channelName, channelId)
      : recordedBy(claim, members),
    // When it was said, or when it was recorded by hand.
    at: timeRange?.end ?? claim.created,
    status,
    fresh: isFresh(claim, since),
    ...(replaced.has(claim.id) ? { replaced: replaced.get(claim.id) } : {}),
  };
}

function related(claim: Claim): z.output<typeof relatedSchema> {
  return {
    id: claim.id,
    kind: claim.entityType,
    title: headingAndText(claim.content).title,
  };
}

/** How far apart two messages may be and still be one stretch of conversation. */
const STRETCH = 20;

const CARD_STANDING: Record<ActionItemStatus, string> = {
  open: "To do",
  doing: "Doing",
  blocked: "Blocked",
  done: "Done",
  dropped: "Dropped",
};

/** The message a picked-up claim came from; none for one recorded by hand. */
function positionOf(claim: Claim): number | undefined {
  const { conversationId } = claim.metadata;
  return conversationId
    ? sourcePositionOf(claim.id, `${flatId(conversationId, claim.entityType)}-`)
    : undefined;
}

/**
 * What else the brain picked up from the same stretch of the conversation
 * as an entry: the decisions and insights that hold, then the cards made
 * that are still on the board. Read from the ids the pickup gives, which
 * name the conversation and the message, so nothing more is stored for it.
 */
async function pickedUpAlongside(
  deps: { entityService: Pick<MemoryEntityService, "listEntities"> },
  visibilityScope: ContentVisibility,
  opened: Claim,
  holding: readonly Claim[],
): Promise<NonNullable<MemoryData["selected"]>["alongside"]> {
  const { conversationId } = opened.metadata;
  const position = positionOf(opened);
  if (!conversationId || position === undefined) return [];
  const near = (other: number | undefined): boolean =>
    other !== undefined && Math.abs(other - position) <= STRETCH;
  const claims = holding
    .filter(
      (claim) =>
        claim.id !== opened.id &&
        claim.metadata.conversationId === conversationId &&
        near(positionOf(claim)),
    )
    .map((claim) => ({ ...related(claim) }));
  const cards = await deps.entityService.listEntities(
    {
      entityType: ACTION_ITEM_ENTITY_TYPE,
      options: {
        filter: { metadata: { conversationId }, visibilityScope },
        limit: KIND_LIMIT,
      },
    },
    actionItemSchema,
  );
  const cardPrefix = `${flatId(conversationId, "message")}-`;
  return [
    ...claims,
    ...cards
      .filter(
        (card) =>
          card.metadata.status !== "dropped" &&
          near(sourcePositionOf(card.id, cardPrefix)),
      )
      .map((card) => {
        const owner = card.metadata.assignedTo?.[0]?.name;
        return {
          id: card.id,
          kind: "action-item" as const,
          title: actionItemTitle(card),
          standing: CARD_STANDING[card.metadata.status],
          ...(owner ? { owner } : {}),
        };
      }),
  ];
}

/**
 * What the Memory page shows a reader: the decisions and insights they may
 * see, newest first, those that hold unless everything is asked for, with
 * the entry they opened and what it replaced or was replaced by. What was
 * recorded after `since` is marked and counted as new to them. A search
 * answers with what holds first, best match first, then what no longer
 * holds, so an old decision is never read as the current one.
 */
async function loadMemory(
  deps: {
    projects?: MemoryContext["projects"];
    /** The brain's members, to name whoever recorded an entry by hand. */
    members?: ServiceRuntime["assignableMembers"];
    entityService: Pick<MemoryEntityService, "listEntities" | "search">;
  },
  visibilityScope: ContentVisibility,
  query: MemoryQuery,
  since: string | undefined,
): Promise<MemoryData> {
  const grouping = await deps.projects?.();
  const members: MemberNames = new Map(
    ((await deps.members?.()) ?? []).map(({ id, name }) => [id, name]),
  );
  const projects = await projectMemory(
    grouping,
    visibilityScope,
    query.project,
  );
  const options = {
    ...(grouping && { source: true }),
    filter: { visibilityScope },
    sortFields: [{ field: "created" as const, direction: "desc" as const }],
    // One more than the page reads says whether there are older ones.
    limit: KIND_LIMIT + 1,
  };
  const kept: Claim[][] = projects.members
    ? [projects.members]
    : await Promise.all([
        deps.entityService.listEntities(
          { entityType: DECISION_ENTITY_TYPE, options },
          decisionSchema,
        ),
        deps.entityService.listEntities(
          { entityType: INSIGHT_ENTITY_TYPE, options },
          insightSchema,
        ),
      ]);
  const originals =
    projects.members ?? kept.flatMap((claims) => claims.slice(0, KIND_LIMIT));
  // Only the membership lookup needs frontmatter. Never render it as an excerpt.
  const original = originals.find((claim) => claim.id === query.selected);
  const claims = grouping
    ? originals.map((claim) => ({
        ...claim,
        content: parseMarkdown(claim.content).content,
      }))
    : originals;
  const holding = claims.filter((claim) => claim.metadata.status === "active");

  // What each entry overturned, by the title of what it overturned.
  const replaced = new Map(
    claims.flatMap((claim) =>
      claim.metadata.supersededBy
        ? [
            [
              claim.metadata.supersededBy,
              headingAndText(claim.content).title,
            ] as const,
          ]
        : [],
    ),
  );

  const kind = kindSchema.safeParse(query.kind).data;
  const everything = standingSchema.safeParse(query.standing).data === "all";
  const memberIds =
    projects.members &&
    new Set(projects.members.map((item) => `${item.entityType}:${item.id}`));
  const narrowed = (candidates: readonly Claim[]): Claim[] =>
    candidates
      .filter(
        (claim) =>
          !memberIds || memberIds.has(`${claim.entityType}:${claim.id}`),
      )
      .filter((claim) => !kind || claim.entityType === kind)
      .filter(
        (claim) => !query.channel || claim.metadata.channelId === query.channel,
      );
  const asked = query.q?.trim();
  const matches = asked
    ? narrowed(
        (
          await deps.entityService.search(
            {
              query: asked,
              options: {
                types: [DECISION_ENTITY_TYPE, INSIGHT_ENTITY_TYPE],
                limit: SEARCH_LIMIT,
                visibilityScope,
              },
            },
            claimSchema,
          )
        ).map((result) => result.entity),
      )
    : undefined;
  const holds = (claim: Claim): boolean => claim.metadata.status === "active";
  const shown = matches
    ? [
        ...matches.filter(holds),
        ...matches.filter((claim) => !holds(claim)),
      ].map((claim) => entryOf(claim, since, replaced, members))
    : narrowed(everything ? claims : holding)
        .map((claim) => entryOf(claim, since, replaced, members))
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
    ...(since !== undefined ? { since } : {}),
    fresh: holding.filter((claim) => isFresh(claim, since)).length,
    ...(matches
      ? {
          found: {
            holds: matches.filter(holds).length,
            gone: matches.filter((claim) => !holds(claim)).length,
          },
        }
      : {}),
    kinds: {
      decision: holding.filter(
        (claim) => claim.entityType === DECISION_ENTITY_TYPE,
      ).length,
      insight: holding.filter(
        (claim) => claim.entityType === INSIGHT_ENTITY_TYPE,
      ).length,
    },
    channels,
    ...(projects.options.length && { projects: projects.options }),
    entries: shown,
    older:
      !projects.members &&
      !matches &&
      kept.some((claims) => claims.length > KIND_LIMIT),
    ...(opened
      ? {
          selected: {
            ...entryOf(opened, since, replaced, members),
            ...(grouping &&
              original && { projects: projectsOf(grouping, original) }),
            replaces: claims
              .filter((claim) => claim.metadata.supersededBy === opened.id)
              .map(related),
            alongside: await pickedUpAlongside(
              deps,
              visibilityScope,
              opened,
              holding,
            ),
            ...(replacedBy ? { replacedBy: related(replacedBy) } : {}),
          },
        }
      : {}),
  };
}

/** How long a reader may look around before coming back counts as a new visit. */
const KIND_LABEL: Record<Kind, string> = {
  decision: "Decision",
  insight: "Insight",
};

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function entityOf(kind: Kind): typeof decision | typeof insight {
  return kind === "insight" ? insight : decision;
}

/**
 * Memory, in the Library with its other insights: what the brain's channels decided and
 * found out, read as a record. Nothing here waits for approval; the channel
 * was told when each entry was picked up.
 */
const memoryWorkspace = defineStudioWorkspace({
  id: "memory",
  label: "Memory",
  description: "What your channels decided and found out.",
  priority: 16,
  permission: "trusted",
  section: "brain",
  // The agent reads Memory through conversation-memory_list.
  agent: false,
  entities: [decision, insight],
  query: memoryPageQuerySchema,
  data: dataSchema.extend({ query: memoryPageQuerySchema }),
  actions: [],
  badge: ({ data }) => data.fresh,
  view: ({ data }) => {
    const { selected, entries } = data;
    const { offset } = data.query;
    return {
      title: "Memory",
      description: "What your channels decided and found out.",
      ...(data.found && data.found.holds + data.found.gone > 0
        ? {
            status: {
              label: `${data.found.holds} ${data.found.holds === 1 ? "holds" : "hold"}`,
              ...(data.found.gone > 0
                ? {
                    detail: `and ${data.found.gone} no longer ${data.found.gone === 1 ? "does" : "do"}`,
                  }
                : {}),
              tone: "neutral" as const,
            },
          }
        : !data.found && data.fresh > 0 && data.since
          ? {
              status: {
                label: `${data.fresh} new`,
                detail: `since you were here on ${formatShortDate(data.since)}`,
                tone: "warn" as const,
              },
            }
          : {}),
      blocks: [
        {
          type: "query",
          id: "memory-filters",
          search: {
            key: "q",
            label: "Search",
            ...(data.query.q ? { value: data.query.q } : {}),
            placeholder: "What did we decide about…",
          },
          controls: [
            {
              key: "kind",
              label: "Kind",
              value: kindSchema.safeParse(data.query.kind).data,
              allLabel: "All kinds",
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
            ...(data.projects
              ? [
                  {
                    key: "project",
                    label: "Project",
                    allLabel: "All projects",
                    value:
                      data.query.project === ""
                        ? undefined
                        : data.query.project,
                    options: data.projects,
                  },
                ]
              : []),
            // A search answers with what holds and what no longer does, so it
            // offers no choice between them.
            ...(data.query.q?.trim()
              ? []
              : [
                  {
                    key: "standing",
                    label: "Standing",
                    value:
                      standingSchema.safeParse(data.query.standing).data ??
                      "holds",
                    options: [
                      { value: "holds", label: "Holds" },
                      { value: "all", label: "Everything" },
                    ],
                  },
                ]),
          ],
          ...(entries.length > PAGE_LIMIT || offset > 0
            ? {
                pagination: {
                  offset,
                  limit: PAGE_LIMIT,
                  total: entries.length,
                },
              }
            : {}),
        },
        ...(data.older
          ? [
              {
                type: "notice" as const,
                id: "memory-older",
                text: `Only the newest ${KIND_LIMIT} of each kind are listed. Search finds older ones.`,
              },
            ]
          : []),
        {
          type: "detail",
          id: "memory-entries",
          queryKey: "selected",
          empty: "Open an entry to see where it came from.",
          master: {
            type: "list",
            id: "memory-list",
            presentation: "editorial",
            empty: data.query.q?.trim()
              ? `Nothing was decided or found about “${data.query.q.trim()}”.`
              : "Nothing here yet. Decisions and insights appear as your channels reach them.",
            items: entries.slice(offset, offset + PAGE_LIMIT).map((entry) => {
              const description = firstSentence(entry.text);
              return {
                id: entry.id,
                title: entry.title,
                ...(description ? { description } : {}),
                metadata: [
                  ...(entry.people ? [entry.people] : []),
                  entry.origin,
                  formatShortDate(entry.at),
                  ...(entry.replaced ? [`Overturns “${entry.replaced}”`] : []),
                ],
                at: entry.at,
                badges: [
                  ...(entry.fresh
                    ? [{ label: "New", tone: "good" as const }]
                    : []),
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
                        ...(selected.projects ?? []).map((value) => ({
                          label: "Project",
                          value,
                        })),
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
                            empty: "It overturned nothing.",
                            items: selected.replaces.map((replaced) => ({
                              id: replaced.id,
                              title: replaced.title,
                              badges: [
                                {
                                  label: "Overturned",
                                  tone: "neutral" as const,
                                },
                              ],
                              link: {
                                entity: entityOf(replaced.kind),
                                id: replaced.id,
                              },
                            })),
                          },
                        ]
                      : []),
                    ...(selected.alongside.length > 0
                      ? [
                          {
                            type: "card" as const,
                            id: "memory-entry-alongside",
                            label: "From the same conversation",
                            blocks: [
                              {
                                type: "list" as const,
                                id: "memory-entry-alongside-list",
                                empty: "Nothing else was picked up there.",
                                items: selected.alongside.map((other) => ({
                                  id: other.id,
                                  title: other.title,
                                  ...(other.owner
                                    ? { metadata: [other.owner] }
                                    : {}),
                                  badges: [
                                    {
                                      label:
                                        other.kind === "action-item"
                                          ? (other.standing ?? "To do")
                                          : KIND_LABEL[other.kind],
                                      tone: "neutral" as const,
                                    },
                                  ],
                                  link: {
                                    entity:
                                      other.kind === "action-item"
                                        ? actionItem
                                        : entityOf(other.kind),
                                    id: other.id,
                                  },
                                })),
                              },
                            ],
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
        // What a search cannot answer goes to Chat, as the question asked.
        ...(data.query.q?.trim()
          ? [
              {
                type: "links" as const,
                id: "memory-ask",
                items: [
                  {
                    label: "Ask the brain about this",
                    target: {
                      launch: {
                        target: "ask-in-chat" as const,
                        question: data.query.q.trim(),
                      },
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    };
  },
});

/** The Memory page's id among Studio's workspaces. */
type MemoryListInput = z.ZodObject<{
  q: z.ZodOptional<z.ZodString>;
  kind: z.ZodOptional<z.ZodEnum<{ decision: "decision"; insight: "insight" }>>;
  channel: z.ZodOptional<z.ZodString>;
  project: z.ZodOptional<z.ZodString>;
  standing: z.ZodOptional<z.ZodEnum<{ holds: "holds"; all: "all" }>>;
  selected: z.ZodOptional<z.ZodString>;
}>;

/** Memory as Studio's page reads it, for the agent. */
export const memoryList: ReadDefinition<
  "list",
  MemoryListInput,
  // The page's data schema; its shape stays unnamed outside this file.
  z.ZodType
> = defineRead({
  name: "list",
  description:
    "Read the decisions and insights the brain picked up from its channels, as Studio's Memory page shows them: what still holds, newest first, or what a search finds (what holds first, then what no longer does). Narrow by kind, channel id or exact project value; standing \"all\" includes what was overturned. Name an entry's id in selected for what it overturned and what was picked up alongside it.",
  permission: "trusted",
  input: z.object({
    q: z.string().optional().describe("Words to search for"),
    kind: kindSchema.optional(),
    channel: z.string().optional().describe("A channel id, from channels"),
    project: z
      .string()
      .max(160)
      .optional()
      .describe("Exact project value from projects"),
    standing: standingSchema.optional(),
    selected: z.string().optional().describe("An entry's id, to read in full"),
  }),
  output: dataSchema,
});

/** Memory for a caller, without marking their visit: Studio alone does that. */
export function readMemory(
  context: {
    readonly entityService: Pick<
      MemoryEntityService,
      "listEntities" | "search"
    >;
  },
  caller: OperatorCaller | null,
  query: MemoryQuery,
): Promise<unknown> {
  if (!caller) {
    throw new SdkError("permission_denied", {
      publicMessage: "Memory requires a signed-in member",
    });
  }
  return loadMemory(
    context,
    permissionToVisibilityScope(caller.permission),
    query,
    undefined,
  );
}

export const MEMORY_WORKSPACE_ID = "conversation-memory:memory";

/**
 * Registers the Memory page; a no-op where Studio does not run. The page
 * remembers when each member last opened it, in runtime state: a page view
 * is a visit, and the navigation counting its badge is not.
 */
export async function registerMemoryWorkspace(
  runtime: Pick<
    ServiceRuntime,
    "studio" | "classRuntimeState" | "assignableMembers"
  >,
  context: {
    projects?: MemoryContext["projects"];
    readonly entityService: Pick<
      MemoryEntityService,
      "listEntities" | "search"
    >;
  },
  options: { now?: () => Date } = {},
): Promise<string | undefined> {
  const { studio } = runtime;
  if (!studio.isAvailable()) return undefined;
  const visits = runtime.classRuntimeState.scoped({
    namespace: "conversation-memory.memory-page",
    schema: pageVisitSchema,
  });
  return studio.register(
    studio.source({
      definition: memoryWorkspace,
      bind: (bindingContext) =>
        memoryWorkspace.bind(bindingContext, {
          load: async ({ caller, query, reading }) => {
            if (!caller) throw new Error("Memory requires a signed-in member");
            const previous = await visits.get(caller.actor.id);
            const visit =
              reading === "page"
                ? pageVisit(previous, options.now?.() ?? new Date())
                : undefined;
            if (visit) await visits.set(caller.actor.id, visit);
            const asked = query.get(memoryPageQuerySchema);
            const memory = await loadMemory(
              { ...context, members: () => runtime.assignableMembers() },
              permissionToVisibilityScope(caller.permission),
              asked,
              // The navigation counts what the reader has not seen at all.
              visit ? visit.since : previous?.visitedAt,
            );
            return { ...memory, query: asked };
          },
          actions: [],
        }),
    }),
  );
}
