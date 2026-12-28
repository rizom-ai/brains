import { createHash } from "node:crypto";
import { isLegacyPendingDocumentBytes } from "@brains/document";
import { describeDocumentBytes } from "@brains/document/files";
import {
  getExtensionForDocumentMediaType,
  getExtensionForFormat,
} from "@brains/entity-placement";
import {
  bytesImageReader,
  describeImage,
  isLegacyPendingImageBytes,
} from "@brains/image";
import { makesPublic } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { attemptAsync } from "./dav-attempt";
import { takeEmptyCreate, takeEmptySave } from "./dav-empty-saves";
import { matches, parentExists, type SaveRequest } from "./dav-save-request";
import type { WriteDeps } from "./dav-write-deps";
import {
  createFailure,
  forbidden,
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
  refusal,
} from "./dav-write-permission";

export const IMAGE_TYPE = "image";

const DOCUMENT_TYPE = "document";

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

export const IMAGE_FILES: BytesFiles = {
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

export const DOCUMENT_FILES: BytesFiles = {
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
export async function saveBytesFile(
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
