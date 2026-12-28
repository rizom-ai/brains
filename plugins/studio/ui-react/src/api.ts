import { entryNewsSchema, type EntryNews } from "../../src/change-contract";
import {
  cleanupPageSchema,
  cleanupResultSchema,
  cleanupRetryPreviewSchema,
  cleanupUsesSchema,
  type CleanupUses,
  type CleanupPage,
  type CleanupResult,
} from "../../src/cleanup-contract";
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
  studioSharedHref,
  type EntryLinkResolution,
  type FormTrialRequest,
  type FormTrialResponse,
  roomDoorChangeContract,
  roomDoorsContract,
  type RoomDoorChangeInput,
  type RoomDoorChanged,
  type RoomDoorsView,
  roomFileSendContract,
  roomPageSchema,
  spaceNoticeContentSchema,
  type SpaceNoticeContent,
  roomActivityContract,
  type RoomActivityInput,
  type RoomActivityView,
  roomSendContract,
  roomReadersContract,
  roomsListContract,
  roomWaitContract,
  commentActContract,
  commentThreadSchema,
  commentWaitContract,
  type CommentAction,
  type CommentThread,
  roomAddContract,
  roomOpenContract,
  type RoomInvitationInput,
  type RoomInvitedView,
  type RoomLeaveInput,
  type RoomWithdrawInput,
  type RoomOpenedView,
  type RoomAddInput,
  type RoomOpenInput,
  type RoomsView,
  type RoomPageView,
  type RoomEntry,
  type RoomReadersView,
  type RoomMissedInput,
  type RoomSeenInput,
  type RoomSendInput,
  type RoomMarkInput,
  roomMarkContract,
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
import type { SourceNote } from "../../src/note-draft-contract";
import {
  roomNoteLinksSchema,
  type RoomNoteLink,
} from "../../src/room-notes-contract";
import {
  roomAssignmentView,
  type AssignmentUpdate,
  type RoomAssignmentAction,
  type AssignmentOrigin,
  type RoomAssignmentView,
} from "../../src/room-assignment-contract";
import {
  roomMissedAnswerSchema,
  type RoomMissedAnswer,
} from "../../src/room-missed";
import type {
  PublishedDetail,
  PublishedRecord,
} from "../../src/published-library";
import { parseStudioHome, type StudioHome } from "../../src/home-contract";
import type { ClearFromBrainsRequest } from "../../src/other-brains";
import type {
  RecordSharingRequest,
  RecordSharingPanel,
  SharedRecord,
  SharedDetail,
} from "../../src/record-sharing";
import type { SharedSearch, SharedHit } from "../../src/shared-search";
import type { SharedChatRequest, SharedChatView } from "../../src/shared-chat";
import type {
  AgentTarget,
  CollectionMembersPage,
  DestinationInput,
  DestinationPreview,
  DocumentDetails,
  DocumentLibraryEntry,
  EntityDetail,
  EntityPage,
  EntitySummary,
  EntityTypeInfo,
  FieldAssistResponse,
  GroupingPage,
  ImageDetails,
  ImageLibraryEntry,
  RefineAnswer,
  RefineInput,
  StudioNavigation,
  StudioWorkspaceData,
  StudioWorkspaceInfo,
  SyncStatus,
  TypeSchema,
} from "./api-types";
import { ApiError, apiErrorPayload } from "./api-errors";
import {
  libraryViewResult,
  type LibraryViewMode,
  type LibraryPage,
  libraryPageSize,
} from "../../src/library-view-contract";

/**
 * Typed client for the Studio editor API served by plugins/studio.
 * Routes live under the Studio mount the client was built with and require
 * an authenticated browser session.
 */

export type { StudioTypeCapabilities } from "../../src/editor-contracts";
export type { StudioTypeHierarchy } from "../../src/config";
export type { PageTexts, SectionReference } from "../../src/section-fields";

export type * from "./api-types";

export { ApiError, audienceAcknowledgement, audienceField } from "./api-errors";

/** Resolve an API path under the Studio mount the server rendered. */
export function studioApiPath(suffix: string, routePath: string): string {
  const base = routePath === "/" ? "" : routePath.replace(/\/+$/, "");
  return `${base}/api/${suffix.replace(/^\/+/, "")}`;
}

/**
 * What the client needs at runtime that is not a route: the Studio mount it
 * was served under, and the transport its requests go through. Production
 * leaves fetch unset and the client uses the global; a test hands in a fake
 * and reads the requests off it instead of reassigning globalThis.fetch.
 */
export interface StudioApiDeps {
  basePath: string;
  fetch?: FetchLike | undefined;
}

const globalFetch: FetchLike = (input, init) => fetch(input, init);

/** What a JSON write may set besides its body and headers. */
export type JsonWriteOptions = Omit<RequestInit, "body" | "headers">;

/**
 * A write with a JSON body, POST unless named. The server's same-origin
 * check refuses a write without the JSON content type, so it is set here,
 * never per call.
 */
export function jsonWrite(
  body: unknown,
  init: JsonWriteOptions = {},
): RequestInit {
  return {
    method: "POST",
    ...init,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

import {
  librarySelectionSchema,
  type LibraryContext,
} from "../../src/library-context";
import {
  preferenceSchema,
  type RoomPreference,
} from "../../src/room-preference-contract";

/** An entry's threads of comments, as the signed-in person may see them. */
export interface EntryComments {
  /** Whether this brain keeps comments at all. */
  available: boolean;
  threads: CommentThread[];
  /** What the brain proposes as threads, for this person to accept or dismiss. */
  proposals: CommentThread[];
  me: string;
  admin: boolean;
}
const entryCommentsSchema: z.ZodType<EntryComments> = z.object({
  available: z.boolean(),
  threads: z.array(commentThreadSchema),
  proposals: z.array(commentThreadSchema),
  me: z.string(),
  admin: z.boolean(),
});

import {
  planView,
  type PlanView,
  type PlanAction,
} from "../../src/room-plan-contract";
import {
  reviewView,
  type ReviewView,
  type ReviewInput,
} from "../../src/room-review-contract";
export class StudioApi {
  async reviewRoom(
    expectedUserId: string,
    roomId: string,
    review: ReviewInput,
    signal: AbortSignal,
  ): Promise<ReviewView> {
    return reviewView.parse(
      await this.sendJson<unknown>(
        this.path("room-review"),
        { expectedUserId, roomId, review },
        { signal },
      ),
    );
  }
  async roomPlan(expectedUserId: string, plan: PlanAction): Promise<PlanView> {
    return planView.parse(
      await this.sendJson<unknown>(this.path("room-plan"), {
        expectedUserId,
        plan,
      }),
    );
  }
  private readonly basePath: string;
  /**
   * The transport this client was built on. The lazily loaded account
   * surface builds its own client on it, so its code stays out of the
   * entry chunk.
   */
  readonly fetch: FetchLike;

  constructor(deps: StudioApiDeps) {
    this.basePath = deps.basePath;
    this.fetch = deps.fetch ?? globalFetch;
  }

  private path(suffix: string): string {
    return studioApiPath(suffix, this.basePath);
  }

  /** A successful response; a failed one throws the API's error. */
  private async request(path: string, init?: RequestInit): Promise<Response> {
    const response = await this.fetch(path, init);
    if (response.ok) return response;
    const details = apiErrorPayload(
      await response.json().catch(() => undefined),
    );
    throw new ApiError(
      response.status,
      details.error ?? response.statusText,
      details.issues,
      {
        code: details.code,
        acknowledgement: details.acknowledgement,
        conflictId: details.conflictId,
        retryAfterMs: response.headers.has("Retry-After")
          ? Number(response.headers.get("Retry-After")) * 1000
          : undefined,
      },
    );
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await this.request(path, init);
    return response.json().catch(() => undefined);
  }

  /** A JSON write to the Studio API; a refusal throws the API's error. */
  private async sendJson<T>(
    path: string,
    body: unknown,
    init: JsonWriteOptions = {},
  ): Promise<T> {
    return this.requestJson<T>(path, jsonWrite(body, init));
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
    return this.fetch(path, jsonWrite(body, init));
  }

  async fetchNavigation(): Promise<StudioNavigation> {
    const response = await this.requestJson<{
      types: EntityTypeInfo[];
      workspaces?: StudioWorkspaceInfo[];
      groupings?: StudioGrouping[];
      projectGrouping?: string;
      mediaCounts: StudioMediaCounts;
    }>(this.path("types"));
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
      const result = await this.requestJson<{
        grouping: StudioGrouping;
        values: Array<{ value: string; count: number }>;
        total: number;
      }>(this.path(`groups/catalog?${params}`), { signal });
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
    const result = await this.requestJson<{
      entities: EntitySummary[];
      total: number;
      grouping: StudioGrouping;
    }>(this.path(`groups/members?${params}`), { signal });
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
    return this.requestJson<EntityGroupingUsage>(
      this.path(`groups/usage?${params}`),
      { signal },
    );
  }

  async fetchTypes(): Promise<EntityTypeInfo[]> {
    return (await this.fetchNavigation()).types;
  }

  async cleanupPage(offset: number, signal: AbortSignal): Promise<CleanupPage> {
    return cleanupPageSchema.parse(
      await this.requestJson<unknown>(this.path(`cleanup?offset=${offset}`), {
        signal,
        cache: "no-store",
      }),
    );
  }

  async moreCleanupUses(
    ticket: string,
    signal: AbortSignal,
  ): Promise<CleanupUses> {
    return cleanupUsesSchema.parse(
      await this.sendJson<unknown>(
        this.path("cleanup"),
        { action: "more-uses", ticket },
        { signal },
      ),
    );
  }

  async reviewCleanupRetry(
    ticket: string,
  ): Promise<{ summary: string; preview: string }> {
    return cleanupRetryPreviewSchema.parse(
      await this.sendJson<unknown>(this.path("cleanup"), {
        action: "review-retry",
        ticket,
      }),
    );
  }

  async retryCleanup(ticket: string): Promise<void> {
    z.object({ status: z.literal("queued") }).parse(
      await this.sendJson<unknown>(this.path("cleanup"), {
        action: "retry",
        ticket,
        confirmed: true,
      }),
    );
  }

  async replaceCleanupAttachment(ticket: string): Promise<void> {
    z.strictObject({ status: z.literal("updated") }).parse(
      await this.sendJson<unknown>(this.path("cleanup"), {
        action: "replace-attachment",
        ticket,
        confirmed: true,
      }),
    );
  }

  async removeCleanup(tickets: string[]): Promise<CleanupResult> {
    return cleanupResultSchema.parse(
      await this.sendJson<unknown>(this.path("cleanup"), {
        action: "remove",
        tickets,
        confirmed: true,
      }),
    );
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
    const { workspace } = await this.requestJson<{
      workspace: StudioWorkspaceData;
    }>(
      this.path(`workspace?${search.toString()}`),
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
    const { result } = await this.sendJson<{ result: TResult }>(
      this.path("workspace"),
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
    return this.requestJson<TypeSchema>(
      this.path(`schema?type=${encodeURIComponent(entityType)}${entry}`),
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
      await this.requestJson<unknown>(this.path("library-context"), {
        ...init,
        headers,
      }),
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
        await this.requestJson<unknown>(
          this.path(`library-context?id=${encodeURIComponent(id)}`),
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
    const data = await this.requestJson<unknown>(
      this.path(`hierarchy?${params.toString()}`),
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
    const page = await this.requestJson<EntityPage>(
      this.path(`hierarchy?${params.toString()}`),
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

  /**
   * An image's bytes for preview, read through this scoped client; with a
   * width, the thumbnail the server makes at that width.
   */
  async fetchImagePreview(
    id: string,
    signal: AbortSignal,
    width?: number,
  ): Promise<Blob> {
    const response = await this.request(
      this.path(
        `images?id=${encodeURIComponent(id)}${width ? `&width=${width}` : ""}`,
      ),
      { signal },
    );
    return response.blob();
  }

  /** A page of the brain's images, newest first. */
  async fetchImageLibrary(page: {
    offset: number;
    limit: number;
    publicOnly?: boolean;
  }): Promise<{ total: number; images: ImageLibraryEntry[] }> {
    return this.requestJson<{ total: number; images: ImageLibraryEntry[] }>(
      this.path(
        `image-library?offset=${page.offset}&limit=${page.limit}${page.publicOnly ? "&scope=public" : ""}`,
      ),
    );
  }

  /** An image's title and alt text, who wrote the alt text, and its version. */
  async fetchImageDetails(id: string): Promise<ImageDetails> {
    return this.requestJson<ImageDetails>(
      this.path(`image-details?id=${encodeURIComponent(id)}`),
    );
  }

  /** Save an image's title and alt text; the alt text becomes the owner's. */
  async saveImageDetails(input: {
    id: string;
    title: string;
    alt: string;
    baseContentHash: string;
    /** The audience acknowledged for a shared image. */
    audience?: string;
  }): Promise<{ entityId: string; skipped: boolean }> {
    return this.sendJson<{ entityId: string; skipped: boolean }>(
      this.path("image-details"),
      input,
      { method: "PUT" },
    );
  }

  /** A page of the brain's documents, newest first. */
  async fetchDocumentLibrary(page: {
    offset: number;
    limit: number;
  }): Promise<{ total: number; documents: DocumentLibraryEntry[] }> {
    return this.requestJson<{
      total: number;
      documents: DocumentLibraryEntry[];
    }>(this.path(`document-library?offset=${page.offset}&limit=${page.limit}`));
  }

  /** A document's facts and version, what attaches it and its source. */
  async fetchDocumentDetails(id: string): Promise<DocumentDetails> {
    return this.requestJson<DocumentDetails>(
      this.path(`document-details?id=${encodeURIComponent(id)}`),
    );
  }

  /** Save a document's title; its file is left as stored. */
  async saveDocumentDetails(input: {
    id: string;
    title: string;
    description: string;
    baseContentHash: string;
    audience?: string;
  }): Promise<{ entityId: string; skipped: boolean }> {
    return this.sendJson<{ entityId: string; skipped: boolean }>(
      this.path("document-details"),
      input,
      { method: "PUT" },
    );
  }

  /** A document's file to show, read through this scoped client. */
  async fetchDocumentFile(id: string, signal: AbortSignal): Promise<Blob> {
    const response = await this.request(
      this.path(`document?id=${encodeURIComponent(id)}`),
      { signal },
    );
    return response.blob();
  }

  /** Where a document's file downloads from, under its own name. */
  documentDownloadPath(id: string): string {
    return this.path(`document?id=${encodeURIComponent(id)}&download=1`);
  }

  async fetchEntity(
    entityType: string,
    id: string,
    principal?: string,
  ): Promise<EntityDetail> {
    const { entity } = await this.requestJson<{ entity: EntityDetail }>(
      this.path(
        `entities?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
      principal ? { headers: { "X-Studio-Principal": principal } } : undefined,
    );
    return entity;
  }

  /** Home: what needs the person, what they were doing, what went out. */
  async fetchHome(): Promise<StudioHome> {
    return parseStudioHome(await this.requestJson<unknown>(this.path("home")));
  }

  /** The entries an opened collection holds, such as a series' posts. */
  async fetchCollectionMembers(
    entityType: string,
    id: string,
  ): Promise<CollectionMembersPage> {
    return this.requestJson<CollectionMembersPage>(
      this.path(
        `collection-members?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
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
    await this.sendJson<{ resolved: boolean }>(this.path("conflicts"), {
      conflictId,
      action,
      ...(keepHere && { keepHere }),
    });
  }

  sharedWithMeHref(): string {
    return studioSharedHref(this.basePath);
  }

  async manageRecordSharing(
    input: RecordSharingRequest,
  ): Promise<RecordSharingPanel> {
    return this.sendJson(this.path("record-sharing"), input);
  }

  /** Let an entry written from other brains' content go out again. */
  async clearFromBrains(input: ClearFromBrainsRequest): Promise<void> {
    await this.sendJson<{ cleared: boolean }>(
      this.path("clear-from-brains"),
      input,
    );
  }

  sharedFilePath(grantId: string, download = false): string {
    return this.path(
      `shared-file?grant=${encodeURIComponent(grantId)}${download ? "&download=1" : ""}`,
    );
  }

  async sharedRecords(
    signal: AbortSignal,
  ): Promise<{ userId: string; records: SharedRecord[]; canChat?: boolean }> {
    return this.requestJson(this.path("shared-records"), {
      signal,
      cache: "no-store",
    });
  }

  async sharedChat(
    input: SharedChatRequest,
    signal: AbortSignal,
  ): Promise<SharedChatView | { userId: string; text: string }> {
    return this.sendJson(this.path("shared-chat"), input, {
      signal,
      cache: "no-store",
    });
  }

  async searchSharedRecords(
    input: SharedSearch,
    signal: AbortSignal,
  ): Promise<{ userId: string; records: SharedHit[] }> {
    return this.sendJson(this.path("shared-search"), input, {
      signal,
      cache: "no-store",
    });
  }

  publishedFilePath(entityType: string, id: string, download = false): string {
    const query = new URLSearchParams({ type: entityType, id });
    if (download) query.set("download", "1");
    return this.path(`published-file?${query}`);
  }

  async publishedRecords(
    entityType: string,
    signal: AbortSignal,
  ): Promise<{ records: PublishedRecord[]; total?: number }> {
    const query = new URLSearchParams({ type: entityType });
    return this.requestJson(this.path(`published-records?${query}`), {
      signal,
    });
  }

  async publishedRecord(
    entityType: string,
    id: string,
    signal: AbortSignal,
    section?: number,
  ): Promise<{ record: PublishedDetail }> {
    const query = new URLSearchParams({ type: entityType, id });
    if (section !== undefined) query.set("section", String(section));
    return this.requestJson(this.path(`published-records?${query}`), {
      signal,
    });
  }

  async sharedRecord(
    grantId: string,
    signal: AbortSignal,
    section?: number,
  ): Promise<{ userId: string; record: SharedDetail }> {
    const query = new URLSearchParams({ grant: grantId });
    if (section !== undefined) query.set("section", String(section));
    return this.requestJson(this.path(`shared-records?${query}`), {
      signal,
      cache: "no-store",
    });
  }

  async updateEntity(input: {
    audience?: string;
    entityType: string;
    id: string;
    frontmatter: Record<string, unknown>;
    body?: string;
    baseContentHash?: string;
    writtenFrom?: string[];
    keepHere?: true;
  }): Promise<{ entityId: string; jobId: string; skipped: boolean }> {
    return this.sendJson<{
      entityId: string;
      jobId: string;
      skipped: boolean;
    }>(this.path("entities"), input, { method: "PUT" });
  }

  /** Write one language version of an entry; one with no text is deleted. */
  async saveTranslation(input: {
    entityType: string;
    id: string;
    language: string;
    texts: Record<string, unknown>;
    baseContentHash?: string;
  }): Promise<{ entityId: string; skipped?: boolean; deleted?: boolean }> {
    return this.sendJson<{
      entityId: string;
      skipped?: boolean;
      deleted?: boolean;
    }>(this.path("translations"), input, { method: "PUT" });
  }

  /** An owner's own file placed into a form's table by the brain; the
   * placements are proposals, nothing is saved. */
  async readFormFile(
    input: FormFileRequest,
    signal?: AbortSignal,
  ): Promise<FormFileResponse> {
    return formFileResponseSchema.parse(
      await this.sendJson<unknown>(this.path("form-file"), input, {
        ...(signal && { signal }),
      }),
    );
  }

  /** A draft form's answers scored as the site would; nothing is saved. */
  async tryForm(
    input: FormTrialRequest,
    signal?: AbortSignal,
  ): Promise<FormTrialResponse> {
    return formTrialResponseSchema.parse(
      await this.sendJson<unknown>(this.path("form-trial"), input, {
        ...(signal && { signal }),
      }),
    );
  }

  async previewDestination(
    input: DestinationInput,
    signal?: AbortSignal,
  ): Promise<DestinationPreview> {
    return this.sendJson<DestinationPreview>(this.path("destination"), input, {
      ...(signal && { signal }),
    });
  }

  async createEntity(input: {
    entityType: string;
    fromNote?: SourceNote;
    idPath?: EntityIdPathInput;
    frontmatter: Record<string, unknown>;
    body?: string;
  }): Promise<{ entityId: string; jobId: string; sourceLinkFailed?: boolean }> {
    return this.sendJson<{
      entityId: string;
      jobId: string;
      sourceLinkFailed?: boolean;
    }>(this.path("entities"), input);
  }

  async uploadFile(
    file: File,
    visibility?: string,
  ): Promise<{ entityId: string; jobId?: string }> {
    const form = new FormData();
    form.set("file", file);
    if (visibility !== undefined) form.set("visibility", visibility);
    return this.requestJson<{ entityId: string; jobId?: string }>(
      this.path("upload"),
      {
        method: "POST",
        body: form,
      },
    );
  }

  async requestFieldAssist(input: {
    variant: "summarize" | "tag-suggest";
    entityType: string;
    id: string;
    targetField: string;
  }): Promise<FieldAssistResponse> {
    return this.sendJson<FieldAssistResponse>(this.path("assist"), input);
  }

  async fetchAgentTargets(
    entityType: string,
    id: string,
  ): Promise<AgentTarget[]> {
    const { agents } = await this.requestJson<{ agents: AgentTarget[] }>(
      this.path(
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
      await this.sendJson<unknown>(this.path("ask-agent"), input),
    );
  }

  /** Ask, withdraw, release, assign, approve or decline who carries a project. */
  async changeProjectCarrier(change: {
    id: string;
    action: string;
    member?: string;
  }): Promise<void> {
    await this.sendJson<unknown>(this.path("project-carrier"), change);
  }

  async fetchMembers(): Promise<StudioMember[]> {
    const { members } = await this.requestJson<{ members: StudioMember[] }>(
      this.path("members"),
    );
    return members;
  }

  async fetchRecentEntries(
    principal: string,
    recent: RecentLocations,
  ): Promise<StudioPalette> {
    return studioPaletteSchema.parse(
      await this.sendJson<unknown>(this.path("related-entries"), {
        principal,
        recent,
      }),
    );
  }

  /** A separate lookup, not a new chat message or a search in the URL. */
  async fetchRelatedEntries(query: string): Promise<StudioPalette> {
    if (query.trim().length < 2) return { groups: [] };
    return studioPaletteSchema.parse(
      await this.sendJson<unknown>(this.path("related-entries"), { query }),
    );
  }

  /** ⌘K: the pages and entries this caller may open for a query. */
  async fetchPalette(query: string): Promise<StudioPalette> {
    return studioPaletteSchema.parse(
      await this.requestJson<unknown>(
        this.path(`palette?q=${encodeURIComponent(query.trim())}`),
      ),
    );
  }

  /** Where the entry another brain's address names is: its title and page, or why there is none. */
  async resolveEntryLink(address: string): Promise<EntryLinkResolution> {
    return entryLinkResolveContract.response.parse(
      await this.requestJson<unknown>(
        this.path(`entry-link?address=${encodeURIComponent(address)}`),
      ),
    );
  }

  /** The rooms this person talks in; none in a brain that carries none. */
  async listRooms(): Promise<
    RoomsView & {
      owner?: string | undefined;
      preferences?: RoomPreference[] | null | undefined;
    }
  > {
    const raw = await this.requestJson<{
      owner?: unknown;
      preferences?: unknown;
    }>(this.path("rooms"));
    const rooms = roomsListContract.response.parse(raw);
    if (typeof raw.owner !== "string") return rooms;
    return {
      ...rooms,
      owner: raw.owner,
      preferences:
        preferenceSchema.array().safeParse(raw.preferences).data ?? null,
    };
  }
  async savePreference(
    expectedUserId: string,
    preference: RoomPreference,
  ): Promise<RoomPreference> {
    return preferenceSchema.parse(
      await this.sendJson<unknown>(this.path("rooms"), {
        expectedUserId,
        preference,
      }),
    );
  }

  /** Who can be in a room about an entry. */
  async roomReaders(about: RoomEntry): Promise<RoomReadersView> {
    const query = new URLSearchParams({
      type: about.entityType,
      id: about.entityId,
    });
    return roomReadersContract.response.parse(
      await this.requestJson<unknown>(this.path(`room-readers?${query}`)),
    );
  }

  /** Open a room or the chat with someone; answers where it is. */
  async openRoom(input: RoomOpenInput): Promise<RoomOpenedView> {
    return roomOpenContract.response.parse(
      await this.sendJson<unknown>(this.path("rooms"), input),
    );
  }

  async addToRoom(input: RoomAddInput): Promise<RoomInvitedView> {
    return roomAddContract.response.parse(
      await this.sendJson<unknown>(this.path("room-people"), input),
    );
  }

  async leaveRoom(input: RoomLeaveInput): Promise<void> {
    await this.sendJson<unknown>(this.path("room-leave"), input);
  }

  async withdrawInvitation(input: RoomWithdrawInput): Promise<void> {
    await this.sendJson<unknown>(this.path("room-withdraw"), input);
  }

  /** Come into another team's room with some of the team, or decline. */
  async answerRoomInvitation(input: RoomInvitationInput): Promise<void> {
    await this.sendJson<unknown>(this.path("room-invitation"), input);
  }

  /** What the room is or can be connected to. */
  async roomDoors(roomId: string): Promise<RoomDoorsView> {
    const query = new URLSearchParams({ room: roomId });
    return roomDoorsContract.response.parse(
      await this.requestJson<unknown>(this.path(`room-doors?${query}`)),
    );
  }

  async changeRoomDoor(input: RoomDoorChangeInput): Promise<RoomDoorChanged> {
    return roomDoorChangeContract.response.parse(
      await this.sendJson<unknown>(this.path("room-doors"), input),
    );
  }

  /** The notes made from what someone said in a room. */
  async roomNotesOf(roomId: string, name: string): Promise<RoomNoteLink[]> {
    const query = new URLSearchParams({ room: roomId, name });
    return roomNoteLinksSchema.parse(
      await this.requestJson<unknown>(this.path(`room-notes?${query}`)),
    ).notes;
  }

  async undoRoomPickup(
    roomId: string,
    messageId: string,
    value: string,
    before?: string,
  ): Promise<SpaceNoticeContent> {
    return spaceNoticeContentSchema.parse(
      await this.sendJson<unknown>(this.path("room-pickup"), {
        roomId,
        messageId,
        value,
        before,
      }),
    );
  }

  async readRoom(
    roomId: string,
    page: { before?: string | undefined },
    signal?: AbortSignal,
  ): Promise<RoomPageView> {
    const query = new URLSearchParams({ room: roomId });
    if (page.before) query.set("before", page.before);
    return roomPageSchema.parse(
      await this.requestJson<unknown>(this.path(`room-messages?${query}`), {
        ...(signal && { signal }),
      }),
    );
  }

  /** Resolves when the room has news since `seen`, or after a while. */
  async waitForRoom(
    roomId: string,
    seen: string | undefined,
    signal: AbortSignal,
  ): Promise<string> {
    const query = new URLSearchParams({ room: roomId, ...(seen && { seen }) });
    return roomWaitContract.response.parse(
      await this.requestJson<unknown>(this.path(`room-news?${query}`), {
        signal,
      }),
    ).seen;
  }

  /** The comments on an entry, and what this reader may do with them. */
  async fetchComments(
    entityType: string,
    entityId: string,
    signal: AbortSignal,
  ): Promise<EntryComments> {
    const query = new URLSearchParams({ type: entityType, id: entityId });
    return entryCommentsSchema.parse(
      await this.requestJson<unknown>(this.path(`comments?${query}`), {
        signal,
      }),
    );
  }

  /** Resolves when something the reader can see changed since `seen`, or after a while. */
  async waitForChanges(
    seen: string | undefined,
    signal: AbortSignal,
  ): Promise<EntryNews> {
    const query = new URLSearchParams(seen ? { seen } : {});
    return entryNewsSchema.parse(
      await this.requestJson<unknown>(this.path(`changes?${query}`), {
        signal,
      }),
    );
  }

  /** Resolves when the entry's comments changed since `seen`, or after a while. */
  async waitForComments(
    entityType: string,
    entityId: string,
    seen: string | undefined,
    signal: AbortSignal,
  ): Promise<string> {
    const query = new URLSearchParams({
      type: entityType,
      id: entityId,
      ...(seen && { seen }),
    });
    return commentWaitContract.response.parse(
      await this.requestJson<unknown>(this.path(`comment-news?${query}`), {
        signal,
      }),
    ).seen;
  }

  /**
   * Open, answer, resolve, reopen, attach or remove a thread of comments;
   * accept or dismiss one the brain proposes.
   */
  async commentAct(action: CommentAction): Promise<CommentThread | undefined> {
    return commentActContract.response.parse(
      await this.sendJson<unknown>(this.path("comments"), action),
    ).thread;
  }

  async shareAssignment(
    roomId: string,
    expectedUserId: string,
    update: AssignmentUpdate,
  ): Promise<string> {
    return roomSendContract.response.parse(
      await this.sendJson<unknown>(this.path("room-assignment-update"), {
        roomId,
        expectedUserId,
        update,
      }),
    ).messageId;
  }
  async roomAssignment(
    roomId: string,
    expectedUserId: string,
    assignment: RoomAssignmentAction,
    origin?: AssignmentOrigin,
  ): Promise<RoomAssignmentView> {
    return roomAssignmentView.parse(
      await this.sendJson<unknown>(this.path("room-assignment"), {
        roomId,
        expectedUserId,
        assignment,
        origin,
      }),
    );
  }

  async missedInRoom(
    input: RoomMissedInput,
    signal: AbortSignal,
  ): Promise<RoomMissedAnswer> {
    return roomMissedAnswerSchema.parse(
      await this.sendJson<unknown>(this.path("room-missed"), input, { signal }),
    );
  }

  async roomActivity(input: RoomActivityInput): Promise<RoomActivityView[]> {
    return roomActivityContract.response.parse(
      await this.sendJson<unknown>(this.path("room-activity"), input),
    );
  }

  async markRoomSeen(input: RoomSeenInput): Promise<void> {
    await this.sendJson<unknown>(this.path("room-seen"), input);
  }

  async markInRoom(input: RoomMarkInput): Promise<string> {
    return roomMarkContract.response.parse(
      await this.sendJson<unknown>(this.path("room-messages"), input),
    ).messageId;
  }

  async sendToRoom(message: RoomSendInput): Promise<string> {
    return roomSendContract.response.parse(
      await this.sendJson<unknown>(this.path("room-messages"), message),
    ).messageId;
  }

  async sendRoomFile(input: {
    roomId: string;
    sendId: string;
    file: File;
  }): Promise<string> {
    const form = new FormData();
    form.set("room", input.roomId);
    form.set("sendId", input.sendId);
    form.set("file", input.file);
    return roomFileSendContract.response.parse(
      await this.requestJson<unknown>(this.path("room-files"), {
        method: "POST",
        body: form,
      }),
    ).messageId;
  }

  /** Where the browser finds the file of a message. */
  roomFileUrl(roomId: string, messageId: string): string {
    const query = new URLSearchParams({ room: roomId, message: messageId });
    return this.path(`room-file?${query}`);
  }

  async fetchSyncStatus(): Promise<SyncStatus> {
    return this.requestJson<SyncStatus>(this.path("sync-status"));
  }

  /**
   * Refine picked entries into one. Without an approval the brain answers
   * with the confirmation to put to the person; with the approval it handed
   * out, it queues the generation and says where the refined entry lands.
   */
  async refine(input: RefineInput): Promise<RefineAnswer> {
    return this.sendJson<RefineAnswer>(this.path("refine"), input);
  }

  /** Delete the version the person saw: a newer one is refused with a 409. */
  async deleteEntity(
    entityType: string,
    id: string,
    baseContentHash: string,
  ): Promise<{ deleted: boolean }> {
    return this.sendJson<{ deleted: boolean }>(
      this.path(
        `entities?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
      { confirmed: true, baseContentHash },
      { method: "DELETE" },
    );
  }
}
