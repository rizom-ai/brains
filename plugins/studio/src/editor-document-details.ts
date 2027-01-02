import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { bookPreview, documentFile } from "./document-file";
import { otherBrainsDisclosure } from "./other-brains";
import { recordMakerDisclosure } from "./record-maker";
import { sharingDisclosure, withSharingWrite } from "./record-sharing";
import {
  DOCUMENT_FORMATS,
  DOCUMENT_MEDIA_TYPES,
  documentOrigin,
} from "@brains/document";
import { z } from "@brains/utils/zod";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { ownView } from "./group-notes";
import { entityDisplayTitle } from "./entity-display-title";
import {
  listMedia,
  mediaUnavailable,
  mediaUses,
  mediaVersion,
  readMedia,
  saveMediaMetadata,
  type StudioEntryLink,
  type StudioMediaType,
} from "./editor-media";
import { jsonResponse } from "./editor-response";
import type { StudioContext } from "./studio-context";

const DOCUMENT: StudioMediaType = {
  entityType: "document",
  noun: "document",
  details: ["title", "description"],
};

const idQuerySchema = z.object({ id: z.string().min(1) });

const fileQuerySchema = idQuerySchema.extend({
  download: z.literal("1").optional(),
});

const detailsPayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim(),
  /** One line saying what the document is; a change makes it the owner's. */
  description: z.string().trim().optional(),
  /** The version the edit was based on; stale writes are rejected. */
  baseVersion: z.string().optional(),
  audience: z.string().length(64).optional(),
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
  const page = await listMedia(
    context,
    DOCUMENT,
    request,
    await ownView(context, access),
  );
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
  if (!document) return mediaUnavailable(DOCUMENT);
  return (
    (await documentFile(context, document, query.data.download === "1")) ??
    mediaUnavailable(DOCUMENT)
  );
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
    ...(await ownView(context, access)),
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
  const [usedIn, source, book, reading, sharing] = await Promise.all([
    // Only an entry that attaches the document counts, not a mention of it.
    mediaUses(context, DOCUMENT, document.id, access, ({ frontmatter }) => {
      const attached = frontmatter["documentIds"];
      return Array.isArray(attached) && attached.includes(document.id);
    }),
    madeFrom(context, document, access),
    bookPreview(context, document),
    readingOf(context, document),
    sharingDisclosure(context, access, document),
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
    version: mediaVersion(DOCUMENT, document),
    visibility: document.visibility,
    ...sharing,
    ...otherBrainsDisclosure(access, document),
    ...(await recordMakerDisclosure(context, document)),
    usedIn,
    ...(source && { madeFrom: source }),
    ...(book && { contents: book.contents }),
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
  const { id, title, description, baseVersion } = payload.data;
  return withSharingWrite(
    context,
    { entityType: DOCUMENT.entityType, id },
    async () => {
      const stored = await readMedia(context, DOCUMENT, id, access);
      if (!stored) return mediaUnavailable(DOCUMENT);
      const before =
        storedMetadataSchema.parse(stored.metadata).description ?? "";
      const rewritten = description !== undefined && description !== before;
      return saveMediaMetadata(
        context,
        DOCUMENT,
        {
          id,
          baseVersion,
          audience: payload.data.audience,
          metadata: {
            title,
            ...(rewritten && { description, descriptionSource: "owner" }),
          },
        },
        access,
        recordAuditEvent,
      );
    },
  );
}
