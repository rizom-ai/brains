import type { DocumentMimeType } from "./schemas/document";
import { readEpub } from "./epub";
import {
  UNSUPPORTED_DOCUMENT_REASON,
  documentFormatOfBytes,
} from "./lib/document-format";
import { countPdfPages } from "./lib/document-utils";

/** A file's format and the count its format has, read from its bytes. */
export interface DocumentBytesDescription {
  mimeType: DocumentMimeType;
  pageCount?: number;
  sectionCount?: number;
}

/**
 * What a file is, from its bytes: a PDF with its pages, or an EPUB with the
 * sections of its spine. Throws with the reason when it is neither, or is an
 * EPUB a reader could not open; a count the file does not state is left out.
 */
export function describeDocumentBytes(
  bytes: Uint8Array,
): DocumentBytesDescription {
  const mimeType = documentFormatOfBytes(bytes);
  if (mimeType === undefined) throw new Error(UNSUPPORTED_DOCUMENT_REASON);
  if (mimeType === "application/epub+zip") {
    return { mimeType, sectionCount: readEpub(bytes).sectionCount };
  }
  // Zero is "unknown", not an empty document.
  const pageCount = countPdfPages(bytes);
  return { mimeType, ...(pageCount > 0 && { pageCount }) };
}

export {
  DOCUMENT_READ_MAX_PARTS,
  readDocumentText,
  type DocumentText,
} from "./lib/document-text";
