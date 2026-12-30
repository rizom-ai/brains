import type { ActorRef } from "@brains/contracts";
import {
  documentMetadataSchema,
  documentOrigin,
  type DocumentMetadata,
} from "@brains/document";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  writeOnCurrent,
  type WriteOnCurrentOptions,
} from "@brains/utils/write-on-current";

/** What the description listener reads, writes and queues through. */
export interface DescriptionDeps {
  /** A document as stored, at every visibility. */
  readonly readStored: (id: string) => Promise<BaseEntity | null>;
  /** Every document, as stored. */
  readonly listAll: () => Promise<BaseEntity[]>;
  /** Whether text was read from the document's file. */
  readonly hasText: (document: BaseEntity) => Promise<boolean>;
  /** Write a document over the version that was read, or be refused. */
  readonly update: WriteOnCurrentOptions<BaseEntity>["write"];
  readonly enqueueDescribe: (documentId: string) => Promise<unknown>;
}

/** An entity change, as the entity events carry it. */
export interface DocumentChangeEvent {
  readonly entityType: string;
  readonly entityId: string;
  readonly entity?: BaseEntity | undefined;
  readonly previousMetadata?: Record<string, unknown> | undefined;
  /** Who made the change; a service's write is never the owner's edit. */
  readonly actor?: ActorRef | undefined;
}

const metadataOf = (value: unknown): DocumentMetadata | undefined => {
  const parsed = documentMetadataSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

/** A document's file was read and has text: describe it, unless its owner did. */
export async function handleFileTextRead(
  deps: DescriptionDeps,
  read: { readonly entityType: string; readonly entityId: string },
): Promise<void> {
  if (read.entityType !== "document") return;
  const stored = await deps.readStored(read.entityId);
  const metadata = stored ? metadataOf(stored.metadata) : undefined;
  if (!metadata || metadata.descriptionSource === "owner") return;
  await deps.enqueueDescribe(read.entityId);
}

/**
 * A description someone rewrote, with its source left as it was, is their
 * edit (through the agent, a synced file or Studio): it becomes the owner's,
 * so no generated one replaces it.
 */
export async function handleDocumentChange(
  deps: DescriptionDeps,
  change: DocumentChangeEvent,
): Promise<void> {
  if (change.entityType !== "document" || !change.entity) return;
  if (change.actor?.kind === "service") return;
  const metadata = metadataOf(change.entity.metadata);
  const previous = change.previousMetadata;
  if (!metadata || !previous) return;
  const rewritten =
    previous["description"] !== metadata.description &&
    previous["descriptionSource"] === metadata.descriptionSource &&
    metadata.descriptionSource !== "owner";
  if (!rewritten) return;
  await writeOnCurrent<BaseEntity>({
    read: () => deps.readStored(change.entityId),
    // The description stored now must still be the edit's.
    change: (stored) =>
      stored.metadata["description"] === metadata.description
        ? {
            ...stored,
            metadata: { ...stored.metadata, descriptionSource: "owner" },
          }
        : undefined,
    write: deps.update,
  });
}

/**
 * At startup: describe every uploaded document that has text and no
 * description yet, such as one read before descriptions were written.
 */
export async function queueUndescribedDocuments(
  deps: DescriptionDeps,
): Promise<void> {
  const documents = await deps.listAll();
  const undescribed = documents.filter((document) => {
    const metadata = metadataOf(document.metadata);
    return (
      metadata !== undefined &&
      metadata.description === undefined &&
      documentOrigin(metadata) === "uploaded"
    );
  });
  await undescribed.reduce(async (previous, document) => {
    await previous;
    if (await deps.hasText(document)) await deps.enqueueDescribe(document.id);
  }, Promise.resolve());
}
