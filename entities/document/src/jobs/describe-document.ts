import {
  JobResult,
  documentDescribeJobContract,
  type DocumentDescribeJobInput,
} from "@brains/contracts";
import type { documentMetadataSchema } from "@brains/document";
import type {
  EntityDefinition,
  EntityJobDeclaration,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";

type DocumentDefinition = EntityDefinition<
  "document",
  typeof documentMetadataSchema
>;

/** One line in a list of documents; longer belongs in the document. */
export const DESCRIPTION_LIMIT = 160;

/** The opening the model reads: enough to say what a document is. */
const TEXT_READ_CHARS = 12_000;

export type DocumentDescribeResult =
  | { readonly entityId: string; readonly status: "described" | "kept" }
  | { readonly success: false; readonly error: string };

function prompt(title: string, text: string): string {
  return [
    `Write a one-line description of this document for a list of documents: one sentence, at most ${DESCRIPTION_LIMIT} characters, saying what it is and what it covers. Do not start with "This document". Write in the document's own language.`,
    `Title: ${title}`,
    `Text:\n${text.slice(0, TEXT_READ_CHARS)}`,
  ].join("\n\n");
}

/** The description on one line, within the limit, cut at a word. */
export function descriptionFrom(written: string): string {
  const line = written.replace(/\s+/g, " ").trim();
  if (line.length <= DESCRIPTION_LIMIT) return line;
  const cut = line.slice(0, DESCRIPTION_LIMIT);
  const atWord = cut.slice(0, Math.max(cut.lastIndexOf(" "), 1));
  return `${atWord.replace(/[\s,;:.–—-]+$/, "")}…`;
}

/**
 * Write a document's one-line description from the text read from its file.
 * A description its owner wrote stays; a document with no text read gets
 * none.
 */
export function describeDocumentJob(
  document: () => DocumentDefinition,
): EntityJobDeclaration<typeof documentDescribeJobContract.input> {
  return contractJob(documentDescribeJobContract, {
    handle: async (context): Promise<DocumentDescribeResult> => {
      const { documentId }: DocumentDescribeJobInput = context.input;
      const runtime = entityRuntime(context);
      try {
        const stored = await runtime.assets.getStored(document(), documentId);
        if (!stored) return JobResult.failure(`No document ${documentId}`);
        if (stored.metadata.descriptionSource === "owner")
          return { entityId: documentId, status: "kept" };
        const fileText = await runtime.assets.text(document(), documentId);
        if (fileText?.status !== "read")
          return { entityId: documentId, status: "kept" };

        const { description: written } = await runtime.generateObject(
          prompt(
            stored.metadata.title ?? stored.metadata.filename,
            fileText.text,
          ),
          z.object({ description: z.string() }),
        );
        const description = descriptionFrom(written);
        if (!description) return { entityId: documentId, status: "kept" };

        // Read again: the owner may have written one while the model read,
        // and theirs stays.
        const current = await runtime.assets.getStored(document(), documentId);
        if (!current || current.metadata.descriptionSource === "owner")
          return { entityId: documentId, status: "kept" };
        await context.entities.update(document(), current, {
          metadata: {
            ...current.metadata,
            description,
            descriptionSource: "generated",
          },
        });
        return { entityId: documentId, status: "described" };
      } catch (error) {
        runtime.logger.warn("Document description failed", {
          documentId,
          error,
        });
        return JobResult.failure(error);
      }
    },
  });
}
