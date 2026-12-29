import type { PublishMediaData } from "@brains/contracts";
import { renderEpub } from "@brains/media-page-composer";
import type {
  AttachmentProvider,
  MediaAttachmentContext,
} from "@brains/sdk/entities";
import { computeContentHash } from "@brains/utils/hash";
import { groupContinuations } from "../datasources/book-datasource";
import { parseBookData, parseBookSectionData } from "./book-records";
import { bookSchema, type BookWithData } from "../schemas/book";
import {
  bookSectionSchema,
  type BookSectionWithData,
} from "../schemas/book-section";
import { bookHref, licenseLabel } from "../templates/book-design";
import { bookSectionSlugPrefix } from "./slugs";

/** The registered book view an EPUB is rendered from. */
export const BOOK_EPUB_TEMPLATE = "book:epub";

/** The attachment a book declares: itself as an EPUB. */
export const BOOK_EPUB_ATTACHMENT = "epub";

/**
 * Raised when the EPUB a book renders to changes for the same text, so every
 * kept EPUB is made again.
 */
const BOOK_EPUB_RENDERING = "1";

/** The longest id a document may have; a longer one is renamed when stored. */
const DOCUMENT_ID_MAX_LENGTH = 80;

/**
 * The one document a book's EPUB is kept as: `<book>-epub`. A book whose
 * name would run past a document id's length is cut and told apart by a
 * hash of its whole name, so the id asked for is the id stored and found.
 */
export function bookEpubDocumentId(bookId: string): string {
  const id = `${bookId}-epub`;
  if (id.length <= DOCUMENT_ID_MAX_LENGTH) return id;
  const suffix = `-${computeContentHash(bookId).slice(0, 10)}-epub`;
  const head = bookId
    .slice(0, DOCUMENT_ID_MAX_LENGTH - suffix.length)
    .replace(/-+$/, "");
  return `${head}${suffix}`;
}

/** Where a book's EPUB sits in a built site, beside its title page. */
export function bookEpubPath(book: BookWithData): string {
  return `${bookHref(book).slice(1)}.epub`;
}

/** A public book and its entries in reading order, as stored. */
interface BookText {
  book: BookWithData;
  entries: BookSectionWithData[];
}

/**
 * A book's text as its EPUB carries it. Undefined for a book the public
 * cannot read, and for one with no sections: neither has an EPUB.
 */
async function readBookText(
  reads: MediaAttachmentContext["entityService"],
  bookId: string,
): Promise<BookText | undefined> {
  // As stored: a book's colophon and a section's headings are in its file.
  const stored = await reads.getEntity({
    entityType: "book",
    id: bookId,
    source: true,
  });
  if (!stored) return undefined;
  const sections = await reads.listEntities({
    entityType: "book-section",
    options: {
      // A book's sections share its slug prefix, which the store reads as an
      // index range: the cost of the book, not of every book's sections.
      metadataPrefix: { slug: bookSectionSlugPrefix(bookId) },
      sortFields: [{ field: "order", direction: "asc" }],
      limit: 100000,
      source: true,
    },
  });
  if (sections.length === 0) return undefined;
  return {
    book: parseBookData(bookSchema.parse(stored)),
    entries: sections.map((entity) =>
      parseBookSectionData(bookSectionSchema.parse(entity)),
    ),
  };
}

/**
 * What a book's EPUB is made from, as one string that changes when the book
 * or any of its sections does, and when a section joins or leaves.
 */
function bookEpubKey({ book, entries }: BookText): string {
  return computeContentHash(
    [
      BOOK_EPUB_RENDERING,
      book.contentHash,
      ...entries.map((entry) => `${entry.id}:${entry.contentHash}`),
    ].join("\n"),
  );
}

/** A book rendered from the book view to an EPUB: the same text, the same bytes. */
function renderBookEpub(
  views: MediaAttachmentContext["views"],
  { book, entries }: BookText,
): Uint8Array {
  const template = views.get(BOOK_EPUB_TEMPLATE);
  if (!template) throw new Error(`${BOOK_EPUB_TEMPLATE} is not registered`);
  const sections = groupContinuations(
    entries,
    new Set(book.frontmatter.continuations),
  );
  return renderEpub({
    template,
    content: {
      title: book.metadata.title,
      author: book.frontmatter.author,
      colophon: {
        author: book.frontmatter.author,
        year: book.frontmatter.year,
        edition: book.frontmatter.edition,
        source: book.frontmatter.source,
        attribution: book.frontmatter.attribution,
        license: licenseLabel(book),
      },
      sections: sections.map(([first, ...rest]) => ({
        title: first.metadata.title,
        headings: first.frontmatter.headings,
        body: [first, ...rest].map((entry) => entry.body.trim()).join("\n\n"),
      })),
    },
    metadata: {
      identifier: `urn:brains:book:${book.id}`,
      title: book.metadata.title,
      creator: book.frontmatter.author ?? undefined,
      language: "de",
      modified: book.updated.replace(/\.\d+Z$/, "Z"),
      source: book.frontmatter.source,
      rights:
        [licenseLabel(book), book.frontmatter.attribution]
          .filter((part): part is string => part !== null)
          .join(" · ") || undefined,
    },
  });
}

/**
 * A book as an EPUB, made from the public book and its sections. Its key
 * names all of them, so whoever keeps the EPUB makes it again when any
 * section changes, which the book's own record does not show.
 */
export function createBookEpubProvider(
  context: MediaAttachmentContext,
): AttachmentProvider {
  return {
    metadata: { outputEntityType: "document" },
    key: async ({ sourceEntityId }): Promise<string | undefined> => {
      const text = await readBookText(context.entityService, sourceEntityId);
      return text && bookEpubKey(text);
    },
    resolve: async ({
      sourceEntityId,
    }): Promise<PublishMediaData | undefined> => {
      const text = await readBookText(context.entityService, sourceEntityId);
      if (!text) return undefined;
      return {
        type: "document",
        data: renderBookEpub(context.views, text),
        mimeType: "application/epub+zip",
        filename: `${sourceEntityId}.epub`,
      };
    },
  };
}
