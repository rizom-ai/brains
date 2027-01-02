import { z } from "@brains/utils/zod";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { BaseEntity } from "./base-entity";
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
  /**
   * Who may read a new document, or one the brain withdrew before; the
   * source's own readers, as a rule. Any other keeps its readers.
   */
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

/**
 * Whether the public may read a file kept for them of another record: it is
 * `open` to them, `withdrawn` by the brain as they may no longer read what
 * it was made from, or `held` by a person who chose its readers.
 */
export type KeptFileState = "open" | "withdrawn" | "held";

/**
 * The steps the brain itself takes: it gives back to the public what it took
 * from them, and never what a person did.
 */
export const keptFileMachine: StateMachine<
  KeptFileState,
  "withdraw" | "reopen"
> = defineStateMachine({
  name: "kept file",
  initial: ["open", "held"],
  states: ["open", "withdrawn", "held"],
  steps: {
    withdraw: { from: ["open"], to: "withdrawn" },
    reopen: { from: ["withdrawn"], to: "open" },
  },
});

/**
 * The state a kept file is in. The brain marks a file it withdraws in its
 * metadata; one without the mark, or with other readers by now, is a
 * person's choice.
 */
export function keptFileState(
  file: Pick<BaseEntity, "visibility" | "groups" | "metadata">,
): KeptFileState {
  if (file.visibility === "public") return "open";
  return file.metadata["withdrawn"] === true &&
    file.visibility === "restricted" &&
    !file.groups?.length
    ? "withdrawn"
    : "held";
}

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
