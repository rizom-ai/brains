import { documentDescribeJobContract } from "@brains/contracts";
import {
  defineEntityPackage,
  z,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  SYSTEM_CHANNELS,
  entityUpdatedChannel,
  fileTextReadChannel,
  internalFullScope,
  serviceRuntime,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { documentEntity } from "./document";
import type { DocumentGenerationHandlerDeps } from "./jobs/generate-document";
import {
  handleDocumentChange,
  handleFileTextRead,
  queueUndescribedDocuments,
  type DescriptionDeps,
} from "./lib/description-listener";

const document: ReturnType<typeof documentEntity> = documentEntity();

/** The document plugin took any config and kept none; a brain config naming some stays valid. */
const documentConfigSchema: z.ZodObject<
  Record<never, never>,
  z.core.$loose
> = z.looseObject({});

/**
 * Documents, built with the job's PDF renderer; the default renders with
 * the brain's media renderer.
 */
export function createDocumentPackage(
  deps: DocumentGenerationHandlerDeps = {},
): EntityPackageDefinition<
  readonly [typeof document],
  readonly [],
  typeof documentConfigSchema
> {
  return defineEntityPackage({
    id: "document",
    config: documentConfigSchema,
    entities: [deps.renderPdf ? documentEntity(deps) : document],
  });
}

/** Documents: rendered PDFs and uploaded ones, kept as their bytes. */
export const documentPackage: ReturnType<typeof createDocumentPackage> =
  createDocumentPackage();

/** Every document's visibility: a description is written whatever its readers. */
const everyDocument = internalFullScope(
  "a document's description is written at any visibility",
);

/** The listener's reads, writes and queue, over the package's runtime. */
function descriptionDeps(runtime: ServiceRuntime): DescriptionDeps {
  return {
    readStored: (id): Promise<BaseEntity | null> =>
      runtime.entityReads.getEntityRaw({
        entityType: "document",
        id,
        visibilityScope: everyDocument,
        source: true,
      }),
    listAll: (): Promise<BaseEntity[]> =>
      runtime.entityReads.listEntities({
        entityType: "document",
        options: { filter: { visibilityScope: everyDocument } },
      }),
    hasText: async (document): Promise<boolean> =>
      (await runtime.entityReads.fileTextOf(document))?.status === "read",
    // Signed as the service, so the listener never takes it for the owner's.
    update: (
      entity,
      expectedContentHash,
    ): ReturnType<ServiceRuntime["entityWrites"]["updateEntity"]> =>
      runtime.entityWrites.updateEntity({
        entity,
        options: {
          expectedContentHash,
          carriesNoReadContent: true,
          eventContext: {
            actor: { kind: "service", serviceId: "document-description" },
            interfaceType: "job",
          },
        },
      }),
    enqueueDescribe: (documentId): Promise<unknown> =>
      runtime.retries.run(
        () =>
          runtime.jobs.enqueue(
            documentDescribeJobContract,
            { documentId },
            {
              toolContext: {
                interfaceType: "job",
                actor: { kind: "service", serviceId: "document-description" },
              },
              // One description waits per document, however often it is read.
              options: {
                source: "document-description",
                metadata: { operationType: "data_processing", silent: true },
                deduplication: "skip",
                deduplicationKey: `document-describe:${documentId}`,
              },
            },
          ),
        "queue a document description",
        `document-describe:${documentId}`,
      ),
  };
}

const documentDescriptionConfigSchema: z.ZodObject<Record<never, never>> =
  z.object({});

/**
 * Descriptions for the documents: an uploaded document is described from
 * its text by the brain's text model once its file is read, and once at
 * start-up for the documents read before; a description someone rewrites
 * becomes the owner's. Installed beside the documents.
 */
export const documentDescriptionPackage: ServicePackageDefinition<
  typeof documentDescriptionConfigSchema
> = defineServicePlugin({
  id: "document-description",
  config: documentDescriptionConfigSchema,
  setup: async (setupContext): Promise<Record<never, never>> => {
    const runtime = serviceRuntime(setupContext);
    const deps = descriptionDeps(runtime);
    // Execution listeners run once, in the process that made the change:
    // a reading's, the worker that read the file.
    runtime.listen(
      fileTextReadChannel,
      async ({ payload }) => handleFileTextRead(deps, payload),
      { mode: "execution" },
    );
    runtime.listen(
      entityUpdatedChannel,
      async ({ payload }) => handleDocumentChange(deps, payload),
      { mode: "execution" },
    );
    runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () =>
      queueUndescribedDocuments(deps),
    );
    return {};
  },
});

export default documentPackage;

export { documentEntity } from "./document";
export {
  documentGenerationJobContract,
  documentGenerationJobSchema,
  documentGenerationJobSchemaBase,
  getDocumentId,
  type DocumentGenerationHandlerDeps,
  type DocumentGenerationJobData,
  type DocumentGenerationResult,
  type RenderPdf,
} from "./jobs/generate-document";
export {
  createDocumentEntity,
  documentMimeTypeSchema,
  documentMetadataSchema,
  documentSchema,
  createPdfDataUrl,
  isPdfDataUrl,
  parseDocumentDataUrl,
  type CreateDocumentInput,
  type DocumentEntity,
  type DocumentMetadata,
  type DocumentMimeType,
  type ParsedDocumentDataUrl,
} from "@brains/document";
