import {
  formatContentDispositionHeader,
  type ContentDispositionType,
} from "./content-disposition";

export interface UserContentResponseInput {
  /** The media type recorded for the bytes; never trusted to be inert. */
  mediaType: string;
  filename: string;
  sizeBytes: number;
  /** What the caller asked for; granted only for a type shown as inert. */
  disposition: ContentDispositionType;
}

const PLAIN_TEXT = "text/plain; charset=utf-8";
const OPAQUE_BYTES = "application/octet-stream";
/** No scripts, no origin and no subresources, should a browser render it. */
const SANDBOX = "sandbox; default-src 'none'";

/** Text is shown as plain text, whatever kind of text it was recorded as. */
const TEXT_TYPES: ReadonlySet<string> = new Set([
  "text/plain",
  "text/markdown",
  "text/x-markdown",
]);
/** Types a browser displays without running anything in them. */
const INERT_BINARY_TYPES: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "application/pdf",
  "video/mp4",
]);

/**
 * The headers for answering with bytes a user supplied, on the brain's own
 * origin, where a page would run with its reader's session. The type is never
 * sniffed; text is shown as plain text and raster images, PDFs and MP4s as
 * themselves; anything else, HTML, SVG and XML included, is a download of
 * opaque bytes. A browser's own viewers for PDF and video do not work
 * sandboxed, so only what could be read as a document is.
 */
export function userContentResponseHeaders(
  input: UserContentResponseInput,
): Headers {
  const recorded = input.mediaType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  const isText = TEXT_TYPES.has(recorded);
  const isInert = isText || INERT_BINARY_TYPES.has(recorded);
  const headers = new Headers({
    "Content-Type": isText ? PLAIN_TEXT : isInert ? recorded : OPAQUE_BYTES,
    "Content-Length": String(input.sizeBytes),
    "Content-Disposition": formatContentDispositionHeader({
      disposition: isInert ? input.disposition : "attachment",
      filename: input.filename,
    }),
    "X-Content-Type-Options": "nosniff",
  });
  if (isText || !isInert) headers.set("Content-Security-Policy", SANDBOX);
  return headers;
}
