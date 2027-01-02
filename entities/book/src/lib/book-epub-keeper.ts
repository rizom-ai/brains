import {
  documentKeepJobContract,
  keptFileMachine,
  keptFileState,
} from "@brains/contracts";
import {
  SYSTEM_CHANNELS,
  entityCreatedChannel,
  entityDeletedChannel,
  entityUpdatedChannel,
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { BOOK_EPUB_ATTACHMENT, bookEpubDocumentId } from "./book-epub";
import { bookSectionSlugPrefix } from "./slugs";

const BOOK = "book";
const BOOK_SECTION = "book-section";
const DOCUMENT = "document";
const BOOK_LIMIT = 1000;

type KeeperRuntime = Pick<
  ServiceRuntime,
  | "listen"
  | "jobs"
  | "entityReads"
  | "entityMutations"
  | "entityWrites"
  | "retries"
  | "logger"
>;

type StoredEpub = NonNullable<
  Awaited<
    ReturnType<KeeperRuntime["entityMutations"]["getEntityWriteSnapshot"]>
  >
>;

/** The book a section belongs to, from the slug every section carries. */
function bookOfSection(
  metadata: Record<string, unknown> | undefined,
): string | undefined {
  const slug = metadata?.["slug"];
  if (typeof slug !== "string") return undefined;
  const end = slug.lastIndexOf("/");
  return end > 0 ? slug.slice(0, end) : undefined;
}

/** The book a document is the EPUB of, when it is one. */
function bookOfEpub(document: {
  id: string;
  metadata: Record<string, unknown>;
}): string | undefined {
  const bookId = document.metadata["sourceEntityId"];
  return typeof bookId === "string" &&
    document.id === bookEpubDocumentId(bookId) &&
    isBookEpub(document, bookId)
    ? bookId
    : undefined;
}

/** Whether a document is the EPUB kept for this book, and not another's file. */
function isBookEpub(
  document: { metadata: Record<string, unknown> },
  bookId: string,
): boolean {
  return (
    document.metadata["sourceEntityType"] === BOOK &&
    document.metadata["sourceEntityId"] === bookId &&
    document.metadata["attachmentType"] === BOOK_EPUB_ATTACHMENT
  );
}

/**
 * Keep each public book's EPUB as a document: made again when the book or
 * one of its sections changes, withdrawn from the public when its book or
 * the last section they can read is, and removed with its book. An EPUB that
 * was being made meanwhile is held to the same once it is stored. One whose
 * readers a person chose keeps them: only what is withdrawn here is given
 * back once the public can read the book again. A brain without the document type keeps none.
 *
 * The render job decides whether anything changed, from the key the book's
 * EPUB names: a change only asks. The queue skips an ask behind a pending
 * one, so an import of a thousand sections asks once.
 */
export function keepBookEpubs(runtime: KeeperRuntime): void {
  const keepsDocuments = (): boolean =>
    runtime.entityReads.hasEntityType(DOCUMENT);

  /** The book's EPUB document as stored, whoever may read it. */
  const stored = async (bookId: string): Promise<StoredEpub | null> => {
    const epub = await runtime.entityMutations.getEntityWriteSnapshot({
      entityType: DOCUMENT,
      id: bookEpubDocumentId(bookId),
      visibilityScope: internalFullScope(
        "the book's own EPUB, kept whoever may read it",
      ),
      source: true,
    });
    return epub && isBookEpub(epub.entity, bookId) ? epub : null;
  };

  /** Over the version read alone: one changed since is settled from there. */
  const write = async (
    { entity, revision }: StoredEpub,
    changed: Partial<Pick<StoredEpub["entity"], "visibility" | "metadata">>,
  ): Promise<void> => {
    await runtime.entityWrites.updateEntity({
      entity: { ...entity, ...changed },
      options: {
        conditionalWrite: { expectedRevision: revision },
        carriesNoReadContent: true,
      },
    });
  };

  /** A book the public can no longer read keeps its EPUB out of their reach. */
  const withdraw = async (bookId: string): Promise<void> => {
    const epub = await stored(bookId);
    if (!epub || !keptFileMachine.can(keptFileState(epub.entity), "withdraw"))
      return;
    await write(epub, {
      visibility: "restricted",
      metadata: { ...epub.entity.metadata, withdrawn: true },
    });
  };

  /** Its readers changed after it was withdrawn: it is not any more. */
  const endWithdrawal = async (bookId: string): Promise<void> => {
    const epub = await stored(bookId);
    if (!epub) return;
    const { withdrawn, ...metadata } = epub.entity.metadata;
    if (withdrawn !== undefined) await write(epub, { metadata });
  };

  const remove = async (bookId: string): Promise<void> => {
    if (!(await stored(bookId))) return;
    await runtime.entityWrites.deleteEntity({
      entityType: DOCUMENT,
      id: bookEpubDocumentId(bookId),
    });
  };

  /**
   * The book, when the public can read it and its text. Otherwise its EPUB
   * goes out of their reach, or goes with the book.
   */
  const readable = async (
    bookId: string,
  ): Promise<Awaited<
    ReturnType<KeeperRuntime["entityReads"]["getEntity"]>
  > | null> => {
    // Read as the public reads: a book they cannot see has no public EPUB.
    const book = await runtime.entityReads.getEntity({
      entityType: BOOK,
      id: bookId,
    });
    if (!book) {
      const exists = await runtime.entityReads.getEntityRaw({
        entityType: BOOK,
        id: bookId,
        visibilityScope: internalFullScope(
          "whether a book the public cannot read still exists",
        ),
      });
      await (exists ? withdraw(bookId) : remove(bookId));
      return null;
    }
    const sections = await runtime.entityReads.countEntities({
      entityType: BOOK_SECTION,
      options: {
        filter: { metadataPrefix: { slug: bookSectionSlugPrefix(bookId) } },
      },
    });
    if (sections > 0) return book;
    // A book without sections has no text to carry.
    await withdraw(bookId);
    return null;
  };

  const keep = async (bookId: string): Promise<void> => {
    if (!keepsDocuments()) return;
    const book = await readable(bookId);
    if (!book) return;
    await runtime.jobs.enqueue(
      documentKeepJobContract,
      {
        sourceEntityType: BOOK,
        sourceEntityId: bookId,
        attachmentType: BOOK_EPUB_ATTACHMENT,
        documentId: bookEpubDocumentId(bookId),
        filename: `${bookId}.epub`,
        ...(typeof book.metadata["title"] === "string" && {
          title: book.metadata["title"],
        }),
        visibility: "public",
      },
      {
        options: {
          source: BOOK,
          metadata: { operationType: "content_operations" },
          deduplication: "skip",
          deduplicationKey: `book-epub:${bookId}`,
        },
      },
    );
  };

  /** A refused ask is kept: the change is not announced again. */
  const ask = (bookId: string): Promise<void> =>
    runtime.retries.run(
      () => keep(bookId),
      `keep the EPUB of ${bookId}`,
      `book-epub:${bookId}`,
    );

  const askAll = async (): Promise<void> => {
    if (!keepsDocuments()) return;
    const books = await runtime.entityReads.listEntities({
      entityType: BOOK,
      options: {
        limit: BOOK_LIMIT,
        filter: {
          visibilityScope: internalFullScope(
            "every book, to keep or withdraw its EPUB",
          ),
        },
      },
    });
    // An EPUB may have outlived its book.
    const kept = await runtime.entityReads.listEntities({
      entityType: DOCUMENT,
      options: {
        limit: BOOK_LIMIT,
        filter: {
          metadata: {
            sourceEntityType: BOOK,
            attachmentType: BOOK_EPUB_ATTACHMENT,
          },
          visibilityScope: internalFullScope(
            "every book's EPUB, to remove one whose book is gone",
          ),
        },
      },
    });
    const ids = new Set([
      ...books.map((book) => book.id),
      ...kept.flatMap((document) => bookOfEpub(document) ?? []),
    ]);
    await Promise.all([...ids].map(ask));
  };

  for (const channel of [
    entityCreatedChannel,
    entityUpdatedChannel,
    entityDeletedChannel,
  ]) {
    // Execution listeners run in both processes, exactly once: an import in
    // the worker asks as an edit in the web process does.
    runtime.listen(
      channel,
      async ({ payload: change }) => {
        if (change.entityType === BOOK) {
          await ask(change.entityId);
          return;
        }
        if (change.entityType === DOCUMENT) {
          const epubOf = change.entity && bookOfEpub(change.entity);
          const ended =
            change.entity?.metadata["withdrawn"] === true &&
            keptFileState(change.entity) !== "withdrawn";
          // Its book may have been hidden or deleted while it was made.
          if (epubOf)
            await runtime.retries.run(
              async () => {
                if (ended) await endWithdrawal(epubOf);
                await readable(epubOf);
              },
              `hold the EPUB of ${epubOf} to what the public may read`,
              `book-epub-stored:${epubOf}`,
            );
          return;
        }
        if (change.entityType !== BOOK_SECTION) return;
        const bookId = bookOfSection(
          change.entity?.metadata ?? change.previousMetadata,
        );
        // A section that no longer says whose it was: ask for every book.
        await (bookId ? ask(bookId) : askAll());
      },
      { mode: "execution" },
    );
  }
  // Books stored before their EPUBs were kept, or changed while the brain
  // was down, are asked for once the content has settled.
  runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () => {
    if (!keepsDocuments()) {
      runtime.logger.warn(
        "This brain has books but no document type: no book has an EPUB. Add the document capability to keep them.",
      );
      return;
    }
    await askAll();
  });
}
