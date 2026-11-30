import type { DocumentMimeType } from "../schemas/document";
import { isEpubBytes } from "./epub-signature";

/** What each stored format is called, and the extension its file takes. */
export const DOCUMENT_FORMATS: Record<
  DocumentMimeType,
  { label: string; extension: string }
> = {
  "application/pdf": { label: "PDF", extension: ".pdf" },
  "application/epub+zip": { label: "EPUB", extension: ".epub" },
};

/** The media types a document's file may have. */
export const DOCUMENT_MEDIA_TYPES: readonly DocumentMimeType[] = [
  "application/pdf",
  "application/epub+zip",
];

/** Every PDF starts with this signature, "%PDF-". */
const PDF_SIGNATURE: readonly number[] = [0x25, 0x50, 0x44, 0x46, 0x2d];

export function isPdfBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= PDF_SIGNATURE.length &&
    PDF_SIGNATURE.every((byte, index) => bytes[index] === byte)
  );
}

/** What is accepted, for the reason a file is refused with. */
export const UNSUPPORTED_DOCUMENT_REASON = "The file is not a PDF or an EPUB";

/**
 * The format bytes are in, told from the bytes themselves: a name or a
 * declared media type is not trusted. Undefined when they are neither.
 */
export function documentFormatOfBytes(
  bytes: Uint8Array,
): DocumentMimeType | undefined {
  if (isPdfBytes(bytes)) return "application/pdf";
  if (isEpubBytes(bytes)) return "application/epub+zip";
  return undefined;
}

/** The format a file's extension names, as `.pdf` or `.epub`. */
export function documentFormatOfExtension(
  extension: string,
): DocumentMimeType | undefined {
  return DOCUMENT_MEDIA_TYPES.find(
    (mimeType) =>
      DOCUMENT_FORMATS[mimeType].extension === extension.toLowerCase(),
  );
}
