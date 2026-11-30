import { z } from "@brains/utils/zod";
import { defineJobContract, type JobContract } from "./job-contract";

type DocumentKeepJobInputSchema = z.ZodObject<{
  sourceEntityType: z.ZodString;
  sourceEntityId: z.ZodString;
  attachmentType: z.ZodString;
  documentId: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  visibility: z.ZodOptional<
    z.ZodEnum<{ public: "public"; shared: "shared"; restricted: "restricted" }>
  >;
}>;

/**
 * What another package asks the document type for when it keeps a file made
 * from one of its records current: the record, the attachment its type
 * declares, and the one document the file is kept as.
 */
export const documentKeepJobInputSchema: DocumentKeepJobInputSchema = z.object({
  sourceEntityType: z.string().min(1),
  sourceEntityId: z.string().min(1),
  attachmentType: z.string().min(1),
  /** The document the file is kept as: made again over itself, never beside. */
  documentId: z.string().min(1),
  title: z.string().min(1).optional(),
  filename: z.string().min(1).optional(),
  /** Who may read the document; the source's own readers, as a rule. */
  visibility: z.enum(["public", "shared", "restricted"]).optional(),
});

export type DocumentKeepJobInput = z.output<typeof documentKeepJobInputSchema>;

/**
 * Keep the document made from a source record's attachment current. The
 * document type's `document:generate` job runs it: the attachment is made
 * again when the key its provider names has changed, and reused otherwise.
 */
export const documentKeepJobContract: JobContract<DocumentKeepJobInputSchema> =
  defineJobContract({
    type: "document:generate",
    input: documentKeepJobInputSchema,
  });

type DocumentDescribeJobInputSchema = z.ZodObject<{ documentId: z.ZodString }>;

export const documentDescribeJobInputSchema: DocumentDescribeJobInputSchema =
  z.object({ documentId: z.string().min(1) });

export type DocumentDescribeJobInput = z.output<
  typeof documentDescribeJobInputSchema
>;

/**
 * Write a document's one-line description from the text read from its file,
 * unless its owner wrote one.
 */
export const documentDescribeJobContract: JobContract<DocumentDescribeJobInputSchema> =
  defineJobContract({
    type: "document:describe",
    input: documentDescribeJobInputSchema,
  });
