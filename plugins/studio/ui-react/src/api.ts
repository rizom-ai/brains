import { entryNewsSchema, type EntryNews } from "../../src/change-contract";
import type { StudioMember } from "../../src/editor-contracts";
import {
  studioPaletteSchema,
  type RecentLocations,
  type StudioPalette,
} from "../../src/palette-contract";
import type {
  EntityIdPathInput,
  EntityGroupingUsage,
} from "@brains/sdk/internal/entity-runtime";
import {
  GROUPING_PAGE_LIMIT,
  studioGroupingQuerySchema,
  studioGroupingUsageQuerySchema,
  type StudioGroupingQuery,
} from "../../src/grouping-query";
import type { StudioGrouping } from "../../src/grouping-definitions-contract";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import {
  a2aPeerAnswerSchema,
  type A2APeerAnswer,
  entryLinkResolveContract,
  formTrialResponseSchema,
  type EntryLinkResolution,
  type FormTrialRequest,
  type FormTrialResponse,
} from "@brains/contracts";
import {
  formFileResponseSchema,
  type FormFileRequest,
  type FormFileResponse,
} from "../../src/form-file-contract";
import {
  studioCollectionQuerySchema,
  hierarchyParams,
  type StudioCollectionQuery,
} from "../../src/collection-query";
import type { StudioMediaCounts } from "../../src/editor-contracts";
import {
  sectionPageSchema,
  type ComposedSection,
  type SectionPage,
} from "../../src/section-contract";
import type { SourceNote } from "../../src/note-draft-contract";
import { parseStudioHome, type StudioHome } from "../../src/home-contract";
import type {
  AgentTarget,
  CollectionMembersPage,
  DestinationInput,
  DestinationPreview,
  EntityDetail,
  EntityPage,
  EntitySummary,
  EntityTypeInfo,
  FieldAssistResponse,
  GroupingPage,
  RefineAnswer,
  RefineInput,
  StudioNavigation,
  StudioWorkspaceData,
  StudioWorkspaceInfo,
  SyncStatus,
  TypeSchema,
} from "./api-types";
import { StudioCleanupApi } from "./api-cleanup";
import { editorWrite } from "./api-save";
import { StudioCommentsApi } from "./api-comments";
import { StudioMediaApi } from "./api-media";
import {
  StudioRequests,
  jsonWrite,
  type JsonWriteOptions,
  type StudioApiDeps,
} from "./api-request";
import { StudioRoomsApi } from "./api-rooms";
import { StudioSharingApi } from "./api-sharing";
import {
  libraryViewResult,
  type LibraryViewMode,
  type LibraryPage,
  libraryPageSize,
} from "../../src/library-view-contract";
import {
  librarySelectionSchema,
  type LibraryContext,
} from "../../src/library-selection";

export type { StudioTypeCapabilities } from "../../src/editor-contracts";
export type { StudioTypeHierarchy } from "../../src/config";
export type { PageTexts, SectionReference } from "../../src/section-fields";

export type * from "./api-types";

export { ApiError, audienceAcknowledgement, audienceField } from "./api-errors";

/**
 * Typed client for the Studio editor API served by plugins/studio.
 * Routes live under the Studio mount the client was built with and require
 * an authenticated browser session.
 *
 * The library and its entries are read and written here; rooms, comments,
 * sharing, media and cleanup each have their own client.
 */
export class StudioApi {
  readonly rooms: StudioRoomsApi;
  readonly comments: StudioCommentsApi;
  readonly sharing: StudioSharingApi;
  readonly media: StudioMediaApi;
  readonly cleanup: StudioCleanupApi;
  private readonly requests: StudioRequests;
  /**
   * The transport this client was built on. The lazily loaded account
   * surface builds its own client on it, so its code stays out of the
   * entry chunk.
   */
  readonly fetch: FetchLike;

  constructor(deps: StudioApiDeps) {
    this.requests = new StudioRequests(deps);
    this.fetch = this.requests.fetch;
    this.rooms = new StudioRoomsApi(this.requests);
    this.comments = new StudioCommentsApi(this.requests);
    this.sharing = new StudioSharingApi(this.requests);
    this.media = new StudioMediaApi(this.requests);
    this.cleanup = new StudioCleanupApi(this.requests);
  }

  /**
   * A JSON write whose response the caller reads itself: an owner or
   * console endpoint with its own refusals, outside the Studio API's errors.
   */
  postJson(
    path: string,
    body: unknown,
    init: JsonWriteOptions = {},
  ): Promise<Response> {
    return this.requests.postJson(path, body, init);
  }

  async fetchNavigation(): Promise<StudioNavigation> {
    const response = await this.requests.requestJson<{
      types: EntityTypeInfo[];
      workspaces?: StudioWorkspaceInfo[];
      groupings?: StudioGrouping[];
      projectGrouping?: string;
      mediaCounts: StudioMediaCounts;
    }>(this.requests.path("types"));
    return {
      mediaCounts: response.mediaCounts,
      types: response.types,
      workspaces: response.workspaces ?? [],
      // An older server has no groupings; that is no reason to fail navigation.
      groupings: response.groupings ?? [],
      ...(response.projectGrouping && {
        projectGrouping: response.projectGrouping,
      }),
    };
  }

  async fetchGrouping(
    grouping: string,
    query: StudioGroupingQuery,
    signal: AbortSignal,
  ): Promise<GroupingPage> {
    const input = studioGroupingQuerySchema.parse(query);
    const params = new URLSearchParams({
      grouping,
      offset: String(input.offset),
      limit: String(input.limit),
    });
    if (input.type) params.set("type", input.type);
    if (input.value === null) {
      const result = await this.requests.requestJson<{
        grouping: StudioGrouping;
        values: Array<{ value: string; count: number }>;
        total: number;
      }>(this.requests.path(`groups/catalog?${params}`), { signal });
      return {
        kind: "catalog",
        values: result.values,
        total: result.total,
        grouping: result.grouping,
      };
    }
    params.set("value", input.value);
    params.set("q", input.q);
    params.set("sort", input.sort);
    const result = await this.requests.requestJson<{
      entities: EntitySummary[];
      total: number;
      grouping: StudioGrouping;
    }>(this.requests.path(`groups/members?${params}`), { signal });
    return {
      kind: "members",
      entities: result.entities,
      total: result.total,
      grouping: result.grouping,
    };
  }

  /** One bounded value-count batch; entries is already distinct, never sum it. */
  async fetchGroupingUsage(
    grouping: string,
    values: readonly string[],
    signal: AbortSignal,
  ): Promise<EntityGroupingUsage> {
    signal.throwIfAborted();
    const input = studioGroupingUsageQuerySchema.parse({ grouping, values });
    const params = new URLSearchParams({ grouping: input.grouping });
    for (const value of input.values) params.append("value", value);
    return this.requests.requestJson<EntityGroupingUsage>(
      this.requests.path(`groups/usage?${params}`),
      { signal },
    );
  }

  async fetchTypes(): Promise<EntityTypeInfo[]> {
    return (await this.fetchNavigation()).types;
  }

  async fetchWorkspace(
    id: string,
    query: Readonly<Record<string, string | number | undefined>> = {},
    actor?: { principal: string; signal: AbortSignal },
  ): Promise<StudioWorkspaceData> {
    const search = new URLSearchParams({ id });
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) search.set(key, String(value));
    }
    const { workspace } = await this.requests.requestJson<{
      workspace: StudioWorkspaceData;
    }>(
      this.requests.path(`workspace?${search.toString()}`),
      actor
        ? {
            headers: { "X-Studio-Principal": actor.principal },
            cache: "no-store",
            signal: actor.signal,
          }
        : undefined,
    );
    return workspace;
  }

  async runWorkspaceAction<TResult>(
    id: string,
    action: unknown,
  ): Promise<TResult> {
    const { result } = await this.requests.sendJson<{ result: TResult }>(
      this.requests.path("workspace"),
      { id, action },
    );
    return result;
  }

  /** A type's fields, or one entry's own where its type has them per entry. */
  async fetchSchema(
    entityType: string,
    entryId?: string | null,
    principal?: string,
  ): Promise<TypeSchema> {
    const entry = entryId ? `&id=${encodeURIComponent(entryId)}` : "";
    return this.requests.requestJson<TypeSchema>(
      this.requests.path(
        `schema?type=${encodeURIComponent(entityType)}${entry}`,
      ),
      principal ? { headers: { "X-Studio-Principal": principal } } : undefined,
    );
  }

  async saveLibraryContext(
    principal: string,
    selection: LibraryContext,
  ): Promise<string> {
    const init = jsonWrite(selection);
    const headers = new Headers(init.headers);
    headers.set("X-Studio-Principal", principal);
    return z.object({ id: z.uuid() }).parse(
      await this.requests.requestJson<unknown>(
        this.requests.path("library-context"),
        {
          ...init,
          headers,
        },
      ),
    ).id;
  }
  async readLibraryContext(
    principal: string,
    id: string,
    signal: AbortSignal,
  ): Promise<{
    selection: LibraryContext;
    total: number;
    modes: string[];
    preview: { id: string; title: string }[];
  }> {
    return z
      .object({
        selection: librarySelectionSchema,
        preview: z
          .array(z.object({ id: z.string(), title: z.string() }))
          .max(5),
        total: z.number().int().nonnegative(),
        modes: z.array(z.string()),
      })
      .parse(
        await this.requests.requestJson<unknown>(
          this.requests.path(`library-context?id=${encodeURIComponent(id)}`),
          {
            headers: { "X-Studio-Principal": principal },
            signal,
            cache: "no-store",
          },
        ),
      );
  }
  async fetchLibraryView(
    entityType: string,
    query: StudioCollectionQuery,
    libraryView: string,
    presentation: LibraryViewMode,
    expectedUserId: string,
    signal: AbortSignal,
  ): Promise<LibraryPage> {
    const params = hierarchyParams(entityType, {
      ...query,
      limit: libraryPageSize,
    });
    params.set("libraryView", libraryView);
    params.set("presentation", presentation);
    const data = await this.requests.requestJson<unknown>(
      this.requests.path(`hierarchy?${params.toString()}`),
      {
        signal,
        cache: "no-store",
        headers: { "X-Studio-Principal": expectedUserId },
      },
    );
    return libraryViewResult.parse(data);
  }

  async fetchEntities(
    entityType: string,
    query: StudioCollectionQuery = studioCollectionQuerySchema.parse({}),
    actor?: { principal: string; signal: AbortSignal },
  ): Promise<EntityPage> {
    const params = hierarchyParams(entityType, query);
    const page = await this.requests.requestJson<EntityPage>(
      this.requests.path(`hierarchy?${params.toString()}`),
      actor
        ? {
            headers: { "X-Studio-Principal": actor.principal },
            cache: "no-store",
            signal: actor.signal,
          }
        : undefined,
    );
    if (query.projectId !== undefined && page.project?.id !== query.projectId)
      throw new Error("Project selection unavailable");
    return page;
  }

  async fetchEntity(
    entityType: string,
    id: string,
    principal?: string,
  ): Promise<EntityDetail> {
    const { entity } = await this.requests.requestJson<{
      entity: EntityDetail;
    }>(
      this.requests.path(
        `entities?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
      {
        cache: "no-store",
        ...(principal && { headers: { "X-Studio-Principal": principal } }),
      },
    );
    return entity;
  }

  /** Home: what needs the person, what they were doing, what went out. */
  async fetchHome(): Promise<StudioHome> {
    return parseStudioHome(
      await this.requests.requestJson<unknown>(this.requests.path("home")),
    );
  }

  /** A section's own page: what is new in it, and how its pages stand. */
  async fetchSection(
    id: ComposedSection,
    offset: number,
  ): Promise<SectionPage> {
    return sectionPageSchema.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`section?id=${id}&offset=${offset}`),
      ),
    );
  }

  /** The entries an opened collection holds, such as a series' posts. */
  async fetchCollectionMembers(
    entityType: string,
    id: string,
    offset: number,
    signal: AbortSignal,
  ): Promise<CollectionMembersPage> {
    const params = new URLSearchParams({
      type: entityType,
      id,
      offset: String(offset),
      limit: String(GROUPING_PAGE_LIMIT),
    });
    return this.requests.requestJson<CollectionMembersPage>(
      this.requests.path(`collection-members?${params}`),
      { signal },
    );
  }

  /**
   * Settle the conflict that holds a save of one's own: apply the kept
   * version over the current one, or keep the current one.
   */
  async resolveConflict(
    conflictId: string,
    action: "apply" | "keep-current",
    keepHere = false,
  ): Promise<void> {
    await this.requests.sendJson<{ resolved: boolean }>(
      this.requests.path("conflicts"),
      {
        conflictId,
        action,
        ...(keepHere && { keepHere }),
      },
    );
  }

  async updateEntity(
    input: {
      audience?: string;
      entityType: string;
      id: string;
      frontmatter: Record<string, unknown>;
      body?: string;
      baseContentHash?: string;
      writtenFrom?: string[];
      keepHere?: true;
    },
    owner?: string,
  ): Promise<{ entityId: string; jobId: string; skipped: boolean }> {
    if (owner) return editorWrite(this.requests, owner, input);
    return this.requests.sendJson<{
      entityId: string;
      jobId: string;
      skipped: boolean;
    }>(this.requests.path("entities"), input, { method: "PUT" });
  }

  /** Write one language version of an entry; one with no text is deleted. */
  async saveTranslation(input: {
    entityType: string;
    id: string;
    language: string;
    texts: Record<string, unknown>;
    baseContentHash: string | null;
  }): Promise<{ entityId: string; skipped?: boolean; deleted?: boolean }> {
    return this.requests.sendJson<{
      entityId: string;
      skipped?: boolean;
      deleted?: boolean;
    }>(this.requests.path("translations"), input, { method: "PUT" });
  }

  /** An owner's own file placed into a form's table by the brain; the
   * placements are proposals, nothing is saved. */
  async readFormFile(
    input: FormFileRequest,
    signal?: AbortSignal,
  ): Promise<FormFileResponse> {
    return formFileResponseSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("form-file"),
        input,
        {
          ...(signal && { signal }),
        },
      ),
    );
  }

  /** A draft form's answers scored as the site would; nothing is saved. */
  async tryForm(
    input: FormTrialRequest,
    signal?: AbortSignal,
  ): Promise<FormTrialResponse> {
    return formTrialResponseSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("form-trial"),
        input,
        {
          ...(signal && { signal }),
        },
      ),
    );
  }

  async previewDestination(
    input: DestinationInput,
    signal?: AbortSignal,
  ): Promise<DestinationPreview> {
    return this.requests.sendJson<DestinationPreview>(
      this.requests.path("destination"),
      input,
      {
        ...(signal && { signal }),
      },
    );
  }

  async createEntity(
    input: {
      entityType: string;
      fromNote?: SourceNote;
      idPath?: EntityIdPathInput;
      frontmatter: Record<string, unknown>;
      body?: string;
    },
    owner?: string,
  ): Promise<{ entityId: string; jobId: string; sourceLinkFailed?: boolean }> {
    if (owner && !input.fromNote)
      return editorWrite(this.requests, owner, input);
    return this.requests.sendJson<{
      entityId: string;
      jobId: string;
      sourceLinkFailed?: boolean;
    }>(this.requests.path("entities"), input);
  }

  async requestFieldAssist(input: {
    variant: "summarize" | "tag-suggest";
    entityType: string;
    id: string;
    targetField: string;
  }): Promise<FieldAssistResponse> {
    return this.requests.sendJson<FieldAssistResponse>(
      this.requests.path("assist"),
      input,
    );
  }

  async fetchAgentTargets(
    entityType: string,
    id: string,
  ): Promise<AgentTarget[]> {
    const { agents } = await this.requests.requestJson<{
      agents: AgentTarget[];
    }>(
      this.requests.path(
        `agents?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
    );
    return agents;
  }

  async requestAgentAnswer(input: {
    entityType: string;
    id: string;
    agent: string;
    instruction: string;
    selection: string;
  }): Promise<A2APeerAnswer> {
    return a2aPeerAnswerSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("ask-agent"),
        input,
      ),
    );
  }

  /** Ask, withdraw, release, assign, approve or decline who carries a project. */
  async changeProjectCarrier(change: {
    id: string;
    action: string;
    member?: string;
  }): Promise<void> {
    await this.requests.sendJson<unknown>(
      this.requests.path("project-carrier"),
      change,
    );
  }

  async fetchMembers(): Promise<StudioMember[]> {
    const { members } = await this.requests.requestJson<{
      members: StudioMember[];
    }>(this.requests.path("members"));
    return members;
  }

  async fetchRecentEntries(
    principal: string,
    recent: RecentLocations,
  ): Promise<StudioPalette> {
    return studioPaletteSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("related-entries"),
        {
          principal,
          recent,
        },
      ),
    );
  }

  /** A separate lookup, not a new chat message or a search in the URL. */
  async fetchRelatedEntries(query: string): Promise<StudioPalette> {
    if (query.trim().length < 2) return { groups: [] };
    return studioPaletteSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("related-entries"),
        { query },
      ),
    );
  }

  /** A deliberate link search, without putting the words in a URL. */
  async fetchLinkEntries(query: string): Promise<StudioPalette> {
    const link = query.trim().slice(0, 200);
    if (link.length < 2) return { groups: [] };
    return studioPaletteSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("related-entries"),
        { link },
      ),
    );
  }

  /** ⌘K: the pages and entries this caller may open for a query. */
  async fetchPalette(query: string): Promise<StudioPalette> {
    return studioPaletteSchema.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`palette?q=${encodeURIComponent(query.trim())}`),
      ),
    );
  }

  /** Where the entry another brain's address names is: its title and page, or why there is none. */
  async resolveEntryLink(address: string): Promise<EntryLinkResolution> {
    return entryLinkResolveContract.response.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`entry-link?address=${encodeURIComponent(address)}`),
      ),
    );
  }

  /** Resolves when something the reader can see changed since `seen`, or after a while. */
  async waitForChanges(
    seen: string | undefined,
    signal: AbortSignal,
  ): Promise<EntryNews> {
    const query = new URLSearchParams(seen ? { seen } : {});
    return entryNewsSchema.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`changes?${query}`),
        {
          signal,
        },
      ),
    );
  }

  async fetchSyncStatus(): Promise<SyncStatus> {
    return this.requests.requestJson<SyncStatus>(
      this.requests.path("sync-status"),
    );
  }

  /**
   * Refine picked entries into one. Without an approval the brain answers
   * with the confirmation to put to the person; with the approval it handed
   * out, it queues the generation and says where the refined entry lands.
   */
  async refine(input: RefineInput): Promise<RefineAnswer> {
    return this.requests.sendJson<RefineAnswer>(
      this.requests.path("refine"),
      input,
    );
  }

  /** Delete the version the person saw: a newer one is refused with a 409. */
  async deleteEntity(
    entityType: string,
    id: string,
    baseContentHash: string,
  ): Promise<{ deleted: boolean }> {
    return this.requests.sendJson<{ deleted: boolean }>(
      this.requests.path(
        `entities?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
      { confirmed: true, baseContentHash },
      { method: "DELETE" },
    );
  }
}
