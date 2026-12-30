import type { Tool, ToolResult } from "@brains/mcp-service";
import { guestInterfaceType } from "@brains/contracts/chat";
import type { SearchResult } from "@brains/entity-service";
import { createTool } from "@brains/mcp-service";
import { z } from "@brains/utils/zod";
import {
  carriesProse,
  noteEntryRead,
  permissionToVisibilityScope,
  resolveEntityOrError,
} from "@brains/entity-service";
import { outsidePeerContent } from "@brains/operation-context";
import type { SystemServices } from "./types";
import { getInputSchema, listInputSchema, searchInputSchema } from "./schemas";
import { sanitizeEntity } from "./tool-helpers";
import { isRecord } from "@brains/utils/is-record";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import {
  groupHit,
  groupRecordsHere,
  searchGroupRecords,
} from "./group-records";
import { keptReach } from "./kept-records";
import { notFoundOrElsewhere, sameNameElsewhere } from "./same-name-elsewhere";
import { assertGuestReader } from "./guest-read-context";
import {
  matchingPassages,
  matchingSections,
  type SearchBudget,
} from "./search-excerpt";

const DEFAULT_SYSTEM_SEARCH_MIN_SCORE = 0.5;

/** Keep the strongest hit. For a requested source, make room within the
 * existing result budget for up to two pages, e.g. both sides of a comparison.
 * All hits have already passed the same scope and score checks. Preserve rank. */
function guestPageHits<T extends { entity: { entityType: string } }>(
  hits: T[],
  limit: number,
  isPage: (entity: unknown) => boolean,
): T[] {
  if (hits.length <= limit) return hits;
  const selected = new Set(hits.slice(0, 1));
  let pages = 0;
  for (const hit of hits) {
    if (hit.entity.entityType === "agent" || !isPage(hit.entity)) continue;
    selected.add(hit);
    if (++pages === 2 || selected.size === limit) break;
  }
  for (const hit of hits) {
    if (selected.size === limit) break;
    selected.add(hit);
  }
  return hits.filter((hit) => selected.has(hit));
}

/** The hits a search asks for: the model's limit within the budget. */
function searchLimit(
  requested: number | undefined,
  budget: SearchBudget,
): number {
  const limit = requested ?? budget.limit;
  return budget.maxLimit === undefined
    ? limit
    : Math.min(limit, budget.maxLimit);
}

/** How much of a file's text system_get hands over, in excerpts' measure. */
const FILE_TEXT_EXCERPTS = 20;

/**
 * One search hit as the agent reads it: whole when short; a long entity's
 * hit carries no content and the sections that match the query as its
 * excerpt, so it cannot be taken for the whole text. A stored file's hit
 * reads the same from the text read from the file, or says it has none. What
 * it says is read here: the search itself weighed more than it hands over.
 */
async function searchHit(
  hit: Pick<SearchResult, "entity"> &
    Partial<Pick<SearchResult, "score" | "excerpt">>,
  query: string,
  services: Pick<SystemServices, "entityRegistry" | "entityService">,
  excerptChars: number,
): Promise<Record<string, unknown>> {
  noteEntryRead(hit.entity);
  const entity = sanitizeEntity(hit.entity, services.entityRegistry);
  if (entity !== hit.entity) {
    const fileText = await services.entityService.fileTextOf(hit.entity);
    if (fileText?.status !== "read")
      return { ...hit, entity, excerpt: entity.content };
    const { content: _content, ...withoutContent } = entity;
    return fileText.text.length <= excerptChars
      ? { ...hit, entity: withoutContent, excerpt: fileText.text }
      : {
          ...hit,
          entity: withoutContent,
          excerpt: matchingPassages(fileText.text, query, excerptChars),
          excerpted: true,
        };
  }
  // A type read as its body hands back text alone, whatever it opens with.
  const body =
    services.entityService.getEntityReadForm(entity.entityType) === "body"
      ? entity.content
      : markdownBody(entity.content);
  if (body.length <= excerptChars) return { ...hit, entity };
  const { content: _content, ...withoutContent } = entity;
  return {
    ...hit,
    entity: withoutContent,
    excerpt: matchingSections(body, query, excerptChars),
    excerpted: true,
  };
}

/** Names a kept record's groups beside its visibility, which says no more
 * than that it is restricted. */
const keptForField = (groups: string[]): { keptFor?: string[] } =>
  groups.length > 0 ? { keptFor: groups } : {};

/** The same on a search hit. */
function withKeptFor(
  groups: string[],
  hit: Record<string, unknown>,
): Record<string, unknown> {
  return groups.length > 0 && isRecord(hit["entity"])
    ? { ...hit, entity: { ...hit["entity"], keptFor: groups } }
    : hit;
}

/** A public reader is a site's visitor, and a draft is not theirs to read. */
const publishedOnlyFor = (
  visibilityScope: ReturnType<typeof permissionToVisibilityScope>,
): { publishedOnly?: true } =>
  visibilityScope === "public" ? { publishedOnly: true } : {};

interface BelowThreshold {
  minScore: number;
  weakerMatches: number;
  bestScore: number;
  hint: string;
}

/** What system_search answers with. */
interface SearchData {
  results: Record<string, unknown>[];
  belowThreshold?: BelowThreshold;
  notSearchable?: { entityType: string; hint: string };
}

/**
 * An empty result above `minScore` is not evidence that nothing exists: broad
 * or abstract questions match content only weakly. When weaker candidates
 * exist, say so, so the model searches again instead of concluding absence.
 */
function describeWeakerMatches(
  candidates: readonly { score: number }[],
  minScore: number,
): BelowThreshold | undefined {
  if (candidates.length === 0) return undefined;
  const bestScore =
    Math.round(Math.max(...candidates.map((result) => result.score)) * 100) /
    100;
  return {
    minScore,
    weakerMatches: candidates.length,
    bestScore,
    hint: `No result reached minScore ${minScore}, but ${candidates.length} weaker match${candidates.length === 1 ? "" : "es"} exist (best score ${bestScore}). Broad or abstract questions match content weakly: search again with a lower minScore, such as 0.3, before concluding that nothing relevant exists.`,
  };
}

export function createEntityReadTools(services: SystemServices): Tool[] {
  const { entityService, logger } = services;

  return [
    createTool(
      "system",
      "search",
      "Search entities using semantic search. For multiple named types, issue one scope.kind type call per type in parallel in the same step, without a broad search first. Use scope.kind type only for a requested type. For broad search, make one system_search call with scope.kind all. Applies a default minScore of 0.5 to reduce weak matches; lower minScore only for exploratory or loose recall. An empty result with belowThreshold means weaker matches exist: search again with a lower minScore before concluding that nothing relevant exists. When the question is in a different language from the saved content, also search with the query translated into the content's language before concluding that little exists; the content's language is the language of the search results and of the brain's profile, and matches across languages score lower. Search results include each matched entity's content; a long one's is excerpted to its best-matching sections, which system_get reads whole. When relevant results already contain the complete evidence needed, answer from those results instead of redundantly listing or getting the same entities. When a typed search's results hold that type's entities but not a detail the user asked about, the detail is not saved there: answer from what the results say and name what is missing, rather than searching the same type again with added words or a lower minScore. Never present weak or unrelated candidates as exact matches. For factual lookups give only the requested facts about the subject asked for. Omit unrelated contact details even in the same record. For each new user question about what they have written, mentioned, discussed, or saved, run a fresh search for that turn instead of answering from prior-turn results or memory, including analysis phrasing such as 'How do I discuss X in my writing?'.",
      searchInputSchema,
      async (input, context): Promise<ToolResult<SearchData>> => {
        assertGuestReader(context);
        const visibilityScope = permissionToVisibilityScope(
          context.userPermissionLevel,
        );
        // A type without embeddings never matches a query: its entries,
        // unranked, answer in this call instead of an empty result the
        // agent would search again, then list and read.
        if (
          input.scope.kind === "type" &&
          services.entityRegistry.getEntityTypeConfig(input.scope.entityType)
            .embeddable === false
        ) {
          const { entityType } = input.scope;
          const reach = await keptReach(services, context, entityType);
          const elsewhere = await sameNameElsewhere(services, context, {
            entityType,
            identifier: input.query,
          });
          const entries = await outsidePeerContent(() =>
            entityService.listEntities({
              entityType,
              options: {
                limit: searchLimit(input.limit, services.searchBudget),
                filter: {
                  visibilityScope,
                  ...reach.read,
                  currentOnly: !input.includeHistory,
                },
                ...publishedOnlyFor(visibilityScope),
              },
            }),
          );
          return {
            success: true,
            data: {
              results: [
                ...(await Promise.all(
                  entries.map(async (entity) =>
                    withKeptFor(
                      reach.keptFor(entity),
                      await searchHit(
                        { entity },
                        input.query,
                        services,
                        services.searchBudget.excerptChars,
                      ),
                    ),
                  ),
                )),
                ...(
                  await groupRecordsHere(
                    services,
                    context,
                    entityType,
                    input.includeHistory,
                  )
                ).map((entity) =>
                  groupHit(
                    { entity },
                    input.query,
                    services.searchBudget.excerptChars,
                  ),
                ),
              ],
              notSearchable: {
                entityType,
                hint: `${entityType} is not in the search index, so the results are its entries, unranked.${elsewhere ? ` ${elsewhere}` : ""}`,
              },
            },
          };
        }
        const minScore = input.minScore ?? DEFAULT_SYSTEM_SEARCH_MIN_SCORE;
        // Ranked by score before the limit applies, so filtering the top
        // candidates by minScore equals a thresholded search, and the
        // candidates below it cost no second query.
        const limit = searchLimit(input.limit, services.searchBudget);
        const isPage =
          context.interfaceType === guestInterfaceType &&
          Number.isInteger(limit) &&
          limit >= 2
            ? context.isGuestPage
            : undefined;
        // Look as deep as related reading in the same query, before cutting
        // excerpts. Only the normal number of hits ever reaches the model.
        const candidateLimit = isPage ? Math.max(20, limit) : limit;
        const reach = await keptReach(
          services,
          context,
          input.scope.kind === "type" ? input.scope.entityType : undefined,
        );
        const found = await outsidePeerContent(() =>
          entityService.search({
            query: input.query,
            options: {
              limit: candidateLimit,
              ...(input.scope.kind === "type" && {
                types: [input.scope.entityType],
              }),
              ...(input.includeHistory && { includeHistory: true }),
              ...(input.includeUngenerated !== undefined && {
                includeUngenerated: input.includeUngenerated,
              }),
              visibilityScope,
              ...reach.read,
              ...publishedOnlyFor(visibilityScope),
            },
          }),
        );
        // Asked for every hit: even a count of weaker ones is their groups'.
        const keptFor = new Map(
          found.map(({ entity }) => [entity, reach.keptFor(entity)]),
        );
        const ofGroup = await searchGroupRecords(
          services,
          context,
          input.query,
          input.scope.kind === "type" ? input.scope.entityType : undefined,
          input.includeHistory,
        );
        const candidates = [...found, ...ofGroup]
          .sort((a, b) => b.score - a.score)
          .slice(0, candidateLimit);
        const matches = candidates.filter(
          (candidate) => candidate.score >= minScore,
        );
        const results = isPage
          ? guestPageHits(matches, limit, isPage)
          : matches;
        const belowThreshold =
          results.length === 0
            ? describeWeakerMatches(candidates, minScore)
            : undefined;
        return {
          success: true,
          data: {
            results: await Promise.all(
              results.map(async (r) =>
                "sharedWith" in r.entity
                  ? groupHit(
                      { entity: r.entity, score: r.score },
                      input.query,
                      services.searchBudget.excerptChars,
                    )
                  : withKeptFor(
                      keptFor.get(r.entity) ?? [],
                      await searchHit(
                        { ...r, entity: r.entity },
                        input.query,
                        services,
                        services.searchBudget.excerptChars,
                      ),
                    ),
              ),
            ),
            ...(belowThreshold && { belowThreshold }),
          },
        };
      },
      {
        visibility: "public",
        sideEffects: "none",
        localDescription:
          "Search saved content by topic. For the latest item of a known type use system_list instead: semantic rank is not chronological. For each question about what the user wrote, discussed, mentioned or saved (including analysis), search afresh rather than using memory or earlier results. Broad: one all-scope search. Named types: one type-scope call per type in the same step, no broad preflight. Check relevance. Empty with belowThreshold: retry with lower minScore. Across languages also search translated into the content's language (results and profile) before concluding little exists. If typed hits lack a detail, state what's missing; don't add words or lower the score to force it. Answer from complete evidence directly. Use system_get for content beyond excerpts.",
        outputSchema: z.object({
          results: z.array(
            z.looseObject({
              entity: z.looseObject({ id: z.string() }),
              score: z.number().optional(),
              excerpt: z.string().optional(),
            }),
          ),
          notSearchable: z
            .object({ entityType: z.string(), hint: z.string() })
            .optional(),
          belowThreshold: z
            .object({
              minScore: z.number(),
              weakerMatches: z.number(),
              bestScore: z.number(),
              hint: z.string(),
            })
            .optional(),
        }),
        cli: {
          name: "search",
        },
      },
    ),

    createTool(
      "system",
      "get",
      "Retrieve a specific entity by type and identifier (ID, slug, or title). When the user asks to read, show or verify an entity, call system_get in that turn instead of answering from earlier results in this conversation: stored content can change outside this conversation. If retrieval fails, report the entity as not found rather than describing related generation work as pending.",
      getInputSchema,
      async (input, context): Promise<ToolResult> => {
        assertGuestReader(context);
        if (!entityService.getEntityTypes().includes(input.entityType)) {
          return {
            success: false,
            error: `Unknown entity type: ${input.entityType}. Available: ${entityService.getEntityTypes().join(", ")}`,
          };
        }
        const visibilityScope = permissionToVisibilityScope(
          context.userPermissionLevel,
        );
        const reach = await keptReach(services, context, input.entityType);
        const result = await resolveEntityOrError(
          entityService,
          { entityType: input.entityType, identifier: input.id },
          {
            visibilityScope,
            ...reach.read,
            logger,
            // The stored document, as for every type: a declared type's ordinary
            // reads carry its body alone.
            // Binary content is masked in the output, so its bytes never load.
            read: {
              ...publishedOnlyFor(visibilityScope),
              source: true,
            },
          },
        );
        if (!result.ok) {
          const asked = input.id.toLowerCase();
          const shared = (
            await groupRecordsHere(services, context, input.entityType, true)
          ).find(({ id, metadata: { title } }) =>
            [id, title].some(
              (name) =>
                typeof name === "string" && name.toLowerCase() === asked,
            ),
          );
          if (shared) {
            noteEntryRead(shared);
            const limit =
              services.searchBudget.excerptChars * FILE_TEXT_EXCERPTS;
            return {
              success: true,
              data: {
                entity: { ...shared, content: shared.content.slice(0, limit) },
                ...(shared.content.length > limit && { excerpted: true }),
              },
            };
          }
          return {
            success: false,
            error: await notFoundOrElsewhere(
              services,
              context,
              { entityType: input.entityType, identifier: input.id },
              result.error,
            ),
          };
        }
        const keptFor = keptForField(reach.keptFor(result.entity));
        const entity = sanitizeEntity(result.entity, services.entityRegistry);
        if (entity !== result.entity) {
          // A stored file reads as the text read from it, as far as a
          // reply holds; the rest is reached by searching it.
          const fileText = await entityService.fileTextOf(result.entity);
          if (fileText?.status === "read") {
            const limit =
              services.searchBudget.excerptChars * FILE_TEXT_EXCERPTS;
            const cut = fileText.text.length > limit;
            return {
              success: true,
              data: {
                entity: {
                  ...entity,
                  ...keptFor,
                  content: cut ? fileText.text.slice(0, limit) : fileText.text,
                },
                ...(cut && {
                  excerpted: true,
                  hint: "This is the opening of the file's text; system_search with a query finds passages further in.",
                }),
                ...(fileText.read < fileText.total && {
                  readTo: `The file was read to ${fileText.unit} ${fileText.read} of ${fileText.total}.`,
                }),
              },
            };
          }
        }
        return {
          success: true,
          data: {
            entity:
              input.part === "body"
                ? {
                    ...entity,
                    ...keptFor,
                    content: markdownBody(entity.content),
                  }
                : { ...entity, ...keptFor },
          },
        };
      },
      {
        visibility: "public",
        sideEffects: "none",
        outputSchema: z.object({
          entity: z.looseObject({ id: z.string(), content: z.string() }),
          excerpted: z.boolean().optional(),
          hint: z.string().optional(),
          readTo: z.string().optional(),
        }),
        cli: {
          name: "get",
        },
      },
    ),

    createTool(
      "system",
      "list",
      "List entities by a known entity type. Returns metadata only; it answers a request to show or list items of a type, such as titles, dates and descriptions, so answer from it and use system_get only when the user asks about an item's full content. Use system_search, not system_list, for broad or vague lookup requests. For list/show-all requests that name or browse a known type or synonym (essays/articles/blog posts => post), list that type instead of searching; for a whole-type summary such as 'summarize my blog posts', list it first, then summarize the returned entities. Use system_list to inspect metadata dates such as publishedAt when the user asks for the latest item of a known type, such as latest blog post.",
      listInputSchema,
      async (input, context) => {
        assertGuestReader(context);
        if (!entityService.getEntityTypes().includes(input.entityType)) {
          return {
            success: false,
            error: `Unknown entity type: ${input.entityType}. Available: ${entityService.getEntityTypes().join(", ")}`,
          };
        }
        const visibilityScope = permissionToVisibilityScope(
          context.userPermissionLevel,
        );
        const reach = await keptReach(services, context, input.entityType);
        const filter = {
          visibilityScope,
          ...reach.read,
          currentOnly: !input.includeHistory && input.status !== "superseded",
          ...(input.status &&
            input.status !== "any" && { metadata: { status: input.status } }),
        };
        const { defaultSort } = services.entityRegistry.getEntityTypeConfig(
          input.entityType,
        );
        // Titles and plain fields are no entry's words; prose in a field is.
        const entities = await outsidePeerContent(() =>
          entityService.listEntities({
            entityType: input.entityType,
            options: {
              limit: input.limit ?? 20,
              filter,
              ...publishedOnlyFor(visibilityScope),
              ...(defaultSort ? { sortFields: defaultSort } : {}),
            },
          }),
        );
        entities.filter(carriesProse).forEach(noteEntryRead);
        // Their status is not among what a reader sees, so none is claimed.
        const ofGroup =
          input.status && input.status !== "any"
            ? []
            : await groupRecordsHere(
                services,
                context,
                input.entityType,
                input.includeHistory,
              );
        const items = [
          ...entities.map((entity) => ({
            ...entity,
            ...keptForField(reach.keptFor(entity)),
          })),
          ...ofGroup,
        ].map(({ content: _, contentHash: __, ...rest }) => rest);
        return {
          success: true,
          data: { entities: items, count: items.length },
        };
      },
      {
        visibility: "public",
        sideEffects: "none",
        localDescription:
          "Find the latest item or browse a known type. For most recently published blog post use entityType post and status published; compare publishedAt. Use post for essays and articles. For a whole-type summary list first. Answer from metadata (titles, dates, descriptions); system_get for full content. Use system_search for vague topics.",
        outputSchema: z.object({
          entities: z.array(z.looseObject({ id: z.string() })),
          count: z.number(),
        }),
        cli: {
          name: "list",
        },
      },
    ),
  ];
}
