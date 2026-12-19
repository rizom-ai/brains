import type {
  ConnectionType,
  CapabilityType,
} from "@brains/contracts/owner-connection";
import type { StudioMember } from "../../src/editor-contracts";
import {
  studioPaletteSchema,
  type StudioPalette,
} from "../../src/palette-contract";
import type {
  RuntimeStudioWorkspaceData,
  StudioWorkspaceDescriptor,
} from "@brains/sdk/internal/service-runtime";
import type {
  EntityIdPath,
  EntityIdPathInput,
  EntityGroupingUsage,
} from "@brains/sdk/internal/entity-runtime";
import {
  studioGroupingQuerySchema,
  studioGroupingUsageQuerySchema,
  type StudioGroupingQuery,
} from "../../src/grouping-query";
import type {
  StudioGrouping,
  GroupingDefinitionIssue,
} from "../../src/grouping-definitions-contract";
import type { FetchLike } from "@brains/utils/fetch-like";
import {
  a2aPeerAnswerSchema,
  type A2APeerAnswer,
  entryLinkResolveContract,
  formTrialResponseSchema,
  studioSharedHref,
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
  type StudioCollectionQuery,
} from "../../src/collection-query";

/**
 * Typed client for the Studio editor API served by plugins/studio.
 * Routes live under the Studio mount the client was built with and require
 * an authenticated browser session.
 */

import type {
  StudioEntityTypeInfo,
  StudioMediaCounts,
} from "../../src/editor-contracts";
import type { PageTexts, SectionReference } from "../../src/section-fields";
import type { SourceNote } from "../../src/note-draft-contract";
import type {
  STUDIO_ACCOUNT_WORKSPACE_RENDERER,
  STUDIO_CONNECTIONS_RENDERER,
  STUDIO_SHARED_RENDERER,
  STUDIO_PUBLISHED_RENDERER,
  STUDIO_CAPABILITIES_RENDERER,
  STUDIO_APPEARANCE_RENDERER,
  STUDIO_MODELS_RENDERER,
} from "../../src/account-workspace";
import type { STUDIO_CHAT_WORKSPACE_RENDERER } from "../../src/chat-workspace";
import type {
  PublishedDetail,
  PublishedRecord,
} from "../../src/published-library";
import { parseStudioHome, type StudioHome } from "../../src/home-contract";

export type { StudioTypeCapabilities } from "../../src/editor-contracts";
export type { StudioTypeHierarchy } from "../../src/config";
export type { PageTexts, SectionReference } from "../../src/section-fields";
/** One entity type in Studio's type list, as the server describes it. */
export type EntityTypeInfo = StudioEntityTypeInfo;

/**
 * One workspace in Studio's rail: a registered workspace's descriptor, or one
 * of the host-owned Account and Chat workspaces.
 */
export interface StudioWorkspaceInfo extends Omit<
  StudioWorkspaceDescriptor,
  "rendererName"
> {
  rendererName:
    | typeof STUDIO_PUBLISHED_RENDERER
    | typeof STUDIO_SHARED_RENDERER
    | StudioWorkspaceDescriptor["rendererName"]
    | typeof STUDIO_CONNECTIONS_RENDERER
    | typeof STUDIO_CAPABILITIES_RENDERER
    | typeof STUDIO_APPEARANCE_RENDERER
    | typeof STUDIO_MODELS_RENDERER
    | typeof STUDIO_ACCOUNT_WORKSPACE_RENDERER
    | typeof STUDIO_CHAT_WORKSPACE_RENDERER;
  chatApiPath?: string;
  connections?: readonly ConnectionType[];
  capabilities?: readonly CapabilityType[];
}

export interface StudioNavigation {
  mediaCounts: StudioMediaCounts;
  groupings: StudioGrouping[];
  types: EntityTypeInfo[];
  workspaces: StudioWorkspaceInfo[];
}

export interface StudioWorkspaceData {
  id: string;
  rendererName: "DeclarativeOperatorWorkspace";
  data: RuntimeStudioWorkspaceData;
}

/** A lifecycle step an entry takes, as its type's workspace declares it. */
export interface LifecycleStepRequest {
  entityType: string;
  entityId: string;
  step: {
    action: string;
    label: string;
    confirms?: true | undefined;
    /** The fixed question its action asks first. */
    asks?: string | undefined;
  };
  /** The operator answered the step's question or prepared summary. */
  confirmed?: true | undefined;
  /** The prepared confirmation the operator confirmed, for a step asking one. */
  confirmationToken?: string | undefined;
}

export type LifecycleStepResult =
  | { success: true }
  | { success: false; error: string; code?: string }
  | { needsConfirmation: true; summary: string; token: string };

export interface FieldDescriptor {
  name: string;
  label: string;
  widget: string;
  /** What the field is for, as its schema describes it. */
  description?: string;
  required?: boolean;
  default?: unknown;
  options?: string[];
  condition?: { field: string; value: unknown };
  field?: FieldDescriptor;
  fields?: FieldDescriptor[];
  /** For a value that is one of several kinds: the key that names its kind. */
  discriminator?: string;
  /** Each kind, the value its key takes, and that kind's own fields. */
  variants?: Array<{
    value: string;
    label: string;
    fields: FieldDescriptor[];
  }>;
  /** For a map whose keys are a fixed set: those keys, in order. */
  keys?: string[];
  /** For a grid (a map of maps) whose outer keys are a fixed set: its rows. */
  rows?: string[];
  /** For a grid whose inner keys are a fixed set: its columns. */
  columns?: string[];
  /** Holds a credential: kept out of drafts saved in the browser. */
  secret?: true;
  /** The column of a Library row this field fills. */
  column?: "date" | "excerpt" | "cover";
  /** A text a language version of the entry translates. */
  translatable?: true;
  /** A text whose empty value is a value: never asked for, kept empty. */
  empty?: true;
  /** For a list holding translatable texts: the key its items are matched
   * by in a language version. */
  translationKey?: string;
}

export type { StudioMember } from "../../src/editor-contracts";
import type {
  RecordSharingRequest,
  RecordSharingPanel,
  SharedRecord,
  SharedDetail,
} from "../../src/record-sharing";
import type { SharedSearch, SharedHit } from "../../src/shared-search";
import type { SharedChatRequest, SharedChatView } from "../../src/shared-chat";

export interface TypeSchema {
  groupingDefinitions?: {
    contributorTypes: Array<{ entityType: string; label: string }>;
    /** Authored exclusions whose registered types are system-owned; not options. */
    systemTypes: string[];
    issues: GroupingDefinitionIssue[];
  };
  entityType: string;
  format: "raw" | "frontmatter";
  isSingleton: boolean;
  hasBody: boolean;
  fields: FieldDescriptor[];
}

export interface EntitySummary {
  /** Adapter-owned metadata title; read-only and never inserted into frontmatter. */
  displayTitle?: string | undefined;
  id: string;
  entityType: string;
  frontmatter: Record<string, unknown>;
  updated: string;
  path?: EntityIdPath;
  /** How many entries a collection holds, such as a series' posts. */
  members?: { count: number; label: string } | undefined;
}

/** The entries picked to refine, a direction, and the approval when confirming. */
export interface RefineInput {
  entityType: string;
  ids: string[];
  direction?: string;
  approval?: Record<string, unknown>;
}

/** The brain's confirmation to put to the person, or where the refined entry lands. */
export type RefineAnswer =
  | { status: "confirm"; summary: string; approval: Record<string, unknown> }
  | { status: "queued"; entityType: string; entityId: string };

export interface EntityFolder {
  path: EntityIdPath;
  name: string;
  descendantCount: number;
  /** A container's folder is titled by the container. */
  title?: string;
}

export interface DestinationInput {
  entityType: string;
  idPath: EntityIdPathInput;
  frontmatter: Record<string, unknown>;
  body?: string;
}

export interface DestinationPreview {
  idPath: EntityIdPath;
  entityId: string;
  entityLeaf: { start: number; end: number };
  filePath: string | null;
  fileLeaf: { start: number; end: number } | null;
}

export interface EntityPage {
  prefix?: EntityIdPath | null;
  folders?: EntityFolder[];
  entities: EntitySummary[];
  /** Count after applying the same filters and visibility scope as the page. */
  total: number;
  /** Titles for the prefix's segments, where a segment names a container. */
  trail?: Array<string | null>;
  /** For a page of site texts in another language: the texts it lacks. */
  pageTexts?: PageTexts;
}

/** The entries one collection holds, most recently updated first. */
export interface CollectionMembersPage {
  count: number;
  /** "12 posts", or "No posts" when it holds none yet. */
  label: string;
  total: number;
  entities: EntitySummary[];
}

/** One language version of an entry: its translated texts, in its shape. */
export interface EntryVersion {
  language: string;
  texts: Record<string, unknown>;
  contentHash: string;
}

interface SharingDisclosure {
  canShare?: boolean;
  audience?: string;
  audienceUnknown?: boolean;
}

export interface EntityDetail extends EntitySummary, SharingDisclosure {
  sourceNoteId?: string;
  body: string;
  contentHash: string;
  created: string;
  /** Its language versions, for a type with texts to translate. */
  versions?: EntryVersion[];
  /** A translated site text's default-language text, for reference. */
  reference?: SectionReference;
}

export interface AgentTarget {
  id: string;
  label: string;
}

export interface GitSyncState {
  branch: string;
  hasChanges: boolean;
  ahead: number;
  behind: number;
  lastCommit: string | null;
  remote: string | null;
}

/**
 * Where the save pipeline stands beyond the entity db: whether directory-sync
 * is running (file export) and what git looks like (commit). Either half is
 * null when the corresponding plugin is absent.
 */
export interface SyncStatus {
  directorySync: { lastSync: string | null; watching: boolean } | null;
  git: GitSyncState | null;
}

export interface ValidationIssue {
  path: Array<string | number>;
  message: string;
}

export type GroupingPage = { grouping?: StudioGrouping } & (
  | {
      kind: "catalog";
      values: Array<{ value: string; count: number }>;
      total: number;
    }
  | { kind: "members"; entities: EntitySummary[]; total: number }
);

export class ApiError extends Error {
  readonly status: number;
  readonly issues: ValidationIssue[];
  readonly code: string | undefined;
  readonly acknowledgement: string | undefined;
  readonly retryAfterMs: number | undefined;
  /** The conflict that holds a save refused over a newer version. */
  readonly conflictId: string | undefined;

  constructor(
    status: number,
    message: string,
    issues: ValidationIssue[] = [],
    details: {
      code?: string | undefined;
      acknowledgement?: string | undefined;
      retryAfterMs?: number | undefined;
      conflictId?: string | undefined;
    } = {},
  ) {
    super(message);
    this.status = status;
    this.issues = issues;
    this.code = details.code;
    this.acknowledgement = details.acknowledgement;
    this.retryAfterMs = details.retryAfterMs;
    this.conflictId = details.conflictId;
  }
}

/**
 * The acknowledgement a save refused over additional readers asks to repeat,
 * once the person has reviewed who will see the edits. Any other failure has
 * none.
 */
export function audienceAcknowledgement(error: unknown): string | undefined {
  return error instanceof ApiError && error.code === "sharing-audience"
    ? error.acknowledgement
    : undefined;
}

/** The audience a save sends: the reviewed acknowledgement, else the one loaded. */
export function audienceField(
  acknowledgement: string | undefined,
  loaded: string | undefined,
): { audience?: string } {
  const audience = acknowledgement ?? loaded;
  return audience ? { audience } : {};
}

/** Resolve an API path under the Studio mount the server rendered. */
export function studioApiPath(suffix: string, routePath: string): string {
  const base = routePath === "/" ? "" : routePath.replace(/\/+$/, "");
  return `${base}/api/${suffix.replace(/^\/+/, "")}`;
}

function apiErrorPayload(payload: unknown): {
  acknowledgement?: string;
  error: string | undefined;
  issues: ValidationIssue[];
  code: string | undefined;
  conflictId: string | undefined;
} {
  if (typeof payload !== "object" || payload === null) {
    return {
      error: undefined,
      issues: [],
      code: undefined,
      conflictId: undefined,
    };
  }
  const error =
    "error" in payload && typeof payload.error === "string"
      ? payload.error
      : undefined;
  const issues =
    "issues" in payload && Array.isArray(payload.issues)
      ? payload.issues.filter(
          (issue): issue is ValidationIssue =>
            typeof issue === "object" &&
            issue !== null &&
            "message" in issue &&
            typeof issue.message === "string",
        )
      : [];
  return {
    error,
    issues,
    ...("acknowledgement" in payload &&
      typeof payload.acknowledgement === "string" && {
        acknowledgement: payload.acknowledgement,
      }),
    code:
      "code" in payload && typeof payload.code === "string"
        ? payload.code
        : undefined,
    conflictId:
      "conflictId" in payload && typeof payload.conflictId === "string"
        ? payload.conflictId
        : undefined,
  };
}

export type FieldAssistResponse =
  | {
      variant: "summarize";
      targetField: string;
      suggestion: string;
    }
  | {
      variant: "tag-suggest";
      targetField: string;
      suggestions: string[];
    };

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

/** An image's editable description, as Studio reads it. */
export interface ImageDetails extends SharingDisclosure {
  id: string;
  title: string;
  alt: string;
  altSource: "fallback" | "generated" | "owner";
  contentHash: string;
  visibility: string;
  updated: string;
  /** The entries that use the image, as a cover or in their body. */
  usedIn?: Array<{ entityType: string; id: string; title: string }>;
}

/** A document as the Documents view lists it. */
export interface DocumentLibraryEntry {
  id: string;
  /** The title a person gave, or the file's name. */
  title: string;
  /** What the stored format is called: "PDF", "EPUB". */
  format: string;
  pageCount?: number;
  /** An EPUB has no pages: the sections of its spine. */
  sectionCount?: number;
  sizeBytes?: number;
  /** One line saying what the document is, when one was written. */
  description?: string;
  updated: string;
}

/** A document opened: its facts, what attaches it and what it was made from. */
export interface DocumentDetails
  extends DocumentLibraryEntry, SharingDisclosure {
  visibility: string;
  /** The title a person gave; empty when there is none. */
  title: string;
  /** Who wrote the description: the brain, from the text, or a person. */
  descriptionSource?: "generated" | "owner";
  filename: string;
  contentHash: string;
  /** The entries that attach the document. */
  usedIn: Array<{ entityType: string; id: string; title: string }>;
  /** The entry a rendered document is a view of. */
  madeFrom?: { entityType: string; id: string; title: string };
  /** An EPUB's table of contents, shown where a browser has no viewer. */
  contents?: Array<{ title: string; depth: number }>;
  /** How far an uploaded document's text was read; a rendered one has none. */
  reading?:
    | { status: "read"; read: number; total: number; unit: string }
    | { status: "no-text" | "failed" | "waiting" };
}

/** An image as the Images view lists it. */
export interface ImageLibraryEntry {
  id: string;
  title: string;
  alt: string;
  altSource: ImageDetails["altSource"];
  updated: string;
}

export class StudioApi {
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
      mediaCounts: StudioMediaCounts;
    }>(this.path("types"));
    return {
      mediaCounts: response.mediaCounts,
      types: response.types,
      workspaces: response.workspaces ?? [],
      // An older server has no groupings; that is no reason to fail navigation.
      groupings: response.groupings ?? [],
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

  async fetchWorkspace(
    id: string,
    query: Readonly<Record<string, string | number | undefined>> = {},
  ): Promise<StudioWorkspaceData> {
    const search = new URLSearchParams({ id });
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) search.set(key, String(value));
    }
    const { workspace } = await this.requestJson<{
      workspace: StudioWorkspaceData;
    }>(this.path(`workspace?${search.toString()}`));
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
  ): Promise<TypeSchema> {
    const entry = entryId ? `&id=${encodeURIComponent(entryId)}` : "";
    return this.requestJson<TypeSchema>(
      this.path(`schema?type=${encodeURIComponent(entityType)}${entry}`),
    );
  }

  async fetchEntities(
    entityType: string,
    query: StudioCollectionQuery = studioCollectionQuerySchema.parse({}),
  ): Promise<EntityPage> {
    const page = studioCollectionQuerySchema.parse(query);
    const params = new URLSearchParams({
      type: entityType,
      offset: String(page.offset),
      limit: String(page.limit),
    });
    if (page.prefix) params.set("prefix", JSON.stringify(page.prefix));
    if (page.scope !== "folder") params.set("scope", page.scope);
    if (page.q) params.set("q", page.q);
    if (page.visibility !== "all") params.set("visibility", page.visibility);
    if (page.status) params.set("status", page.status);
    if (page.sort !== "updated-desc") params.set("sort", page.sort);
    return this.requestJson<EntityPage>(
      this.path(`hierarchy?${params.toString()}`),
    );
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

  async fetchEntity(entityType: string, id: string): Promise<EntityDetail> {
    const { entity } = await this.requestJson<{ entity: EntityDetail }>(
      this.path(
        `entities?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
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
  ): Promise<void> {
    await this.sendJson<{ resolved: boolean }>(this.path("conflicts"), {
      conflictId,
      action,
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

  async fetchMembers(): Promise<StudioMember[]> {
    const { members } = await this.requestJson<{ members: StudioMember[] }>(
      this.path("members"),
    );
    return members;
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

  async deleteEntity(
    entityType: string,
    id: string,
  ): Promise<{ deleted: boolean }> {
    return this.sendJson<{ deleted: boolean }>(
      this.path(
        `entities?type=${encodeURIComponent(entityType)}&id=${encodeURIComponent(id)}`,
      ),
      { confirmed: true },
      { method: "DELETE" },
    );
  }
}
