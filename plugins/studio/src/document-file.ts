import { EPUB_MEDIA_TYPE, isPdfDataUrl } from "@brains/document";
import {
  readEpub,
  readEpubSections,
  type EpubContentsEntry,
} from "@brains/document/epub";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { createArtifactResponse } from "@brains/sdk/internal/interface-runtime";
import { assetRefSchema } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "./studio-context";

/** A pending render is not a file. Older stored PDFs may lack a MIME type. */
export function storedFormat(document: BaseEntity): "pdf" | "epub" | undefined {
  const { status, mimeType, mediaType } = document.metadata;
  if (status === "pending" || status === "failed") return undefined;
  const mime = mimeType ?? "application/pdf";
  if (mediaType !== undefined && mediaType !== mime) return undefined;
  if (!assetRefSchema.safeParse(document.content).success)
    return mime === "application/pdf" && isPdfDataUrl(document.content)
      ? "pdf"
      : undefined;
  return mime === EPUB_MEDIA_TYPE
    ? "epub"
    : mime === "application/pdf"
      ? "pdf"
      : undefined;
}

/** How a shared or published file reads: a document's PDF or EPUB, or an
 * image's own bytes. Anything else is not a file a reader can open. */
export function readerFileFormat(
  entity: BaseEntity,
): "pdf" | "epub" | "image" | undefined {
  if (entity.entityType === "document") return storedFormat(entity);
  if (entity.entityType !== "image") return undefined;
  return assetRefSchema.safeParse(entity.content).success ||
    /^data:image\//.test(entity.content)
    ? "image"
    : undefined;
}

/** The caller must authorize this exact parent first. Never take a separate
 * asset, filename or media type from the request. */
export async function documentFile(
  context: StudioContext,
  document: BaseEntity,
  download: boolean,
  options?: { sharedRange: string | null },
): Promise<Response | undefined> {
  const entityType = document.entityType === "image" ? "image" : "document";
  const response = await createArtifactResponse(context.entityService, {
    entityType,
    // Don't use a private entity id as the fallback filename.
    id: options ? entityType : document.id,
    entity: document,
    disposition: download ? "attachment" : "inline",
  });
  if (!response) return undefined;
  response.headers.set("Cache-Control", "no-store");
  if (!options) return response;
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  // Keep an SVG's sandbox; only add who may frame the file.
  const policy = response.headers.get("Content-Security-Policy");
  response.headers.set(
    "Content-Security-Policy",
    policy ? `${policy}; frame-ancestors 'self'` : "frame-ancestors 'self'",
  );
  response.headers.set("Referrer-Policy", "no-referrer");
  return byteRange(response, options.sharedRange);
}

/** A browser PDF viewer asks for one range at a time. Stream just the selected
 * bytes, cancelling the asset iterator at the end instead of buffering a PDF. */
async function byteRange(
  file: Response,
  range: string | null,
): Promise<Response> {
  const size = Number(file.headers.get("Content-Length"));
  if (!file.body || !Number.isSafeInteger(size) || size <= 0) return file;
  file.headers.set("Accept-Ranges", "bytes");
  if (range === null) return file;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  const start = match?.[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match?.[2]));
  const end =
    match?.[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (!match || start > end || start >= size) {
    await file.body.cancel();
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${size}`,
        "Cache-Control": "no-store",
        "Accept-Ranges": "bytes",
      },
    });
  }
  const headers = new Headers(file.headers);
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  let offset = 0;
  const body = file.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller): void {
        const next = offset + chunk.byteLength;
        if (next > start)
          controller.enqueue(
            chunk.subarray(Math.max(0, start - offset), end + 1 - offset),
          );
        offset = next;
        if (offset > end) controller.terminate();
      },
    }),
  );
  return new Response(body, { status: 206, headers });
}

export interface BookPreview {
  contents: EpubContentsEntry[];
  sectionCount: number;
  section?: number;
  text?: string;
}

/** Never serve EPUB markup, embedded resources or arbitrary archive paths.
 * A section is its one-based position in the book's reading order. */
export async function bookPreview(
  context: StudioContext,
  document: BaseEntity,
  section?: number,
): Promise<BookPreview | undefined> {
  if (document.metadata["mimeType"] !== EPUB_MEDIA_TYPE) return undefined;
  const file = await documentFile(context, document, false);
  if (!file) return undefined;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { contents, sectionCount } = readEpub(bytes);
    if (section === undefined) return { contents, sectionCount };
    const { sections, total } = readEpubSections(bytes, {
      offset: section - 1,
      maxSections: 1,
    });
    if (sections[0] === undefined) return undefined;
    return { contents, sectionCount: total, section, text: sections[0] };
  } catch {
    // A damaged table of contents does not prevent downloading the original.
    return undefined;
  }
}
