import type {
  ActorRef,
  AnswerReaders,
  ContentVisibility,
  EntityContentForm,
} from "@brains/contracts";
import type { EnqueueJobRouting } from "@brains/job-queue";
import { z } from "@brains/utils/zod";

/**
 * Normalized system_create input shape used by plugin create interceptors.
 */
export interface CreateCoverImageInput {
  generate?: boolean | undefined;
  prompt?: string | undefined;
}

export interface CreateFromAttachmentInput {
  kind: "entity-attachment";
  sourceEntityType: string;
  sourceEntityId: string;
  attachmentType: string;
}

export interface CreateFromUploadInput {
  kind: "upload";
  id: string;
}

export interface CreateFromConversationMessageInput {
  kind: "conversation-message";
  messageId?: string | undefined;
}

export type CreateFromInput =
  | CreateFromAttachmentInput
  | CreateFromUploadInput
  | CreateFromConversationMessageInput;

export type CreateTransform = "extract-markdown" | "preserve";

export interface CreateInput {
  entityType: string;
  prompt?: string;
  title?: string;
  visibility?: ContentVisibility;
  content?: string;
  /**
   * What `content` holds: the new entity's body (the default), never read
   * for frontmatter, or a whole document whose frontmatter states its
   * fields, as a pasted document or an uploaded file is.
   */
  contentForm?: EntityContentForm;
  url?: string;
  from?: CreateFromInput;
  transform?: CreateTransform;
  replace?: boolean;
  sourceEntityType?: string;
  sourceEntityId?: string;
  sourceEntityIds?: string[];
  targetEntityType?: string;
  targetEntityId?: string;
  coverImage?: boolean | CreateCoverImageInput;
  /**
   * Frontmatter fields the caller states for the new entity that are not part
   * of its source text, such as the original publication date of an essay.
   */
  fields?: Record<string, unknown>;
}

/**
 * Minimal caller context forwarded to plugin create interceptors.
 */
export interface CreateExecutionContext {
  interfaceType: string;
  actor: ActorRef;
  /** What the create may read and show; absent reads as public, failing closed. */
  userPermissionLevel?: "admin" | "trusted" | "public";
  /** The caller's own level in a shared place, which only authorizes: see ToolContext. */
  actorPermissionLevel?: "admin" | "trusted" | "public";
  /** The conversation the create was asked for in, when it was asked in one. */
  conversationId?: string;
  channelId?: string;
  channelName?: string;
  /** Who reads the answer there: see ToolContext. */
  readers?: AnswerReaders;
}

/**
 * Result returned to system_create when a plugin fully handles creation.
 */
export const createResultAttachmentSchema: z.ZodObject<{
  mediaType: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodOptional<z.ZodString>;
  previewUrl: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  sizeBytes: z.ZodOptional<z.ZodNumber>;
  source: z.ZodOptional<
    z.ZodObject<{
      entityType: z.ZodOptional<z.ZodString>;
      entityId: z.ZodOptional<z.ZodString>;
      attachmentType: z.ZodOptional<z.ZodString>;
    }>
  >;
}> = z.object({
  mediaType: z.string(),
  url: z.string(),
  downloadUrl: z.string().optional(),
  previewUrl: z.string().optional(),
  filename: z.string().optional(),
  sizeBytes: z.number().optional(),
  source: z
    .object({
      entityType: z.string().optional(),
      entityId: z.string().optional(),
      attachmentType: z.string().optional(),
    })
    .optional(),
});

export type CreateResultAttachment = z.infer<
  typeof createResultAttachmentSchema
>;

export type CreateResult =
  | {
      success: true;
      data: {
        entityId?: string;
        jobId?: string;
        status: string;
        attachment?: CreateResultAttachment;
      };
    }
  | {
      success: false;
      error: string;
    };

/**
 * What a create asks the user for before it is confirmed: a title or field
 * (`fields`), or where a deck's slides break (`slide-breaks`).
 */
export type CreateQuestion = "fields" | "slide-breaks";

/**
 * A type's check of a system_create before the user is asked to confirm it.
 * A save that needs an answer asks before the confirmation, so the user
 * answers once and approves once, seeing the complete save.
 */
export type CreateCheckResult =
  /** Ready to confirm, with what the type fills in: the title and fields it derived. */
  | { kind: "ready"; title?: string; fields?: Record<string, unknown> }
  /**
   * Ask the user first. `question` is put to the user as written;
   * `answerWith` tells the agent how to pass the answer, and stays with it.
   * The source text is pinned for the retry, so the answer cannot change it.
   */
  | {
      kind: "question";
      asks: CreateQuestion;
      question: string;
      answerWith: string;
    }
  /** The create cannot go ahead as given. */
  | { kind: "error"; error: string };

/**
 * Runs before system_create asks the user to confirm a create. It reads
 * and never writes: the confirmed create runs the type's interceptor.
 */
export type CreateCheck = (
  input: CreateInput,
  executionContext: CreateExecutionContext,
) => Promise<CreateCheckResult>;

/**
 * Plugin create interceptors can either fully handle creation,
 * or continue with a rewritten normalized input.
 */
export type CreateInterceptionResult =
  | { kind: "handled"; result: CreateResult }
  | { kind: "continue"; input: CreateInput };

export type CreateInterceptor = (
  input: CreateInput,
  executionContext: CreateExecutionContext,
) => Promise<CreateInterceptionResult>;

/**
 * How `system_generate` queues one entity type's `{type}:generation` job.
 *
 * It exists so a generation runs with the authority of the caller who asked
 * for it: a public-SDK entity type records that caller beside the job data
 * when the job is queued, and resolves them again when it runs, refusing one
 * who was revoked meanwhile. `system_generate` hands it the job data it built
 * (the allocated `entityId`, the prompt, any source and target) and the
 * caller's routing, and reports the job id it answers. A type that registers
 * none, such as a class-based one, is queued with that data as written.
 */
export type GenerationEnqueuer = (
  data: Record<string, unknown>,
  toolContext: NonNullable<EnqueueJobRouting["toolContext"]>,
) => Promise<string>;

export interface UploadSaveInput {
  upload: CreateFromUploadInput;
  title?: string;
  visibility?: ContentVisibility;
  /** The entry it is uploaded into; none for a file kept on its own. */
  targetEntityType?: string;
  /** None while that entry is new. */
  targetEntityId?: string;
}

export type UploadSaveHandler = (
  input: UploadSaveInput,
  executionContext: CreateExecutionContext,
) => Promise<CreateResult>;

export interface UploadSaveHandlerRegistration {
  entityType: string;
  mediaTypes: string[];
  /** The largest file the type takes; the endpoint's default when absent. */
  maxBytes?: number | undefined;
  handler: UploadSaveHandler;
}
