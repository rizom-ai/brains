import { sha256Hex } from "@brains/utils/hash";
import { slugify } from "@brains/utils/string-utils";
import type { DocumentMetadata } from "../schemas/document";

const DOCUMENT_ID_MAX_LENGTH = 80;
const shortHash = (value: string): string => sha256Hex(value).slice(0, 10);

export function normalizeDocumentId(base: string): string {
  const slug =
    slugify(base.replace(/[/:]+/g, " ")) || `document-${shortHash(base)}`;
  if (slug.length <= DOCUMENT_ID_MAX_LENGTH) return slug;
  const suffix = `-${shortHash(base)}`;
  const prefix = slug
    .slice(0, DOCUMENT_ID_MAX_LENGTH - suffix.length)
    .replace(/-+$/g, "");
  return `${prefix}${suffix}`;
}

/** Shared by explicit cleanup and render-time retirement. Before the marker,
 * only the exact content-key id proves the renderer chose this name. */
export function retirableRender(
  id: string,
  metadata: DocumentMetadata,
): boolean {
  return (
    metadata.origin === "rendered" &&
    metadata.status === "draft" &&
    !metadata.sourceUploadId &&
    !metadata.superseded &&
    metadata.descriptionSource !== "owner" &&
    !!metadata.dedupKey &&
    (metadata.versionedRender ?? id === normalizeDocumentId(metadata.dedupKey))
  );
}
