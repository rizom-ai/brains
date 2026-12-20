import type { CreateInput } from "@brains/entity-service";
import type { Tool } from "@brains/mcp-service";
import type { z } from "@brains/utils/zod";
import type { createInputSchema } from "./schemas";
import type { CreateInterceptor } from "./entity-create-pipeline";
import type { SystemServices } from "./types";
import type {
  buildEntityMutationEventContext,
  FailedCreateTarget,
} from "./tool-helpers";

export type CreateToolInput = z.infer<typeof createInputSchema>;

export type PreferredCreateSource = CreateToolInput["source"];

export type UploadRef = Extract<
  NonNullable<CreateInput["from"]>,
  { kind: "upload" }
>;

export type CreateToolContext = Parameters<Tool["handler"]>[1];
export type CreateEventContext = ReturnType<
  typeof buildEntityMutationEventContext
>;

export interface PreparedCreate {
  createInput: CreateInput;
  /** The source the confirmation replays, frozen to what it resolved to. */
  confirmationSource: PreferredCreateSource;
  interceptor: CreateInterceptor;
  eventContext: CreateEventContext;
  /** The uploaded file's name, when the source is an upload. */
  uploadFilename?: string;
  /** The upload this create saves, named in its result. */
  uploadId?: string;
  /** The failed placeholder this create replaces once confirmed. */
  replacesFailed?: FailedCreateTarget;
  uploadPreserve?: {
    upload: UploadRef;
    filename: string;
    mediaType: string;
    handler: NonNullable<
      ReturnType<SystemServices["entityRegistry"]["getUploadSaveHandler"]>
    >["handler"];
  };
}
