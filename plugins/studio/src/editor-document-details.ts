import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { createArtifactResponse } from "@brains/sdk/internal/interface-runtime";
import {
  DOCUMENT_FORMATS,
  DOCUMENT_MEDIA_TYPES,
  EPUB_MEDIA_TYPE,
  documentOrigin,
} from "@brains/document";
import { readEpub, type EpubContentsEntry } from "@brains/document/epub";
import { z } from "@brains/utils/zod";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { entityDisplayTitle } from "./editor-entities";
import {
  listMedia,
  mediaUnavailable,
  mediaUses,
  readMedia,
  saveMediaMetadata,
  type StudioEntryLink,
  type StudioMediaType,
} from "./editor-media";
import { jsonResponse } from "./editor-response";
import type { StudioContext } from "./studio-context";

const DOCUMENT: StudioMediaType = { entityType: "document", noun: "document" };

const idQuerySchema = z.object({ id: z.string().min(1) });

const fileQuerySchema = idQuerySchema.extend({
  download: z.literal("1").optional(),
});

const detailsPayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim(),
  /** One line saying what the document is; a change makes it the owner's. */
  description: z.string().trim().optional(),
  /** Content hash the edit was based on; stale writes are rejected. */
  baseContentHash: z.string().optional(),
});

const storedMetadataSchema = z.looseObject({
  title: z.string().optional(),
  description: z.string().optional(),
  descriptionSource: z.enum(["generated", "owner"]).optional(),
  mimeType: z.string().optional(),
  filename: z.string().optional(),
  pageCount: z.number().optional(),
  sectionCount: z.number().optional(),
  sizeBytes: z.number().optional(),
  sourceEntityType: z.string().optional(),
  sourceEntityId: z.string().optional(),
});

/** What a card calls a stored format; a document that records none is a PDF. */
function formatLabel(mimeType: string | undefined): string {
  const format = DOCUMENT_MEDIA_TYPES.find((type) => type === mimeType);
  return DOCUMENT_FORMATS[format ?? "application/pdf"].label;
}

/** The title a person gave, when it holds anything. */
function givenTitle(title: string | undefined): string | undefined {
  const trimmed = title?.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** A document's title, format and the facts recorded from its file. */
function documentFacts(document: BaseEntity): {
  id: string;
  title: string;
  format: string;
  pageCount?: number;
  sectionCount?: number;
  sizeBytes?: number;
  description?: string;
  updated: string;
} {
  const metadata = storedMetadataSchema.parse(document.metadata);
  return {
    id: document.id,
    // An untitled document goes by its file's name.
    title: givenTitle(metadata.title) ?? metadata.filename ?? document.id,
    format: formatLabel(metadata.mimeType),
    ...(metadata.pageCount !== undefined && { pageCount: metadata.pageCount }),
    ...(metadata.sectionCount !== undefined && {
      sectionCount: metadata.sectionCount,
    }),
    ...(metadata.sizeBytes !== undefined && { sizeBytes: metadata.sizeBytes }),
    ...(metadata.description && { description: metadata.description }),
    updated: document.updated,
  };
}

/**
 * The brain's documents, newest first, as the Documents view shows them. The
 * files are never loaded here.
 */
export async function handleListDocuments(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  const page = await listMedia(context, DOCUMENT, request, access);
  if (!page) return jsonResponse({ error: "Invalid document page" }, 400);
  return jsonResponse({
    total: page.total,
    documents: page.entities.map(documentFacts),
  });
}

/**
 * A document's file, streamed from storage for the document read at the
 * caller's scope: to view in the browser, or as a download under its name.
 */
export async function handleGetDocumentFile(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const query = fileQuerySchema.safeParse({
    id: params.get("id"),
    download: params.get("download") ?? undefined,
  });
  if (!query.success)
    return jsonResponse({ error: "Document id is required" }, 400);
  const document = await readMedia(context, DOCUMENT, query.data.id, access);
  const response =
    document &&
    (await createArtifactResponse(context.entityService, {
      entityType: "document",
      id: document.id,
      entity: document,
      disposition: query.data.download ? "attachment" : "inline",
    }));
  if (!response) return mediaUnavailable(DOCUMENT);
  // Studio API responses are never cached, files included.
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/** The entry a rendered document is a view of, when the reader can see it. */
async function madeFrom(
  context: StudioContext,
  document: BaseEntity,
  access: StudioRequestAccess,
): Promise<StudioEntryLink | undefined> {
  const { sourceEntityType: entityType, sourceEntityId: id } =
    storedMetadataSchema.parse(document.metadata);
  if (!entityType || !id) return undefined;
  if (!context.entityService.getEntityTypes().includes(entityType))
    return undefined;
  const source = await context.entityService.getEntityRaw({
    entityType,
    id,
    visibilityScope: access.visibilityScope,
    source: true,
  });
  if (!source) return undefined;
  return {
    entityType,
    id,
    title: entityDisplayTitle(context, source) ?? id,
  };
}

/**
 * An EPUB's table of contents, read from its file: a browser has no viewer
 * for one, so the panel shows what is in it. Undefined for any other format,
 * and for a book whose file cannot be read.
 */
/**
 * How far an uploaded document's text was read, for search and Chat: read
 * to some or all of its pages, no text in it, a failed reading, or none yet.
 * A rendered document is not read, and has none.
 */
type DocumentReading =
  | { status: "read"; read: number; total: number; unit: string }
  | { status: "no-text" | "failed" | "waiting" };

async function readingOf(
  context: StudioContext,
  document: BaseEntity,
): Promise<DocumentReading | undefined> {
  if (documentOrigin(document.metadata) !== "uploaded") return undefined;
  const fileText = await context.entityService.fileTextOf(document);
  if (!fileText) return { status: "waiting" };
  return fileText.status === "read"
    ? {
        status: "read",
        read: fileText.read,
        total: fileText.total,
        unit: fileText.unit,
      }
    : { status: fileText.status };
}

async function tableOfContents(
  context: StudioContext,
  document: BaseEntity,
): Promise<EpubContentsEntry[] | undefined> {
  const { mimeType } = storedMetadataSchema.parse(document.metadata);
  if (mimeType !== EPUB_MEDIA_TYPE) return undefined;
  const file = await createArtifactResponse(context.entityService, {
    entityType: "document",
    id: document.id,
    entity: document,
    disposition: "inline",
  });
  if (!file) return undefined;
  try {
    return readEpub(new Uint8Array(await file.arrayBuffer())).contents;
  } catch {
    // The file is still there to download; only its contents go unlisted.
    return undefined;
  }
}

/** A document's title, facts and version, what attaches it and its source. */
export async function handleGetDocumentDetails(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  const query = idQuerySchema.safeParse({
    id: new URL(request.url).searchParams.get("id"),
  });
  if (!query.success)
    return jsonResponse({ error: "Document id is required" }, 400);
  const document = await readMedia(context, DOCUMENT, query.data.id, access);
  if (!document) return mediaUnavailable(DOCUMENT);
  const metadata = storedMetadataSchema.parse(document.metadata);
  const [usedIn, source, contents, reading] = await Promise.all([
    // Only an entry that attaches the document counts, not a mention of it.
    mediaUses(context, DOCUMENT, document.id, access, ({ frontmatter }) => {
      const attached = frontmatter["documentIds"];
      return Array.isArray(attached) && attached.includes(document.id);
    }),
    madeFrom(context, document, access),
    tableOfContents(context, document),
    readingOf(context, document),
  ]);
  return jsonResponse({
    ...documentFacts(document),
    // The field holds the title a person gave, empty when there is none.
    title: metadata.title ?? "",
    filename: metadata.filename ?? "",
    // Who wrote the description: the brain, from the text, or a person.
    ...(metadata.descriptionSource && {
      descriptionSource: metadata.descriptionSource,
    }),
    contentHash: document.contentHash,
    usedIn,
    ...(source && { madeFrom: source }),
    ...(contents && { contents }),
    ...(reading && { reading }),
  });
}

/**
 * Save a document's title and description; the file and its facts are left
 * as stored. A description the person changed becomes theirs, which the
 * brain never writes over.
 */
export async function handleUpdateDocumentDetails(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
): Promise<Response> {
  const payload = detailsPayloadSchema.safeParse(
    await request.json().catch(() => undefined),
  );
  if (!payload.success)
    return jsonResponse({ error: "Invalid document details" }, 400);
  const { id, title, description, baseContentHash } = payload.data;
  const stored = await readMedia(context, DOCUMENT, id, access);
  if (!stored) return mediaUnavailable(DOCUMENT);
  const before = storedMetadataSchema.parse(stored.metadata).description ?? "";
  const rewritten = description !== undefined && description !== before;
  return saveMediaMetadata(
    context,
    DOCUMENT,
    {
      id,
      baseContentHash,
      metadata: {
        title,
        ...(rewritten && { description, descriptionSource: "owner" }),
      },
    },
    access,
    recordAuditEvent,
  );
}
