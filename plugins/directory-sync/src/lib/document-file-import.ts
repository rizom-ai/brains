import {
  documentFormatOfBytes,
  documentFormatOfExtension,
  documentOrigin,
  isLegacyPendingDocumentBytes,
} from "@brains/document";
import { extname } from "path";
import { contentVisibilitySchema } from "@brains/sdk/internal/presentation";
import {
  type BaseEntity,
  entityGroupsSchema,
  readFromBrains,
  sameBrains,
  sameGroups,
} from "@brains/sdk/internal/entity-runtime";
import {
  assetRefSchema,
  type ServiceEntityMirrorClient,
} from "@brains/sdk/internal/service-runtime";
import type { ImportResult, RawEntity } from "../types";
import { statAdmittedFile } from "./admitted-file";
import { documentSidecarHash } from "./document-file-utils";
import {
  fileDigest,
  storedBytesDigest,
  type FileOperations,
} from "./file-operations";
import {
  assertNotPublicForGroups,
  persistImportEntity,
  type ImportPersistenceDeps,
} from "./import-persistence";
import { compareWithBase } from "./sync-base";
import {
  recordImportIssue,
  recordLegacyPlaceholderSkip,
  recordSkippedImport,
} from "./import-result";

/** What importing a document file needs: persistence plus file reads. */
export interface DocumentFileImportDeps extends ImportPersistenceDeps {
  fileOperations: Pick<
    FileOperations,
    "statEntityFile" | "readDocumentSidecar"
  >;
}

type WriteSnapshot = Awaited<
  ReturnType<ServiceEntityMirrorClient["getEntityWriteSnapshot"]>
>;

/** Enough of a file's start to tell a PDF or an EPUB from its bytes. */
const SIGNATURE_BYTES = 64;

/**
 * Import a PDF or EPUB file of an asset-backed document type without ever holding it
 * whole: its digest is streamed and its bytes staged from a file stream. Its
 * sidecar is the document's metadata; the file's size is recorded beside it.
 * A file holding the stored bytes keeps them, so only a changed sidecar is
 * written, and an unchanged pair is skipped in place.
 */
export async function importDocumentFile(
  deps: DocumentFileImportDeps,
  filePath: string,
  admission: { entityType: string; id: string },
  snapshot: WriteSnapshot,
  result: ImportResult,
): Promise<void> {
  const file = await statAdmittedFile(
    deps.fileOperations,
    filePath,
    deps.maxAssetImportBytes,
    admission,
  );

  // The bytes must be the format the file's name says: the document is
  // stored, and written back, under that format's extension.
  const named = documentFormatOfExtension(extname(file.fullPath));
  const head = new Uint8Array(
    await Bun.file(file.fullPath).slice(0, SIGNATURE_BYTES).arrayBuffer(),
  );
  if (named === undefined || documentFormatOfBytes(head) !== named) {
    recordSkippedImport(result);
    recordImportIssue(
      result,
      filePath,
      named === "application/epub+zip"
        ? "Skipped: the file is not an EPUB."
        : "Skipped: the file is not a PDF.",
    );
    return;
  }

  const digest = await fileDigest(file.fullPath);
  if (isLegacyPendingDocumentBytes(digest)) {
    recordLegacyPlaceholderSkip(result, filePath);
    return;
  }

  const stated = await deps.fileOperations.readDocumentSidecar(
    file.fullPath,
    filePath,
  );
  const {
    visibility: declared,
    groups: declaredGroups,
    fromBrains: declaredBrains,
    ...sidecar
  } = stated;
  // Policy belongs to the record, never to its editable metadata. Validate
  // before staging any bytes, including on a rebuild with no existing row.
  const visibility = contentVisibilitySchema.optional().parse(declared);
  const groups = entityGroupsSchema.optional().parse(declaredGroups);
  const existing = snapshot?.entity;
  // A sidecar that names no brain clears them; a document without one says
  // nothing of them.
  const fromBrains =
    Object.keys(stated).length > 0
      ? readFromBrains(declaredBrains)
      : (existing?.fromBrains ?? []);
  assertNotPublicForGroups(
    groups,
    visibility ?? existing?.visibility ?? "public",
  );
  const storedDigest =
    existing === undefined ? undefined : storedBytesDigest(existing.content);
  const sameBytes = storedDigest !== undefined && storedDigest === digest;
  if (
    sameBytes &&
    existing &&
    (visibility === undefined || visibility === existing.visibility) &&
    (groups === undefined || sameGroups(groups, existing.groups)) &&
    sameBrains(fromBrains, existing.fromBrains) &&
    sameMetadata(existing.metadata, sidecar)
  ) {
    // The two agree: that is their base, whatever was recorded before.
    await deps.conflicts?.base.set(
      existing.entityType,
      existing.id,
      existing.contentHash,
      documentSidecarHash(existing),
    );
    recordSkippedImport(result);
    return;
  }

  // A sidecar nobody changed, or that both did, says what the document was:
  // the stored one stands and the sidecar is written back. New bytes beside
  // it are taken all the same, since nothing else holds them.
  const settled =
    existing &&
    (await settleSidecar(
      deps,
      {
        existing,
        sidecar: documentSidecarHash({
          metadata: sidecar,
          visibility: visibility ?? "public",
          groups,
          fromBrains,
        }),
        filePath,
      },
      result,
    ));
  if (settled && sameBytes) {
    await deps.restoreEntityFile?.(existing);
    await deps.conflicts?.base.set(
      existing.entityType,
      existing.id,
      existing.contentHash,
      documentSidecarHash(existing),
    );
    recordSkippedImport(result);
    return;
  }

  // The stored asset already holds these bytes: only the metadata changes.
  const kept =
    sameBytes && assetRefSchema.safeParse(existing?.content).success
      ? existing?.content
      : undefined;
  const stagedAsset = kept
    ? undefined
    : await deps.entityService.stageAsset(Bun.file(file.fullPath).stream(), {
        maxBytes: deps.maxAssetImportBytes,
        expectedSize: file.sizeBytes,
      });
  const content = stagedAsset?.ref ?? kept ?? "";
  const stands = settled ? existing : undefined;
  const metadata = {
    ...(stands?.metadata ?? sidecar),
    sizeBytes: file.sizeBytes,
  };
  const rawEntity: RawEntity = {
    entityType: file.entityType,
    id: file.id,
    content,
    metadata,
    created: file.created,
    updated: file.updated,
  };
  await persistImportEntity(
    deps,
    rawEntity,
    {
      entityType: file.entityType,
      id: file.id,
      content,
      metadata,
      ...(stands
        ? {
            visibility: stands.visibility,
            ...(stands.groups && { groups: stands.groups }),
            fromBrains: stands.fromBrains ?? [],
          }
        : {
            ...(visibility && { visibility }),
            ...(groups && { groups }),
            fromBrains,
          }),
    },
    filePath,
    result,
    snapshot,
    stagedAsset,
    { file: "document", ...(stands && { writeBack: true }) },
  );
}

/**
 * Whether the stored document stands over its sidecar, against what the two
 * last agreed on, as a text file is settled against its base. Where neither
 * was recorded, or only the sidecar changed, the sidecar is an edit.
 */
async function settleSidecar(
  deps: DocumentFileImportDeps,
  edit: {
    existing: BaseEntity;
    /** `documentSidecarHash` of the sidecar on disk. */
    sidecar: string;
    filePath: string;
  },
  result: ImportResult,
): Promise<boolean> {
  const { existing, sidecar, filePath } = edit;
  const verdict = compareWithBase({
    base: await deps.conflicts?.base.fileBytes(
      existing.entityType,
      existing.id,
    ),
    fileHash: sidecar,
    entityHash: documentSidecarHash(existing),
  });
  // The sidecar says what is stored: there is nothing to settle.
  if (verdict === "import" || sidecar === documentSidecarHash(existing))
    return false;
  // Its text is no entry's, so one that loses is not kept for the Inbox.
  if (verdict === "conflict")
    recordImportIssue(
      result,
      filePath,
      "The document's details changed in the brain too, so those in the file were not imported. The file now holds the brain's.",
    );
  return true;
}

/**
 * The stored metadata against the sidecar's, the recorded size aside. A
 * document stored before origins were declared has the origin its fields
 * imply, so it is not imported again for a field its file never changed.
 */
function sameMetadata(
  stored: Record<string, unknown>,
  sidecar: Record<string, unknown>,
): boolean {
  const { sizeBytes: _size, ...rest } = stored;
  return Bun.deepEquals({ ...rest, origin: documentOrigin(rest) }, sidecar);
}
