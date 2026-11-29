import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { createArtifactResponse } from "@brains/sdk/internal/interface-runtime";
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
  /** Content hash the edit was based on; stale writes are rejected. */
  baseContentHash: z.string().optional(),
});

const storedMetadataSchema = z.looseObject({
  title: z.string().optional(),
  mimeType: z.string().optional(),
  filename: z.string().optional(),
  pageCount: z.number().optional(),
  sizeBytes: z.number().optional(),
  sourceEntityType: z.string().optional(),
  sourceEntityId: z.string().optional(),
});

/** What a card calls each stored format. */
const FORMAT_LABELS: Record<string, string> = { "application/pdf": "PDF" };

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
  sizeBytes?: number;
  updated: string;
} {
  const metadata = storedMetadataSchema.parse(document.metadata);
  return {
    id: document.id,
    // An untitled document goes by its file's name.
    title: givenTitle(metadata.title) ?? metadata.filename ?? document.id,
    format: FORMAT_LABELS[metadata.mimeType ?? ""] ?? "File",
    ...(metadata.pageCount !== undefined && { pageCount: metadata.pageCount }),
    ...(metadata.sizeBytes !== undefined && { sizeBytes: metadata.sizeBytes }),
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
  const [usedIn, source] = await Promise.all([
    // Only an entry that attaches the document counts, not a mention of it.
    mediaUses(context, DOCUMENT, document.id, access, ({ frontmatter }) => {
      const attached = frontmatter["documentIds"];
      return Array.isArray(attached) && attached.includes(document.id);
    }),
    madeFrom(context, document, access),
  ]);
  return jsonResponse({
    ...documentFacts(document),
    // The field holds the title a person gave, empty when there is none.
    title: metadata.title ?? "",
    filename: metadata.filename ?? "",
    contentHash: document.contentHash,
    usedIn,
    ...(source && { madeFrom: source }),
  });
}

/** Save a document's title; the file and its facts are left as stored. */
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
  const { id, title, baseContentHash } = payload.data;
  return saveMediaMetadata(
    context,
    DOCUMENT,
    { id, baseContentHash, metadata: { title } },
    access,
    recordAuditEvent,
  );
}
