import {
  assertStoredDocumentContent,
  documentMetadataSchema,
  withDocumentOrigin,
} from "@brains/document";
import { readDocumentText } from "@brains/document/files";
import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { withUnpublishedStatuses } from "@brains/sdk/internal/entity-runtime";
import { documentCreateRouting } from "./create-routes";
import { describeDocumentJob } from "./jobs/describe-document";
import {
  generateDocumentJob,
  type DocumentGenerationHandlerDeps,
} from "./jobs/generate-document";

const DOCUMENT_INSTRUCTIONS =
  "Document entities store durable file artifacts such as PDFs. Uploaded PDFs are raw document files, not decks: preserve them with system_create upload transform preserve; asked to turn one into a note, import its text with system_create upload transform extract-markdown. Render PDF artifacts such as carousel or printable with system_generate operation.kind attachment.";

/**
 * A document: a durable file artifact such as a rendered PDF, its bytes kept
 * as a durable asset, its filename, page count and provenance beside them.
 */
export function documentEntity(
  deps: DocumentGenerationHandlerDeps = {},
): EntityDefinition<"document", typeof documentMetadataSchema> {
  // Its status records the file's making, not a publishing step: a stored
  // document is published, whatever path stored it and whether it records
  // a status, unless it is still rendering or its render failed.
  const document: EntityDefinition<"document", typeof documentMetadataSchema> =
    withUnpublishedStatuses(
      defineEntity({
        type: "document",
        purpose:
          "A durable rendered file artifact such as a printable or carousel PDF.",
        metadata: documentMetadataSchema,
        // A document stored before origins were declared reads with the one
        // its fields imply.
        metadataFrom: withDocumentOrigin,
        // An uploaded document is found by its text, read from the file: a
        // PDF's pages or an EPUB's sections, up to 200. A rendered one is a
        // view of an entry the brain already holds, and is not read.
        readText: {
          appliesTo: (metadata) => metadata.origin === "uploaded",
          read: (bytes) => readDocumentText(bytes),
        },
        config: {
          // Bytes live in asset rows; the text read from them is what search
          // and embeddings index.
          binaryStorage: "asset",
          projectionSource: false,
          projectionSourceRole: "excluded",
        },
        // A stored reference, an inline PDF stored before assets, or nothing
        // while pending; the filename, page count, dedup key and provenance
        // arrive beside them.
        markdown: {
          decode: ({ content }) => {
            assertStoredDocumentContent(content);
            return { content, metadata: {} };
          },
        },
        instructions: DOCUMENT_INSTRUCTIONS,
        create: documentCreateRouting,
        // The job writes the type it is declared on, once it is defined.
        jobs: {
          generate: generateDocumentJob(() => document, deps),
          describe: describeDocumentJob(() => document),
        },
      }),
      ["pending", "failed"],
    );
  return document;
}
