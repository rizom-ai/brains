import { distinctBrains } from "@brains/contracts";
import { documentFormatOfExtension, documentOrigin } from "@brains/document";
import { DOCUMENT_EXTENSIONS } from "@brains/entity-placement";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { computeContentHash, stableJson } from "@brains/utils/hash";
import { extname } from "path";

export { DOCUMENT_EXTENSIONS };
export const DOCUMENT_SIDECAR_SUFFIX: string = ".meta.json";

export function isDocumentFile(filePath: string): boolean {
  const ext = extname(filePath).toLowerCase();
  return DOCUMENT_EXTENSIONS.includes(ext);
}

/**
 * Document metadata that does not survive in the file's bytes (filename,
 * dedupKey, source provenance) is persisted in a sidecar JSON file alongside
 * the file.
 */
export function isDocumentSidecarFile(filePath: string): boolean {
  return filePath.toLowerCase().endsWith(DOCUMENT_SIDECAR_SUFFIX);
}

export function getDocumentSidecarPath(pdfPath: string): string {
  return `${pdfPath}${DOCUMENT_SIDECAR_SUFFIX}`;
}

/**
 * The hash of what a document's sidecar says of it: who may read it and its
 * metadata, whichever way the file writes them. The same for a stored
 * document and for a sidecar read from disk, so that one tells whether the
 * other changed.
 */
export function documentSidecarHash({
  metadata,
  visibility,
  groups,
  fromBrains,
}: Pick<BaseEntity, "metadata" | "visibility"> & {
  groups?: readonly string[] | undefined;
  fromBrains?: readonly string[] | undefined;
}): string {
  // The file's name and its bytes say these two.
  const { mimeType: _type, sizeBytes: _size, ...stated } = metadata;
  return computeContentHash(
    stableJson({
      visibility,
      groups: visibility === "public" ? [] : (groups ?? []),
      fromBrains: distinctBrains(fromBrains ?? []),
      metadata: { ...stated, origin: documentOrigin(stated) },
    }),
  );
}

/** The media type a document file's extension names; a PDF's by default. */
export function getDocumentMimeTypeForExtension(ext: string): string {
  return documentFormatOfExtension(ext) ?? "application/pdf";
}
