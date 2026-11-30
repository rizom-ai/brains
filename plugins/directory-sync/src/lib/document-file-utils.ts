import { documentFormatOfExtension } from "@brains/document";
import { DOCUMENT_EXTENSIONS } from "@brains/entity-placement";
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

/** The media type a document file's extension names; a PDF's by default. */
export function getDocumentMimeTypeForExtension(ext: string): string {
  return documentFormatOfExtension(ext) ?? "application/pdf";
}
