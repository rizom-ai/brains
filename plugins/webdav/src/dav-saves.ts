import { contentOfYamlFile } from "@brains/sdk/internal/entity-runtime";
import {
  staysHereRefusalIn,
  type RecordConflictRequest,
} from "@brains/contracts";
import { computeContentHash } from "@brains/utils/hash";
import type { MountBase } from "./dav-mounts";
import type {
  AppendAuthAuditEventInput,
  AuthAppPasswordGrant,
} from "@brains/contracts";
import {
  canWriteGroups,
  canWriteVisibility,
  extractGroupsFromMarkdown,
  getPublishBoundaryState,
  makesPublic,
  makingPublicRefusal,
  requiredUpdateActions,
  sameGroups,
  isEntityValidationError,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import type {
  ContentVisibility,
  ServiceEntityReads,
  ServiceEntityWrites,
  ServicePermissions,
} from "@brains/sdk/internal/service-runtime";
import {
  IMAGE_EXTENSIONS,
  getExtensionForFormat,
  DOCUMENT_EXTENSIONS,
  getExtensionForDocumentMediaType,
  unwrittenFile,
} from "@brains/entity-placement";
import { createHash } from "node:crypto";
import {
  bytesImageReader,
  describeImage,
  isLegacyPendingImageBytes,
} from "@brains/image";
import { isLegacyPendingDocumentBytes } from "@brains/document";
import { describeDocumentBytes } from "@brains/document/files";
import { getErrorMessage } from "@brains/utils/error";
import { posix } from "path";
import {
  isOtherBrainPath,
  storesBytes,
  type DavFile,
  type DavReader,
  type DavTree,
} from "./dav-tree";

/** What the drive needs to change an entity. */
export interface DavWrites {
  /** The largest markdown file a client may send. */
  maxFileBytes: number;
  /** The largest image a client may send. */
  maxAssetBytes: number;
  stageAsset: ServiceEntityWrites["stageAsset"];
  discardStagedAsset: ServiceEntityWrites["discardStagedAsset"];
  deserializeEntity: ServiceEntityReads["deserializeEntity"];
  createEntity: ServiceEntityWrites["createEntity"];
  updateEntity: ServiceEntityWrites["updateEntity"];
  deleteEntity: ServiceEntityWrites["deleteEntity"];
  renameEntity: ServiceEntityWrites["renameEntity"];
  permissions: ServicePermissions;
  recordAudit(event: AppendAuthAuditEventInput): Promise<void>;
}

export type WriteOutcome =
  | {
      status: 201 | 204;
      etag?: string | undefined;
      /** The conflict that keeps a save that lost to a newer version. */
      conflictId?: string | undefined;
      /** An empty file taken for a new name: there is no entity yet. */
      awaitsContent?: true;
    }
  | { status: 403 | 404 | 409 | 412 | 413 | 422; message: string };

/** What the mount making a request last held of the file it names. */
export interface MountView {
  base(): Promise<MountBase | undefined>;
  held(hash: string): Promise<void>;
  conflictKept(edit: string, conflictId?: string): Promise<void>;
  forget(): Promise<void>;
}

export interface WriteDeps {
  tree: DavTree;
  reader: DavReader;
  writes: DavWrites;
  mount: MountView;
  /**
   * Keep a losing save as a conflict: the id of the conflict that keeps it,
   * or undefined when nothing holds one now.
   */
  recordConflict(request: RecordConflictRequest): Promise<string | undefined>;
  /** Whether a record is, at this moment, kept for a group this person is in. */
  keptForGroup(
    address: Pick<BaseEntity, "entityType" | "id">,
  ): Promise<boolean>;
  /** The names of the groups this person is a member of, asked once a request. */
  memberGroupNames(): Promise<string[]>;
  /** Whether a folder is there for this person: real, or one they made. */
  folderExists(segments: string[]): Promise<boolean>;
}

export interface SaveRequest {
  segments: string[];
  bytes: Uint8Array;
  /** The `If-Match` header, when the client named the version it edited. */
  ifMatch: string | null;
  /** True for `If-None-Match: *`: save only if no file is there yet. */
  onlyIfAbsent?: boolean;
  /**
   * A sync client's save that loses (a newer version, or a name taken) is
   * kept as a conflict instead of refused. The client has its own copy and
   * shows the person where the other version went.
   */
  keepAsConflict?: boolean;
  /**
   * The client sends a file only once it is written, as a sync client does:
   * an empty one is what the person made of it.
   */
  sentWhole?: boolean;
  grant: AuthAppPasswordGrant;
}

type Operation = "create" | "update" | "delete" | "rename";
interface Located {
  entity: BaseEntity;
  file: DavFile;
}

const IMAGE_TYPE = "image";
const DOCUMENT_TYPE = "document";
/** Notes sit at the drive's root, each file named by its id. */
const NOTE_TYPE = "note";
const INTERFACE_TYPE = "webdav";
/** Why nothing under a folder of another brain's entries is written. */
const OTHER_BRAINS_READ_ONLY =
  "Another brain's entry is read-only here: its owner keeps it";

/**
 * Save a file a client sent as the entity its path names, as Studio saves an
 * edit: the type's adapter validates the document, the entity action policy
 * and the visibility policy decide whether this person may make the change,
 * and the write goes through only over the version it was based on. A path
 * with no entity yet creates one, only if still absent.
 */
export async function saveEntityFile(
  deps: WriteDeps,
  sent: SaveRequest,
): Promise<WriteOutcome> {
  if (isOtherBrainPath(sent.segments)) return forbidden(OTHER_BRAINS_READ_ONLY);
  const extension = posix
    .extname(sent.segments[sent.segments.length - 1] ?? "")
    .toLowerCase();
  if (IMAGE_EXTENSIONS.includes(extension)) {
    return saveBytesFile(deps, sent, extension, IMAGE_FILES);
  }
  if (DOCUMENT_EXTENSIONS.includes(extension)) {
    return saveBytesFile(deps, sent, extension, DOCUMENT_FILES);
  }
  const request = extension === ".yaml" ? asStoredDocument(deps, sent) : sent;
  if (request === undefined) {
    return (await parentExists(deps, sent))
      ? forbidden("No entry can be stored at this path")
      : noFolder();
  }
  if (extension !== ".md" && extension !== ".yaml") {
    return (await parentExists(deps, request))
      ? forbidden("The drive stores notes, entries, images, PDFs and EPUBs")
      : noFolder();
  }
  if (request.bytes.byteLength > deps.writes.maxFileBytes) return tooLarge();
  const located = await deps.tree.entityAt(request.segments);
  // An image or document is stored by its bytes, never as text: a data URL
  // written here would skip the checks its bytes get, the old pending
  // placeholder's among them.
  const entityType =
    located?.entity.entityType ??
    deps.tree.placementAt(request.segments, extension)?.entityType;
  if (entityType !== undefined && storesBytes(entityType)) {
    return forbidden(
      entityType === IMAGE_TYPE
        ? "An image is stored as its image file"
        : "A document is stored as its PDF or EPUB file",
    );
  }
  if (!located) return createEntityFile(deps, request, extension);
  // Asked of the file as it was sent: a YAML file's stored form has a header.
  return sent.sentWhole !== true &&
    isUnwritten(sent.bytes) &&
    unwrittenFile(located.entity.content) === undefined
    ? takeEmptySave(deps, request, located)
    : updateEntityFile(deps, request, located);
}

/**
 * A YAML file sent for a YAML type whose store writes the next form, as
 * the stored document it is the header of (docs/external-plugin-authoring.md, The stored format);
 * none for any other.
 */
function asStoredDocument(
  deps: WriteDeps,
  request: SaveRequest,
): SaveRequest | undefined {
  const entityType = deps.tree.placementAt(
    request.segments,
    ".yaml",
  )?.entityType;
  if (
    entityType === undefined ||
    deps.tree.textExtension(entityType) !== ".yaml"
  )
    return undefined;
  const text = decodeUtf8(request.bytes);
  if (text === undefined) return request;
  return {
    ...request,
    bytes: new Uint8Array(Buffer.from(contentOfYamlFile(text), "utf8")),
  };
}

/** Whether a sent file is text with nothing written in it yet. */
function isUnwritten(bytes: Uint8Array): boolean {
  const text = decodeUtf8(bytes);
  return text !== undefined && unwrittenFile(text) !== undefined;
}

/**
 * An empty file sent over an entry that has text or bytes: a client emptying
 * the file before it writes it, in a save of its own. It is answered as saved,
 * so the client goes on to send the rest, and changes nothing: a client that
 * stops here has not emptied the entry. No ETag is named, as the stored version is
 * not what was sent.
 */
async function takeEmptySave(
  deps: WriteDeps,
  request: SaveRequest,
  { entity: existing, file }: Located,
): Promise<WriteOutcome> {
  if (request.onlyIfAbsent) return taken();
  if (!matches(request.ifMatch, file.etag)) return stale();
  const refused = await refusal(deps, request.grant, "update", existing, [
    "update",
  ]);
  if (refused) return refused;
  // What follows is over the version emptied here, unless this
  // mount last held an older one: then it loses, as it would on its own.
  if (request.ifMatch !== null || (await deps.mount.base()) === undefined) {
    await deps.mount.held(existing.contentHash);
  }
  return { status: 204 };
}

/** The mount's base for a new file it sent empty: no version at all. */
const NO_VERSION = "";

/**
 * An empty file sent for a new name that no entity can be made of: bytes
 * that are no image, or a document its type cannot read. A client that
 * creates a file before it writes it goes on to send the rest, and that save
 * creates the entity. Until then nothing is stored, and no ETag is named.
 */
async function takeEmptyCreate(
  deps: WriteDeps,
  request: SaveRequest,
  placement: Pick<BaseEntity, "entityType" | "id">,
): Promise<WriteOutcome> {
  const refused = await refusal(
    deps,
    request.grant,
    "create",
    {
      ...placement,
      visibility: await defaultVisibility(
        deps,
        request.grant,
        placement.entityType,
      ),
    },
    ["create"],
  );
  if (refused) return refused;
  // A file somebody else makes under this name meanwhile is a newer one.
  await deps.mount.held(NO_VERSION);
  return { status: 201, awaitsContent: true };
}

async function updateEntityFile(
  deps: WriteDeps,
  request: SaveRequest,
  { entity: existing, file }: Located,
): Promise<WriteOutcome> {
  const { writes } = deps;
  // A create over a taken name, or a save over another version than the
  // one it names, loses: refused, or kept as a conflict when asked.
  const loses =
    request.onlyIfAbsent === true || !matches(request.ifMatch, file.etag);
  if (loses && !request.keepAsConflict) {
    return request.onlyIfAbsent ? taken() : stale();
  }

  const document = readDocument(writes, request.bytes, existing.entityType);
  if ("status" in document) return document;
  // An edit the type reads to what is already stored changes nothing,
  // whatever version it was based on.
  if (
    readsAsStored(writes, document.parsed, existing) &&
    (document.groups === undefined ||
      sameGroups(document.groups, existing.groups))
  ) {
    await deps.mount.held(existing.contentHash);
    return {
      status: 204,
      etag: await etagIfStoredAsSent(deps, request, document.text),
    };
  }

  const { visibility: _policy, ...metadata } =
    document.parsed.metadata ?? existing.metadata;
  const entity: BaseEntity = {
    ...existing,
    ...document.parsed,
    id: existing.id,
    entityType: existing.entityType,
    content: document.text,
    metadata,
    // A file that names no visibility carries no opinion about it.
    visibility: document.parsed.visibility ?? existing.visibility,
    // Nor one that names no groups about those.
    ...(document.groups && { groups: document.groups }),
  };

  // Every action the save needs: publishing is not permission to edit.
  const refused = await refusal(
    deps,
    request.grant,
    "update",
    entity,
    requiredUpdateActions(existing.entityType, existing, entity, deps.reader),
    { stored: existing, groups: document.groups },
  );
  if (refused) return refused;
  if (opensToAll(document.groups, entity.visibility, existing.groups))
    return publicForGroup();

  if (loses) {
    return keepAsConflict(deps, request, {
      existing,
      // A create over a taken name was based on no version of it.
      base:
        request.onlyIfAbsent || request.ifMatch === null
          ? undefined
          : { hash: request.ifMatch.replace(/^"|"$/g, "") },
      text: document.text,
      declared: document.parsed.visibility,
    });
  }

  // A save that names no version is based on the one this mount last held.
  // Over a newer one it loses, and is kept instead of dropped: a client
  // that sent no version has nowhere to show a refusal, and would retry.
  if (request.ifMatch === null) {
    const base = await deps.mount.base();
    if (base !== undefined && base.hash !== existing.contentHash) {
      return keepAsConflict(deps, request, {
        existing,
        base,
        text: document.text,
        declared: document.parsed.visibility,
      });
    }
  }

  const result = await attemptAsync(() =>
    writes.updateEntity({
      entity,
      options: {
        // Without `If-Match` the last write wins, but only over the version
        // read above: a change made meanwhile is never silently replaced.
        expectedContentHash: existing.contentHash,
        eventContext: eventContext(request.grant),
        // A saved file is a whole document, whatever client sent it.
        contentForm: "document",
      },
    }),
  );
  if (!result.ok) return invalidOrThrow(result.error);
  // A write the store skips because nothing changed is still a save; only a
  // skip over a version that moved on is a conflict.
  if (result.value.skipReason === "content-conflict") return stale();
  if (!result.value.skipped) {
    await audit(writes, request.grant, "update", "allowed", entity);
  }
  const saved = await deps.tree.entityAt(request.segments);
  if (saved) await deps.mount.held(saved.entity.contentHash);
  return {
    status: 204,
    etag: saved?.entity.content === document.text ? saved.file.etag : undefined,
  };
}

/** Whether a document reads to the entity that is already stored. */
function readsAsStored(
  writes: DavWrites,
  parsed: Partial<BaseEntity>,
  existing: BaseEntity,
): boolean {
  const stored = attempt(() =>
    writes.deserializeEntity(existing.content, existing.entityType),
  );
  return (
    stored.ok &&
    (parsed.visibility ?? existing.visibility) === existing.visibility &&
    Bun.deepEquals(parsed, stored.value)
  );
}

/**
 * Hand a save that lost to whoever keeps conflicts, and answer it as saved.
 * The same losing save again is answered the same way and kept once, also
 * after its conflict was resolved, until the mount reads the file again.
 */
async function keepAsConflict(
  deps: WriteDeps,
  request: SaveRequest,
  lost: {
    existing: BaseEntity;
    /** The version the save was made over; none for a create. */
    base: MountBase | undefined;
    text: string;
    declared: ContentVisibility | undefined;
  },
): Promise<WriteOutcome> {
  const { existing, base, text, declared } = lost;
  const edit = computeContentHash(text);
  if (base?.conflictEdit === edit) {
    return { status: 204, conflictId: base.conflictId };
  }
  const conflictId = await deps.recordConflict({
    entityType: existing.entityType,
    entityId: existing.id,
    origin: "drive",
    actor: request.grant.principal.userId,
    ...(base !== undefined && { base: base.hash }),
    current: existing.contentHash,
    text,
    targetVisibility: existing.visibility,
    ...(declared !== undefined &&
      declared !== existing.visibility && { declaredVisibility: declared }),
  });
  // Nothing holds a conflict: refusing is the only way not to lose the edit.
  if (conflictId === undefined) return stale();
  await deps.mount.conflictKept(edit, conflictId);
  return { status: 204, conflictId };
}

async function createEntityFile(
  deps: WriteDeps,
  request: SaveRequest,
  extension: string,
): Promise<WriteOutcome> {
  const { writes, tree } = deps;
  const { segments } = request;
  if (!(await parentExists(deps, request))) return noFolder();
  const placement = tree.placementAt(segments, extension);
  if (!placement) return forbidden("No entry can be stored at this path");

  const document = readDocument(writes, request.bytes, placement.entityType);
  if ("status" in document) {
    return request.sentWhole !== true && isUnwritten(request.bytes)
      ? takeEmptyCreate(deps, request, placement)
      : document;
  }

  const { visibility: _policy, ...metadata } = document.parsed.metadata ?? {};
  const visibility =
    document.parsed.visibility ??
    (await defaultVisibility(deps, request.grant, placement.entityType));
  const entity = {
    ...document.parsed,
    id: placement.id,
    entityType: placement.entityType,
    content: document.text,
    metadata,
    visibility,
    ...(document.groups && { groups: document.groups }),
  };

  const startsPublished =
    getPublishBoundaryState(
      placement.entityType,
      undefined,
      metadata["status"],
      deps.reader,
    ) !== "non-publish" ||
    makesPublic(placement.entityType, undefined, entity, deps.reader);
  const refused = await refusal(
    deps,
    request.grant,
    "create",
    entity,
    startsPublished ? ["create", "publish"] : ["create"],
    { groups: document.groups },
  );
  if (refused) return refused;
  if (opensToAll(document.groups, visibility)) return publicForGroup();

  const result = await attemptAsync(() =>
    writes.createEntity({
      entity,
      options: {
        // Only if still absent: an id another entity holds, visible to this
        // person or not, is never overwritten by a create.
        conditionalWrite: { expectedRevision: null },
        eventContext: eventContext(request.grant),
        // A saved file is a whole document, whatever client sent it.
        contentForm: "document",
      },
    }),
  );
  if (!result.ok) return createFailure(result.error);
  await audit(writes, request.grant, "create", "allowed", entity);
  return {
    status: 201,
    etag: await etagIfStoredAsSent(deps, request, document.text),
  };
}

/** What the bytes of a file are, as the entity that holds them records it. */
type Described =
  { metadata: Record<string, unknown> } | { status: 422; message: string };

/** A kind of file the brain stores by its bytes: images, PDFs and EPUBs. */
interface BytesFiles {
  entityType: string;
  /** What a person calls one, in a refusal. */
  noun: string;
  /** Said when a file of this kind is saved outside its type's folder. */
  wrongFolder: string;
  /**
   * What the entity records of these bytes besides their size, over what it
   * recorded before; a refusal when they are not a file of this kind.
   */
  describe(file: {
    bytes: Uint8Array;
    digest: string;
    extension: string;
    name: string;
    existing: Record<string, unknown> | undefined;
  }): Promise<Described>;
}

const IMAGE_FILES: BytesFiles = {
  entityType: IMAGE_TYPE,
  noun: "image",
  wrongFolder: "An image can only be stored in the image folder",
  describe: async ({ bytes, digest, extension, existing }) => {
    const described = await describeImage(bytesImageReader(bytes));
    if (!described) {
      return {
        status: 422,
        message: "The file is not a PNG, JPEG, GIF or WebP image",
      };
    }
    // The extension is part of the entity's place: bytes of another format
    // would be stored under another name than the one just written.
    const stored = getExtensionForFormat(described.format);
    if (stored !== extension) {
      return {
        status: 422,
        message: `These bytes are stored as ${stored}; save the image under that extension`,
      };
    }
    // A copy of a file an earlier export mirrored for an image still awaiting
    // its bytes holds the placeholder it once carried, never its bytes.
    const status = existing?.["status"];
    if (
      typeof status === "string" &&
      isLegacyPendingImageBytes(digest, status)
    ) {
      return {
        status: 422,
        message:
          "These bytes are the old pending placeholder, not this image's bytes",
      };
    }
    return { metadata: { ...existing, ...described } };
  },
};

const DOCUMENT_FILES: BytesFiles = {
  entityType: DOCUMENT_TYPE,
  noun: "document",
  wrongFolder: "A PDF or an EPUB can only be stored in the document folder",
  describe: async ({ bytes, digest, extension, name, existing }) => {
    // The bytes say what the file is; an unreadable EPUB says why.
    let described;
    try {
      described = describeDocumentBytes(bytes);
    } catch (error) {
      return { status: 422, message: getErrorMessage(error) };
    }
    // The file is served back under its format's extension: one saved under
    // the other's would be stored under another name than the one written.
    const stored = getExtensionForDocumentMediaType(described.mimeType);
    if (stored !== extension) {
      return {
        status: 422,
        message: `These bytes are stored as ${stored}; save the document under that extension`,
      };
    }
    // What pending documents once carried in place of their bytes.
    if (isLegacyPendingDocumentBytes(digest)) {
      return {
        status: 422,
        message:
          "These bytes are the old pending placeholder, not a document's bytes",
      };
    }
    // The pages or sections of the bytes before are not these bytes'.
    // And it has its bytes now: it is not waiting for them, nor failed.
    const {
      pageCount: _pages,
      sectionCount: _sections,
      status: _status,
      processingJobId: _job,
      processingError: _error,
      ...kept
    } = existing ?? {};
    return {
      metadata: {
        // A new one is a file a person put there, as an upload is.
        ...(existing
          ? kept
          : { filename: name, attachmentType: "uploaded", origin: "uploaded" }),
        ...described,
      },
    };
  },
};

/**
 * Save a file the brain stores by its bytes as the entity its path names:
 * its type's folder only, the bytes checked for what they are, the action
 * policy asked before any are stored, and over the version it was based on.
 */
async function saveBytesFile(
  deps: WriteDeps,
  request: SaveRequest,
  extension: string,
  files: BytesFiles,
): Promise<WriteOutcome> {
  const { writes, tree } = deps;
  const { segments, bytes, grant } = request;
  const located = await tree.entityAt(segments);
  if (!located && !(await parentExists(deps, request))) return noFolder();
  const placement = located
    ? { entityType: located.entity.entityType, id: located.entity.id }
    : tree.placementAt(segments, extension);
  if (placement?.entityType !== files.entityType) {
    return forbidden(files.wrongFolder);
  }
  if (bytes.byteLength > writes.maxAssetBytes) return tooLarge();
  if (located && request.onlyIfAbsent) return taken();
  if (located && !matches(request.ifMatch, located.file.etag)) return stale();
  if (request.sentWhole !== true && bytes.byteLength === 0) {
    return located
      ? takeEmptySave(deps, request, located)
      : takeEmptyCreate(deps, request, placement);
  }

  const described = await files.describe({
    bytes,
    digest: createHash("sha256").update(bytes).digest("hex"),
    extension,
    name: segments[segments.length - 1] ?? "",
    existing: located?.entity.metadata,
  });
  if ("status" in described) return described;

  const operation = located ? "update" : "create";
  const target = {
    id: placement.id,
    entityType: files.entityType,
    visibility:
      located?.entity.visibility ??
      (await defaultVisibility(deps, grant, files.entityType)),
  };
  const refused = await refusal(
    deps,
    grant,
    operation,
    target,
    !located && makesPublic(files.entityType, undefined, target, deps.reader)
      ? ["create", "publish"]
      : [operation],
  );
  if (refused) return refused;

  // A save that names no version is based on the file this mount last
  // held. Over a newer one it is refused: the file stays with the person
  // who sent it, and nothing is kept for the Inbox.
  if (located && request.ifMatch === null) {
    const base = await deps.mount.base();
    if (base !== undefined && base.hash !== located.entity.contentHash) {
      return {
        status: 409,
        message: `The ${files.noun} changed since this drive last read it`,
      };
    }
  }

  const stagedAsset = await writes.stageAsset(bytes, {
    maxBytes: writes.maxAssetBytes,
    expectedSize: bytes.byteLength,
  });
  const fields = {
    content: stagedAsset.ref,
    metadata: { ...described.metadata, sizeBytes: stagedAsset.sizeBytes },
  };
  const options = { eventContext: eventContext(grant) };
  const result = await attemptAsync(
    async (): Promise<WriteOutcome | undefined> => {
      if (located) {
        const updated = await writes.updateEntity({
          entity: { ...located.entity, ...fields },
          stagedAsset,
          options: {
            ...options,
            expectedContentHash: located.entity.contentHash,
          },
        });
        return updated.skipReason === "content-conflict" ? stale() : undefined;
      }
      await writes.createEntity({
        entity: { ...target, ...fields },
        stagedAsset,
        options: { ...options, conditionalWrite: { expectedRevision: null } },
      });
      return undefined;
    },
  );
  const failure = result.ok ? result.value : createFailure(result.error);
  if (failure) {
    // Bytes no entity references are not left behind.
    await writes.discardStagedAsset(stagedAsset);
    return failure;
  }
  await audit(writes, grant, operation, "allowed", target);
  const saved = await tree.entityAt(segments);
  if (saved) await deps.mount.held(saved.entity.contentHash);
  return { status: located ? 204 : 201, etag: saved?.file.etag };
}

/**
 * Rename a note by renaming its file: the same note under the id its new
 * path names. A notes app shows the file's name as the note's, so this is
 * how a person names one. Only notes: every other type's file name is an id
 * other things are built on (a post's address, an image's references).
 */
export async function renameNoteFile(
  deps: WriteDeps,
  request: { from: string[]; to: string[]; grant: AuthAppPasswordGrant },
): Promise<WriteOutcome> {
  const { writes, tree } = deps;
  const located = await tree.entityAt(request.from);
  if (!located) return { status: 404, message: "Not found" };
  const { entity } = located;
  const destination = tree.placementAt(request.to, ".md");
  if (
    entity.entityType !== NOTE_TYPE ||
    destination?.entityType !== NOTE_TYPE
  ) {
    return forbidden("The drive renames notes only, to another note's name");
  }
  if (await tree.entityAt(request.to)) return taken();

  const refused = await refusal(deps, request.grant, "rename", entity, [
    "update",
  ]);
  if (refused) return refused;

  const result = await attemptAsync(() =>
    writes.renameEntity({
      entityType: entity.entityType,
      id: entity.id,
      newId: destination.id,
      options: {
        // Only the version this request found: a note that changed
        // meanwhile keeps its name.
        expectedContentHash: entity.contentHash,
        eventContext: eventContext(request.grant),
      },
    }),
  );
  // A name taken by a note this person may not see is taken all the same.
  if (!result.ok) return createFailure(result.error);
  if (!result.value.renamed) return stale();
  await audit(writes, request.grant, "rename", "allowed", entity);
  return { status: 201 };
}

/** Delete the entity a file is, only while it is still the version read. */
export async function deleteEntityFile(
  deps: WriteDeps,
  request: Omit<SaveRequest, "bytes">,
): Promise<WriteOutcome> {
  if (isOtherBrainPath(request.segments)) {
    return forbidden(OTHER_BRAINS_READ_ONLY);
  }
  const located = await deps.tree.entityAt(request.segments);
  if (!located) return { status: 404, message: "Not found" };
  const { entity, file } = located;
  if (!matches(request.ifMatch, file.etag)) return stale();

  const refused = await refusal(deps, request.grant, "delete", entity, [
    "delete",
  ]);
  if (refused) return refused;

  // A delete that names no version removes the one this mount last held.
  // A newer one stays: a delete carries no text to keep, and 409 is the
  // answer a client does not retry.
  if (request.ifMatch === null) {
    const base = await deps.mount.base();
    if (base !== undefined && base.hash !== entity.contentHash) {
      return {
        status: 409,
        message: "The file changed since this drive last read it",
      };
    }
  }

  const deleted = await deps.writes.deleteEntity({
    entityType: entity.entityType,
    id: entity.id,
    options: {
      expectedContentHash: entity.contentHash,
      eventContext: eventContext(request.grant),
    },
  });
  if (!deleted) return stale();
  await deps.mount.forget();
  await audit(deps.writes, request.grant, "delete", "allowed", entity);
  return { status: 204 };
}

/**
 * Whether a file names a group for an entry it makes, or leaves, public: read
 * so, it would open to everyone what is meant for a few. Taking an entry
 * public that its groups had is a change of readers like any other.
 */
function opensToAll(
  groups: readonly string[] | undefined,
  visibility: ContentVisibility,
  stored?: readonly string[],
): boolean {
  return (
    visibility === "public" &&
    groups !== undefined &&
    groups.length > 0 &&
    !sameGroups(groups, stored)
  );
}

const publicForGroup = (): WriteOutcome => ({
  status: 422,
  message:
    "A public entry is not kept for groups. Set visibility to restricted, or remove the groups",
});

/** The uploaded bytes as the document its type reads, or why they are not one. */
function readDocument(
  writes: DavWrites,
  bytes: Uint8Array,
  entityType: string,
):
  | {
      text: string;
      parsed: Partial<BaseEntity>;
      /** The people groups its header names; none when it does not say. */
      groups: string[] | undefined;
    }
  | WriteOutcome {
  const text = decodeUtf8(bytes);
  if (text === undefined) {
    return { status: 422, message: "The file is not UTF-8 text" };
  }
  const parsed = attempt(() => ({
    parsed: writes.deserializeEntity(text, entityType),
    groups: extractGroupsFromMarkdown(text),
  }));
  // Whatever stops the type from reading the document — a schema it fails or
  // frontmatter that is not YAML — is the file's fault, and says so.
  return parsed.ok
    ? { text, ...parsed.value }
    : {
        status: 422,
        message: getErrorMessage(parsed.error, "The file cannot be read"),
      };
}

/**
 * Who reads a new file that names no visibility: everyone, from someone who
 * may publish its type, and otherwise everyone invited in.
 */
async function defaultVisibility(
  { writes, reader, memberGroupNames }: WriteDeps,
  grant: AuthAppPasswordGrant,
  entityType: string,
): Promise<ContentVisibility> {
  const level = grant.principal.permissionLevel;
  if (
    !makesPublic(entityType, undefined, {}, reader) ||
    !canWriteVisibility(level, "shared")
  )
    return "public";
  const groups = await memberGroupNames();
  return attempt(() =>
    writes.permissions.assertEntityActionAllowed(entityType, "publish", {
      userPermissionLevel: level,
      groups,
    }),
  ).ok
    ? "public"
    : "shared";
}

/**
 * Why this person may not make the change, recorded, or nothing. A record
 * their role does not read is on their drive because it is kept for their
 * group: they edit its text, saved over `document.stored`, and leave its
 * readers as they are. Creating, deleting, renaming and replacing a file's
 * bytes stay with whoever may write at its level. The groups a document names
 * are an Admin's to change, on any record.
 */
async function refusal(
  deps: WriteDeps,
  grant: AuthAppPasswordGrant,
  operation: Operation,
  entity: Pick<BaseEntity, "id" | "entityType" | "visibility">,
  actions: Array<"create" | "update" | "delete" | "publish">,
  document?: { stored?: BaseEntity; groups: string[] | undefined },
): Promise<WriteOutcome | undefined> {
  const level = grant.principal.permissionLevel;
  const edited = document?.stored;
  const groups = await deps.memberGroupNames();
  const [denied] = actions.flatMap((action) => {
    const allowed = attempt(() =>
      deps.writes.permissions.assertEntityActionAllowed(
        entity.entityType,
        action,
        { userPermissionLevel: level, groups },
      ),
    );
    return allowed.ok ? [] : [{ action, error: allowed.error }];
  });
  if (denied) {
    await audit(
      deps.writes,
      grant,
      operation,
      "denied",
      entity,
      "entity-action-policy",
    );
    return forbidden(
      denied.action === "publish" &&
        (operation === "create" || edited !== undefined) &&
        makesPublic(entity.entityType, edited, entity, deps.reader)
        ? makingPublicRefusal(entity.entityType, denied.error)
        : getErrorMessage(denied.error, "Not allowed"),
    );
  }
  if (!canWriteGroups(level, document?.stored?.groups, document?.groups)) {
    await audit(
      deps.writes,
      grant,
      operation,
      "denied",
      entity,
      "visibility-policy",
    );
    return forbidden("Only an Admin changes the groups an entry is kept for");
  }
  const current = edited ?? entity;
  const viaGroup =
    operation !== "create" && !canWriteVisibility(level, current.visibility);
  const writable = viaGroup
    ? edited?.visibility === entity.visibility &&
      (await deps.keptForGroup(entity))
    : canWriteVisibility(level, entity.visibility);
  if (!writable) {
    await audit(
      deps.writes,
      grant,
      operation,
      "denied",
      entity,
      "visibility-policy",
    );
    return forbidden(
      viaGroup
        ? "This is kept for a group: its members edit its text here, and nothing else"
        : `Cannot set visibility to "${entity.visibility}" at ${level} permission`,
    );
  }
  return undefined;
}

function audit(
  writes: DavWrites,
  grant: AuthAppPasswordGrant,
  operation: Operation,
  outcome: "allowed" | "denied",
  entity: Pick<BaseEntity, "id" | "entityType">,
  reason?: string,
): Promise<void> {
  return writes.recordAudit({
    actorUserId: grant.principal.userId,
    action: `${INTERFACE_TYPE}.entity.${operation}.${outcome}`,
    targetType: "entity",
    targetId: entity.id,
    metadata: {
      entityType: entity.entityType,
      interfaceType: INTERFACE_TYPE,
      outcome,
      ...(reason ? { reason } : {}),
    },
  });
}

/**
 * The brain stores its own serialization. An ETag is named only for bytes
 * the client already holds; otherwise it reads the file again.
 */
async function etagIfStoredAsSent(
  deps: WriteDeps,
  request: SaveRequest,
  text: string,
): Promise<string | undefined> {
  const saved = await deps.tree.entityAt(request.segments);
  return saved?.entity.content === text ? saved.file.etag : undefined;
}

function eventContext(grant: AuthAppPasswordGrant): {
  actor: { kind: "user"; userId: string };
  interfaceType: string;
} {
  return {
    actor: { kind: "user", userId: grant.principal.userId },
    interfaceType: INTERFACE_TYPE,
  };
}

/** Whether an `If-Match` header, when sent, names the current version. */
function matches(ifMatch: string | null, etag: string): boolean {
  return ifMatch === null || ifMatch === "*" || ifMatch === etag;
}

function parentExists(deps: WriteDeps, request: SaveRequest): Promise<boolean> {
  return deps.folderExists(request.segments.slice(0, -1));
}

function noFolder(): WriteOutcome {
  return { status: 409, message: "The folder does not exist" };
}

function tooLarge(): WriteOutcome {
  return { status: 413, message: "The file is larger than the drive accepts" };
}

function taken(): WriteOutcome {
  return { status: 412, message: "An entry already exists at this path" };
}

/** Why a create failed: the id is taken, or the entity is invalid. */
function createFailure(error: unknown): WriteOutcome {
  // The packed plugin and the runtime can carry separate class copies:
  // match the error's stable name, not its constructor.
  return error instanceof Error && error.name === "EntityWriteConflictError"
    ? taken()
    : invalidOrThrow(error);
}

function forbidden(message: string): WriteOutcome {
  return { status: 403, message };
}

function stale(): WriteOutcome {
  return { status: 412, message: "The file changed since it was opened" };
}

function invalidOrThrow(error: unknown): WriteOutcome {
  // A public entry the file would take off the site, which a drive cannot ask.
  const refused = staysHereRefusalIn(error);
  if (refused) return { status: 422, message: refused.publicMessage };
  if (isEntityValidationError(error)) {
    return {
      status: 422,
      message: getErrorMessage(error, "The file cannot be saved"),
    };
  }
  throw error;
}

function decodeUtf8(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Not text: the caller answers that the file cannot be an entity.
    return undefined;
  }
}

type Attempt<T> = { ok: true; value: T } | { ok: false; error: unknown };

function attempt<T>(run: () => T): Attempt<T> {
  try {
    return { ok: true, value: run() };
  } catch (error) {
    return { ok: false, error };
  }
}

async function attemptAsync<T>(run: () => Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    return { ok: false, error };
  }
}
