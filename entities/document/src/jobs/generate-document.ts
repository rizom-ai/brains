import {
  defineJobContract,
  keptFileMachine,
  keptFileState,
  type BaseEntity,
  type ContentVisibility,
  type PublishMediaData,
} from "@brains/contracts";
import {
  documentMetadataSchema,
  normalizeDocumentId,
  retirableRender,
  stageDocumentEntity,
  type DocumentMetadata,
  type StagedDocumentEntity,
} from "@brains/document";
import { describeDocumentBytes } from "@brains/document/files";
import { renderPdf as defaultRenderPdf } from "@brains/media-renderer";
import type { PdfRenderOptions } from "@brains/media-renderer";
import type {
  EntityDefinition,
  EntityJobDeclaration,
  EntityJobHandleContext,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
  generationMachine,
  generationState,
  type EntityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { parseMarkdown } from "@brains/utils/markdown";
import { z } from "@brains/utils/zod";

type DocumentDefinition = EntityDefinition<
  "document",
  typeof documentMetadataSchema
>;
type DocumentEntities = EntityJobHandleContext<unknown>["entities"];

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const DEFAULT_MAX_PAGE_COUNT = 20;
const DEFAULT_TIMEOUT_MS = 60_000;

const documentGenerationJobSchemaShape: {
  renderUrl: z.ZodOptional<z.ZodURL>;
  sourceEntityType: z.ZodString;
  sourceEntityId: z.ZodString;
  attachmentType: z.ZodString;
  documentId: z.ZodOptional<z.ZodString>;
  title: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  dedupKey: z.ZodOptional<z.ZodString>;
  replace: z.ZodOptional<z.ZodBoolean>;
  versionedRender: z.ZodOptional<z.ZodBoolean>;
  visibility: z.ZodOptional<
    z.ZodEnum<{ public: "public"; shared: "shared"; restricted: "restricted" }>
  >;
  pageCount: z.ZodOptional<z.ZodNumber>;
  maxPageCount: z.ZodOptional<z.ZodNumber>;
  maxBytes: z.ZodOptional<z.ZodNumber>;
  timeoutMs: z.ZodOptional<z.ZodNumber>;
  width: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
  height: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
  format: z.ZodOptional<z.ZodString>;
  targetEntityType: z.ZodOptional<z.ZodString>;
  targetEntityId: z.ZodOptional<z.ZodString>;
} = {
  renderUrl: z.url().optional(),
  sourceEntityType: z.string().min(1),
  sourceEntityId: z.string().min(1),
  attachmentType: z.string().min(1),
  documentId: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  filename: z.string().min(1).optional(),
  dedupKey: z.string().min(1).optional(),
  replace: z.boolean().optional(),
  // The attachment route allocates its version's id before enqueueing.
  versionedRender: z.boolean().optional(),
  // Who may read a new document; the type's default when a request names
  // none. One that is there keeps its readers, unless the brain withdrew it.
  visibility: z.enum(["public", "shared", "restricted"]).optional(),
  pageCount: z.number().int().min(0).optional(),
  maxPageCount: z.number().int().positive().optional(),
  maxBytes: z.number().int().positive().optional(),
  timeoutMs: z.number().int().positive().optional(),
  width: z.union([z.string(), z.number()]).optional(),
  height: z.union([z.string(), z.number()]).optional(),
  format: z.string().optional(),
  targetEntityType: z.string().min(1).optional(),
  targetEntityId: z.string().min(1).optional(),
};

export const documentGenerationJobSchemaBase: z.ZodObject<
  typeof documentGenerationJobSchemaShape
> = z.object(documentGenerationJobSchemaShape);

export type DocumentGenerationJobDataBase = z.output<
  typeof documentGenerationJobSchemaBase
>;

export const documentGenerationJobSchema: typeof documentGenerationJobSchemaBase =
  documentGenerationJobSchemaBase.refine(
    (data) =>
      (data.targetEntityType === undefined &&
        data.targetEntityId === undefined) ||
      (data.targetEntityType !== undefined &&
        data.targetEntityId !== undefined),
    {
      message: "targetEntityType and targetEntityId must be provided together",
      path: ["targetEntityId"],
    },
  );

export type DocumentGenerationJobData = z.output<
  typeof documentGenerationJobSchema
>;

export interface DocumentGenerationResult {
  success: true;
  documentId: string;
  reused: boolean;
}

export type RenderPdf = (
  url: string,
  options?: PdfRenderOptions,
) => Promise<Buffer>;

export interface DocumentGenerationHandlerDeps {
  renderPdf?: RenderPdf;
}

/** Document's own job: a PDF rendered or resolved and stored as a document. */
export const documentGenerationJobContract: ReturnType<
  typeof defineJobContract<typeof documentGenerationJobSchema>
> = defineJobContract({
  type: "document:generate",
  input: documentGenerationJobSchema,
});

interface StoredDocument {
  readonly id: string;
  readonly metadata: DocumentMetadata;
}

/**
 * The dedup key for a generation job.
 *
 * - An explicitly-provided `dedupKey` always wins (callers/tests that pin a
 *   stable identity).
 * - The `renderUrl` (preview) path keys on the URL.
 * - The attachment-derived path keys on the source entity's identity AND
 *   what its attachment is made from: the key its provider names, or the
 *   source's current content hash when it names none. Editing what the
 *   attachment depends on re-renders rather than reusing a stale document.
 *   If neither can be found, we fall back to the identity-only key.
 *
 * The key intentionally covers only the source content; theme-mode and brand
 * are out of scope and are not expected to change at runtime.
 */
async function getDedupKey(
  runtime: EntityRuntime,
  data: DocumentGenerationJobData,
): Promise<string> {
  if (data.dedupKey !== undefined) {
    return data.dedupKey;
  }
  if (data.renderUrl !== undefined) {
    return `${data.attachmentType}:${data.sourceEntityType}:${data.sourceEntityId}:${data.renderUrl}`;
  }
  const base = `${data.attachmentType}:${data.sourceEntityType}:${data.sourceEntityId}:resolved-attachment`;
  // A provider that depends on more than its source record names it all.
  const named = await runtime.attachments.key({
    sourceEntityType: data.sourceEntityType,
    sourceEntityId: data.sourceEntityId,
    attachmentType: data.attachmentType,
  });
  if (named !== undefined) return `${base}:${named}`;
  const source = await runtime.anyEntities.getEntity({
    entityType: data.sourceEntityType,
    id: data.sourceEntityId,
  });
  return source ? `${base}:${source.contentHash}` : base;
}

/** Whether a document's file is there to use: not pending, not failed. */
const isMade = ({ metadata }: StoredDocument): boolean =>
  metadata.status !== "pending" && metadata.status !== "failed";

/**
 * A document already made from the same source, read public as the
 * document plugin read it: a pending or failed one is not reused.
 */
async function findDocumentByDedupKey(
  runtime: EntityRuntime,
  dedupKey: string,
): Promise<StoredDocument | undefined> {
  const documents = (
    await runtime.anyEntities.listEntities({
      entityType: "document",
      options: { filter: { metadata: { dedupKey } } },
    })
  ).map((document) => ({
    id: document.id,
    metadata: documentMetadataSchema.parse(document.metadata),
  }));
  if (documents.length > 1) {
    runtime.logger.warn("Multiple documents share dedupKey; using first", {
      dedupKey,
      count: documents.length,
      ids: documents.map((d) => d.id),
    });
  }
  return documents.find(isMade);
}

async function resolveDocumentAttachment(
  runtime: EntityRuntime,
  renderPdf: RenderPdf,
  data: DocumentGenerationJobData,
  documentId: string,
  limits: { timeoutMs: number; maxBytes: number },
): Promise<PublishMediaData> {
  if (data.renderUrl !== undefined) {
    return {
      type: "document",
      data: await renderPdf(data.renderUrl, {
        timeoutMs: limits.timeoutMs,
        maxBytes: limits.maxBytes,
        printBackground: true,
        preferCSSPageSize: true,
        ...(data.width !== undefined && { width: data.width }),
        ...(data.height !== undefined && { height: data.height }),
        ...(data.format !== undefined && { format: data.format }),
      }),
      mimeType: "application/pdf",
      filename: data.filename ?? `${documentId}.pdf`,
    };
  }

  const attachment = await runtime.attachments.resolve({
    sourceEntityType: data.sourceEntityType,
    sourceEntityId: data.sourceEntityId,
    attachmentType: data.attachmentType,
  });
  if (!attachment) {
    throw new Error(
      `No attachment provider found for ${data.sourceEntityType}/${data.attachmentType}`,
    );
  }
  if (attachment.type !== "document") {
    throw new Error(
      `Attachment provider returned ${attachment.type}; expected document`,
    );
  }
  return attachment;
}

/**
 * Add the document to the target's `documents`. A replacement drops the
 * target's references to other documents made from the same source
 * attachment, each read public as the document plugin read them; one that
 * cannot be read stays.
 */
async function attachDocumentToTarget(
  runtime: EntityRuntime,
  entityType: string,
  entityId: string,
  documentId: string,
  data: DocumentGenerationJobData,
): Promise<void> {
  const target = await runtime.anyEntities.getEntity({
    entityType,
    id: entityId,
  });
  if (!target) {
    throw new Error(`Target entity not found: ${entityType}/${entityId}`);
  }
  // A document read carries the target's header; a body read's fields are
  // its metadata alone, whatever its body opens with.
  const header =
    runtime.anyEntities.getEntityReadForm(entityType) === "document"
      ? parseMarkdown(target.content).frontmatter
      : {};
  // Never rewrite the attachment list of a post that has already gone out.
  if (
    header["status"] === "published" ||
    target.metadata["status"] === "published"
  )
    return;
  const listed: unknown = header["documents"] ?? target.metadata["documents"];
  const existingDocuments = Array.isArray(listed)
    ? listed.filter(isDocumentReference)
    : [];
  const replaces = data.replace
    ? await supersededReferences(runtime, existingDocuments, documentId, data)
    : [];
  await runtime.linkInto(documentId, {
    entityType,
    entityId,
    list: "documents",
    ...(replaces.length > 0 && { replaces }),
  });
}

async function supersededReferences(
  runtime: EntityRuntime,
  references: Array<{ id: string }>,
  documentId: string,
  data: DocumentGenerationJobData,
): Promise<string[]> {
  const read = await Promise.all(
    references
      .filter((reference) => reference.id !== documentId)
      .map(async (reference) => ({
        id: reference.id,
        document: await runtime.anyEntities.getEntity({
          entityType: "document",
          id: reference.id,
        }),
      })),
  );
  return read.flatMap(({ id, document }) =>
    document &&
    isSameSourceAttachment(
      documentMetadataSchema.parse(document.metadata),
      data,
    )
      ? [id]
      : [],
  );
}

/** Whether the brain took a document from the public, and may give it back. */
const isWithdrawn = (document: BaseEntity): boolean =>
  keptFileMachine.can(keptFileState(document), "reopen");

/**
 * Save the rendered document's staged bytes over its pending placeholder,
 * or as a new one; the bytes publish with the record. Who may read one that
 * is there stays as it is by now, except that `reopens` gives the public
 * back what the brain withdrew before.
 */
async function saveStagedDocument(
  runtime: EntityRuntime,
  document: DocumentDefinition,
  id: string,
  staged: StagedDocumentEntity,
  visibility: DocumentGenerationJobData["visibility"],
  reopens: boolean,
): Promise<void> {
  const stored = await runtime.assets.getStored(document, id);
  const opened = stored !== null && reopens && isWithdrawn(stored);
  await runtime.assets.save(
    document,
    id,
    {
      metadata: documentMetadataSchema.parse({
        ...staged.entity.metadata,
        ...(!opened && stored?.metadata.withdrawn && { withdrawn: true }),
      }),
      ...((opened || !stored) && visibility !== undefined && { visibility }),
      ...(stored && { replace: stored }),
    },
    staged.stagedAsset,
  );
}

/** What a job that wrote nothing does to the document as it stands. */
const FAIL_STEP = {
  waiting: "fail",
  failed: "failAgain",
  filled: "failReplacement",
} as const;

/**
 * Whether a document a job was to make for the public was taken from them,
 * its source with it: there is nothing to make for them, so nothing failed.
 */
async function withdrawnWithSource(
  runtime: EntityRuntime,
  document: { visibility: ContentVisibility },
  { visibility, sourceEntityType, sourceEntityId }: DocumentGenerationJobData,
): Promise<boolean> {
  if (visibility !== "public" || document.visibility === "public") return false;
  // Read as the public reads.
  const source = await runtime.anyEntities.getEntity({
    entityType: sourceEntityType,
    id: sourceEntityId,
  });
  return source === null;
}

/**
 * Mark the document a job was to write failed, keeping it to be seen and
 * retried. One made before keeps its file and says it is out of date, and
 * one withdrawn with its source stays as it is. It is read as stored, so no
 * bytes are loaded and none are written back.
 */
async function failPendingDocument(
  entities: DocumentEntities,
  runtime: EntityRuntime,
  document: DocumentDefinition,
  id: string,
  data: DocumentGenerationJobData,
  error: string,
): Promise<void> {
  const existing = await runtime.assets.getStored(document, id);
  if (!existing) return;
  const state = generationState(existing);
  if (state === "takenOver" || !generationMachine.can(state, FAIL_STEP[state]))
    return;
  if (
    state !== "waiting" &&
    (await withdrawnWithSource(runtime, existing, data))
  )
    return;
  await entities.update(document, existing, {
    metadata: {
      ...existing.metadata,
      status: "failed",
      processingError: error,
    },
  });
}

/** Only renderer-allocated versions compete. A named file, such as a book's
 * permanent EPUB, is kept in place by a different contract. The store checks
 * both revisions and all inbound references again at the point of deletion. */
async function retireEarlierRenders(
  runtime: EntityRuntime,
  document: DocumentDefinition,
  documentId: string,
  data: DocumentGenerationJobData,
): Promise<void> {
  const replacement = await runtime.assets.getStored(document, documentId);
  if (
    !replacement?.content ||
    replacement.metadata.status !== "draft" ||
    replacement.metadata.superseded ||
    !replacement.metadata.versionedRender ||
    !isSameSourceAttachment(replacement.metadata, data)
  )
    return;
  const records = await runtime.packageEntities.list(document);
  for (const previous of records) {
    const { metadata } = previous;
    if (
      previous.id === documentId ||
      !previous.content ||
      previous.visibility !== replacement.visibility ||
      Date.parse(previous.created) >= Date.parse(replacement.created) ||
      !retirableRender(previous.id, metadata) ||
      !isSameSourceAttachment(metadata, data)
    )
      continue;
    await runtime.retireAsset(previous, replacement);
  }
}

/**
 * `document:generate`: a PDF rendered from a URL or resolved from a source
 * attachment, stored as a document, reused when one with the same source
 * exists, and added to the target's documents.
 */
export function generateDocumentJob(
  document: () => DocumentDefinition,
  deps: DocumentGenerationHandlerDeps = {},
): EntityJobDeclaration<typeof documentGenerationJobSchema> {
  const renderPdf = deps.renderPdf ?? defaultRenderPdf;
  return contractJob(documentGenerationJobContract, {
    handle: async (context): Promise<DocumentGenerationResult> => {
      const data: DocumentGenerationJobData = context.input;
      const { entities, progress } = context;
      const runtime = entityRuntime(context);
      runtime.logger.debug("Starting document generation job", {
        sourceEntityType: data.sourceEntityType,
        sourceEntityId: data.sourceEntityId,
        attachmentType: data.attachmentType,
      });

      const maxPageCount = data.maxPageCount ?? DEFAULT_MAX_PAGE_COUNT;
      const maxBytes = data.maxBytes ?? DEFAULT_MAX_BYTES;
      const timeoutMs = data.timeoutMs ?? DEFAULT_TIMEOUT_MS;

      const hasRequestedDocumentIdentity =
        data.documentId !== undefined || data.filename !== undefined;
      // The document this job is to write, until it is written: a failure
      // after that leaves a good file as it is.
      let waiting = hasRequestedDocumentIdentity
        ? getDocumentId(data)
        : undefined;
      try {
        if (data.pageCount !== undefined && data.pageCount > maxPageCount) {
          throw new Error(
            `Refusing to render ${data.pageCount} page PDF; maxPageCount=${maxPageCount}`,
          );
        }

        const dedupKey = await getDedupKey(runtime, data);
        const documentId = getDocumentId(data, dedupKey);
        waiting = documentId;
        const versionedRender =
          data.versionedRender ?? !hasRequestedDocumentIdentity;
        const named = hasRequestedDocumentIdentity
          ? await runtime.assets.getStored(document(), documentId)
          : null;
        // One withdrawn while this render runs is not given back by it.
        const reopens =
          data.visibility === "public" && named !== null && isWithdrawn(named);
        if (data.replace !== true && !reopens) {
          const existing = hasRequestedDocumentIdentity
            ? named
            : await findDocumentByDedupKey(runtime, dedupKey);
          if (existing?.metadata.dedupKey === dedupKey && isMade(existing)) {
            waiting = undefined;
            if (data.targetEntityType && data.targetEntityId) {
              await attachDocumentToTarget(
                runtime,
                data.targetEntityType,
                data.targetEntityId,
                existing.id,
                data,
              );
            }
            await progress.report({
              progress: 100,
              message: "Reusing existing generated document",
            });
            return { success: true, documentId: existing.id, reused: true };
          }
        }

        await progress.report({
          progress: 20,
          message: "Rendering PDF document",
        });

        const attachment = await resolveDocumentAttachment(
          runtime,
          renderPdf,
          data,
          documentId,
          { timeoutMs, maxBytes },
        );
        const pdf = attachment.data;
        if (pdf.byteLength > maxBytes) {
          throw new Error(
            `Rendered document exceeds maxBytes=${maxBytes}: ${pdf.byteLength} bytes`,
          );
        }

        // The bytes say what was made: a PDF with its pages, or an EPUB with
        // the sections of its spine. Only a PDF has a page limit.
        const described = describeDocumentBytes(pdf);
        if ((described.pageCount ?? 0) > maxPageCount) {
          throw new Error(
            `Rendered PDF has ${described.pageCount} pages, exceeding maxPageCount=${maxPageCount}`,
          );
        }
        const pageCount =
          described.mimeType === "application/pdf"
            ? (described.pageCount ?? data.pageCount)
            : undefined;

        await progress.report({
          progress: 70,
          message: "Storing PDF document",
        });

        const filename =
          data.filename ??
          (data.renderUrl === undefined
            ? attachment.filename
            : `${documentId}.pdf`);
        const staged = await stageDocumentEntity(
          {
            stageAsset: (source, options) =>
              runtime.assets.stage(source, options),
          },
          pdf,
          {
            filename,
            ...(data.title && { title: data.title }),
            ...(pageCount !== undefined && { pageCount }),
            ...(described.sectionCount !== undefined && {
              sectionCount: described.sectionCount,
            }),
            status: "draft",
            origin: "rendered",
            sourceEntityType: data.sourceEntityType,
            sourceEntityId: data.sourceEntityId,
            attachmentType: data.attachmentType,
            dedupKey,
            ...(versionedRender && { versionedRender }),
          },
        );
        await saveStagedDocument(
          runtime,
          document(),
          documentId,
          staged,
          data.visibility,
          reopens,
        );
        waiting = undefined;

        if (data.targetEntityType && data.targetEntityId) {
          await attachDocumentToTarget(
            runtime,
            data.targetEntityType,
            data.targetEntityId,
            documentId,
            data,
          );
        }

        await progress.report({
          progress: 100,
          message: "PDF document generation complete",
        });

        // Cleanup is a follow-up, never a reason to mark a good file failed.
        if (versionedRender) {
          try {
            await retireEarlierRenders(runtime, document(), documentId, data);
          } catch (error) {
            runtime.logger.warn("Could not retire earlier renders", {
              documentId,
              error: getErrorMessage(error),
            });
          }
        }
        return { success: true, documentId, reused: false };
      } catch (error) {
        const errorMessage = getErrorMessage(error);
        runtime.logger.error("Document generation failed", {
          error: errorMessage,
        });
        if (waiting !== undefined) {
          await failPendingDocument(
            entities,
            runtime,
            document(),
            waiting,
            data,
            errorMessage,
          );
        }
        throw error;
      }
    },
  });
}

export function getDocumentId(
  data: DocumentGenerationJobData,
  dedupKey?: string,
): string {
  // Fall back to the dedup key (not the jobId) so a generation that reuses an
  // existing document resolves to the same id the caller computed up front —
  // otherwise the attachment URL would point at an id that was never created.
  //
  // Enqueue-side callers (the system_generate create interceptor
  // tool) can't await the content-hashed dedup key, so they omit it; they
  // always supply an explicit documentId/filename, falling through to the
  // identity-only key only as a last resort. The job handler passes the real
  // content-hashed dedup key so a reuse resolves to the same id.
  const identityKey = `${data.attachmentType}:${data.sourceEntityType}:${data.sourceEntityId}:${data.renderUrl ?? "resolved-attachment"}`;
  const base =
    data.documentId ??
    data.filename?.replace(/\.pdf$/i, "") ??
    dedupKey ??
    identityKey;
  const idBase =
    data.replace === true && data.documentId === undefined
      ? `${base}-${Date.now()}`
      : base;
  return normalizeDocumentId(idBase);
}

function isDocumentReference(value: unknown): value is { id: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    value.id.length > 0
  );
}

function isSameSourceAttachment(
  metadata: DocumentMetadata,
  data: DocumentGenerationJobData,
): boolean {
  return (
    metadata.sourceEntityType === data.sourceEntityType &&
    metadata.sourceEntityId === data.sourceEntityId &&
    metadata.attachmentType === data.attachmentType
  );
}
