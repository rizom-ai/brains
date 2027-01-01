import { createHash } from "node:crypto";
import { basename, dirname, extname, join } from "node:path";
import {
  describeImage,
  fileImageReader,
  isLegacyPendingImageBytes,
  tryParseDataUrl,
} from "@brains/image";
import {
  assetRefSchema,
  base64AssetSource,
  getAssetDigest,
  type ServiceEntityMirrorClient,
} from "@brains/sdk/internal/service-runtime";
import type { ImportResult, RawEntity } from "../types";
import { statAdmittedFile } from "./admitted-file";
import { fileDigest, type FileOperations } from "./file-operations";
import { IMAGE_EXTENSIONS } from "./image-file-utils";
import {
  persistImportEntity,
  type ImportPersistenceDeps,
} from "./import-persistence";
import {
  recordedStatus,
  recordImportIssue,
  recordLegacyPlaceholderSkip,
  recordSkippedImport,
} from "./import-result";

/** What importing an image file needs: persistence plus file stats. */
export interface ImageFileImportDeps extends ImportPersistenceDeps {
  fileOperations: Pick<FileOperations, "statEntityFile">;
}

type WriteSnapshot = Awaited<
  ReturnType<ServiceEntityMirrorClient["getEntityWriteSnapshot"]>
>;

/**
 * Import a binary image file of an asset-backed type without ever holding it
 * whole: hash it as a stream, describe it from its header and stage it from a
 * file stream. Unchanged and unsupported files are skipped in place.
 */
export async function importImageFile(
  deps: ImageFileImportDeps,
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

  const storedDigest = storedImageDigest(snapshot?.entity.content);
  if (storedDigest !== undefined) {
    if (storedDigest === (await fileDigest(file.fullPath))) {
      recordSkippedImport(result);
      return;
    }
    // Export writes one file per image; a sibling holding the stored bytes
    // makes this one a stale copy, which must not replace the image.
    const holder = await siblingHolding(
      deps.fileOperations,
      file.fullPath,
      storedDigest,
    );
    if (holder) {
      recordSkippedImport(result);
      recordImportIssue(
        result,
        filePath,
        `Skipped: ${basename(holder)} holds the stored image; ${basename(file.fullPath)} is a stale copy.`,
      );
      return;
    }
  }

  const status = recordedStatus(snapshot?.entity.metadata);
  if (
    status !== undefined &&
    isLegacyPendingImageBytes(await fileDigest(file.fullPath), status)
  ) {
    recordLegacyPlaceholderSkip(result, filePath);
    return;
  }

  const described = await describeImage(fileImageReader(file.fullPath));
  if (!described) {
    recordSkippedImport(result);
    recordImportIssue(
      result,
      filePath,
      extname(file.fullPath).toLowerCase() === ".svg"
        ? "Skipped: images store PNG, JPEG, GIF or WebP only; rasterize this SVG to PNG or WebP to import it."
        : "Skipped: the file is not a PNG, JPEG, GIF or WebP image.",
    );
    return;
  }

  const stagedAsset = await deps.entityService.stageAsset(
    Bun.file(file.fullPath).stream(),
    { maxBytes: deps.maxAssetImportBytes, expectedSize: file.sizeBytes },
  );
  const rawEntity: RawEntity = {
    entityType: file.entityType,
    id: file.id,
    content: stagedAsset.ref,
    created: file.created,
    updated: file.updated,
  };
  await persistImportEntity(
    deps,
    rawEntity,
    {
      entityType: file.entityType,
      id: file.id,
      content: stagedAsset.ref,
      metadata: { ...described, sizeBytes: stagedAsset.sizeBytes },
    },
    filePath,
    result,
    snapshot,
    stagedAsset,
    { file: "image" },
  );
}

/**
 * The digest of the bytes a row stores: its asset reference's, or for a row
 * not yet migrated, its inline data URL's decoded bytes. Matching an inline
 * row leaves it inline for the offline migration instead of rewriting it on
 * import. Undefined when the row stores neither.
 */
function storedImageDigest(content: string | undefined): string | undefined {
  const ref = assetRefSchema.safeParse(content);
  if (ref.success) return getAssetDigest(ref.data);
  const inline = content === undefined ? undefined : tryParseDataUrl(content);
  if (!inline) return undefined;
  const hash = createHash("sha256");
  try {
    for (const slice of base64AssetSource(inline.base64)) hash.update(slice);
  } catch {
    // A malformed inline payload stores no bytes this file could match.
    return undefined;
  }
  return hash.digest("hex");
}

/** Another image file of the same id whose bytes have this digest. */
async function siblingHolding(
  fileOperations: ImageFileImportDeps["fileOperations"],
  fullPath: string,
  digest: string,
): Promise<string | undefined> {
  const stem = join(dirname(fullPath), basename(fullPath, extname(fullPath)));
  const siblings = IMAGE_EXTENSIONS.map(
    (extension) => `${stem}${extension}`,
  ).filter((path) => path !== fullPath);
  const digests = await Promise.all(
    siblings.map((path) =>
      // One that is not there, or is a link, holds nothing.
      fileOperations.statEntityFile(path).then(
        () => fileDigest(path),
        () => undefined,
      ),
    ),
  );
  return siblings.find((_, index) => digests[index] === digest);
}
