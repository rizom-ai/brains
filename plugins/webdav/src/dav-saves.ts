import type { AuthAppPasswordGrant } from "@brains/contracts";
import {
  contentOfYamlFile,
  extractGroupsFromMarkdown,
  getPublishBoundaryState,
  makesPublic,
  requiredUpdateActions,
  sameGroups,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import type { ContentVisibility } from "@brains/sdk/internal/service-runtime";
import {
  IMAGE_EXTENSIONS,
  DOCUMENT_EXTENSIONS,
  unwrittenFile,
} from "@brains/entity-placement";
import { computeContentHash } from "@brains/utils/hash";
import { getErrorMessage } from "@brains/utils/error";
import { posix } from "path";
import { attempt, attemptAsync } from "./dav-attempt";
import {
  DOCUMENT_FILES,
  IMAGE_FILES,
  IMAGE_TYPE,
  saveBytesFile,
} from "./dav-bytes-saves";
import { isUnwritten, takeEmptyCreate, takeEmptySave } from "./dav-empty-saves";
import type { MountBase } from "./dav-mounts";
import {
  decodeUtf8,
  matches,
  parentExists,
  type Located,
  type SaveRequest,
} from "./dav-save-request";
import { isOtherBrainPath, storesBytes } from "./dav-tree";
import type { DavWrites, WriteDeps } from "./dav-write-deps";
import {
  createFailure,
  forbidden,
  invalidOrThrow,
  noFolder,
  stale,
  taken,
  tooLarge,
  type WriteOutcome,
} from "./dav-write-outcomes";
import {
  audit,
  defaultVisibility,
  eventContext,
  opensToAll,
  publicForGroup,
  refusal,
} from "./dav-write-permission";

/** Notes sit at the drive's root, each file named by its id. */
const NOTE_TYPE = "note";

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
  // whatever version it was based on. One with text the type reads past is
  // an edit all the same, and the write refuses it.
  if (
    readsAsStored(writes, document.parsed, existing) &&
    writes.unkeptText(document.text, existing.content, existing.entityType)
      .length === 0 &&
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
          : { state: "based", hash: request.ifMatch.replace(/^"|"$/g, "") },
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
  if (base?.state === "conflict" && base.edit === edit) {
    return { status: 204, conflictId: base.conflictId };
  }
  const conflictId = await deps.recordConflict({
    entityType: existing.entityType,
    entityId: existing.id,
    origin: "drive",
    actor: request.grant.principal.userId,
    ...(base?.hash !== undefined && { base: base.hash }),
    current: existing.contentHash,
    text,
    targetVisibility: existing.visibility,
    ...(declared !== undefined &&
      declared !== existing.visibility && { declaredVisibility: declared }),
  });
  // Nothing holds a conflict: refusing is the only way not to lose the edit.
  if (conflictId === undefined) return stale();
  await deps.mount.conflictKept(base, { edit, conflictId });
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
  const saved = await tree.entityAt(segments);
  // The mount's next save or delete is over the version it made here.
  if (saved) await deps.mount.held(saved.entity.contentHash);
  return {
    status: 201,
    etag: saved?.entity.content === document.text ? saved.file.etag : undefined,
  };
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
