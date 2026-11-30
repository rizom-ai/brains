import { readEpubSections } from "../epub";
import { DOCUMENT_ASSET_MAX_BYTES } from "./document-asset";
import {
  UNSUPPORTED_DOCUMENT_REASON,
  documentFormatOfBytes,
} from "./document-format";
import { readPdfPages } from "./pdf-markdown";

/** How far a document is read: its pages, or an EPUB's sections. */
export const DOCUMENT_READ_MAX_PARTS = 200;

/**
 * A document's text as read from its file: what was read, and how much of
 * the file that is. A file with no text layer, such as a scanned PDF, reads
 * as "no-text": that is a result, not a failure.
 */
export type DocumentText =
  | {
      readonly status: "read";
      readonly text: string;
      readonly unit: "page" | "section";
      /** The parts read: every one, or the limit. */
      readonly read: number;
      readonly total: number;
    }
  | {
      readonly status: "no-text";
      readonly unit: "page" | "section";
      readonly total: number;
    };

/**
 * Read a PDF's or an EPUB's text, up to `maxParts` pages or sections,
 * stopping at the limit rather than refusing the file. Throws, saying why,
 * for bytes that are neither or too large to keep.
 */
export async function readDocumentText(
  bytes: Uint8Array,
  options: { readonly maxParts?: number; readonly maxBytes?: number } = {},
): Promise<DocumentText> {
  const maxBytes = options.maxBytes ?? DOCUMENT_ASSET_MAX_BYTES;
  if (bytes.byteLength > maxBytes) {
    throw new Error(
      `The file is too large to read (${bytes.byteLength} bytes; max ${maxBytes})`,
    );
  }
  const maxParts = options.maxParts ?? DOCUMENT_READ_MAX_PARTS;
  const format = documentFormatOfBytes(bytes);
  if (format === undefined) throw new Error(UNSUPPORTED_DOCUMENT_REASON);
  const { parts, total, unit } = await readParts(bytes, format, maxParts);
  const text = parts
    .filter((part) => part.length > 0)
    .join("\n\n")
    .trim();
  return text === ""
    ? { status: "no-text", unit, total }
    : { status: "read", text, unit, read: parts.length, total };
}

/** A file's pages or sections as text, the first `maxParts` of them. */
async function readParts(
  bytes: Uint8Array,
  format: "application/pdf" | "application/epub+zip",
  maxParts: number,
): Promise<{
  parts: readonly string[];
  total: number;
  unit: "page" | "section";
}> {
  if (format === "application/pdf") {
    const { pages, total } = await readPdfPages(bytes, { maxPages: maxParts });
    return { parts: pages, total, unit: "page" };
  }
  const { sections, total } = readEpubSections(bytes, {
    maxSections: maxParts,
  });
  return { parts: sections, total, unit: "section" };
}
