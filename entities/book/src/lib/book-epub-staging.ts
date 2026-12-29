import { promises as fs } from "fs";
import { dirname, join } from "path";
import { siteBuildStagingContract } from "@brains/contracts";
import {
  assetRefSchema,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { parseBookData } from "./book-records";
import { bookSchema } from "../schemas/book";
import {
  BOOK_EPUB_ATTACHMENT,
  bookEpubDocumentId,
  bookEpubPath,
} from "./book-epub";

type StagingReads = Pick<
  ServiceRuntime["entityReads"],
  "getEntity" | "listEntities" | "hasEntityType" | "readAsset"
>;

/**
 * The EPUB kept for a public book, as the public reads it: the document made
 * from that book. Undefined while none is kept, on a brain that keeps no
 * documents, and for a document of the same name that is another file.
 */
export async function keptBookEpub(
  reads: Pick<StagingReads, "getEntity" | "hasEntityType">,
  bookId: string,
): Promise<{ content: string } | undefined> {
  if (!reads.hasEntityType("document")) return undefined;
  const document = await reads.getEntity({
    entityType: "document",
    id: bookEpubDocumentId(bookId),
    source: true,
  });
  if (document === null) return undefined;
  const { metadata, content } = document;
  const isThisBooks =
    metadata["sourceEntityType"] === "book" &&
    metadata["sourceEntityId"] === bookId &&
    metadata["attachmentType"] === BOOK_EPUB_ATTACHMENT;
  return isThisBooks && assetRefSchema.safeParse(content).success
    ? { content }
    : undefined;
}

/**
 * Every site build carries the EPUB kept for each public book beside its
 * title page. The build makes nothing: a book whose EPUB is not kept yet
 * has none in this build, and its page offers none.
 */
export function subscribeToBookEpubStaging(
  runtime: Pick<ServiceRuntime, "answer" | "entityReads">,
  logger: Logger,
): void {
  runtime.answer(
    siteBuildStagingContract,
    async ({ request: payload }) => {
      try {
        await writeBookEpubs(runtime.entityReads, payload.outputDir);
      } catch (error) {
        // A thrown error would be swallowed by the broadcast; reporting it fails
        // the build and keeps the previous generation, links and files intact.
        logger.error("Failed to write book EPUBs", error);
        payload.reportFailure(
          `Book EPUB staging failed: ${getErrorMessage(error)}`,
        );
      }
    },
    { everyProcess: true },
  );
}

async function writeBookEpubs(
  reads: StagingReads,
  outputDir: string,
): Promise<void> {
  const books = await reads.listEntities({
    entityType: "book",
    options: { limit: 1000, source: true },
  });
  for (const entity of books) {
    const book = parseBookData(bookSchema.parse(entity));
    const kept = await keptBookEpub(reads, book.id);
    if (!kept) continue;
    const file = join(outputDir, bookEpubPath(book));
    await fs.mkdir(dirname(file), { recursive: true });
    await fs.writeFile(
      file,
      await reads.readAsset(assetRefSchema.parse(kept.content)),
    );
  }
}
