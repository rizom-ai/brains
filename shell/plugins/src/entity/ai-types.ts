import type { DefaultQueryResponse } from "@brains/contracts";
import type { ZodType } from "@brains/utils/zod";
import type {
  ImageBytes,
  ImageEditOptions,
  ImageGenerationOptions,
  ImageGenerationResult,
} from "@brains/ai-service";
import type { ContentGenerationConfig } from "../contracts/generation";

export type AIGenerationSchema<T> = ZodType<T>;

export interface IEntityAINamespace {
  query: (
    prompt: string,
    context?: Record<string, unknown>,
  ) => Promise<DefaultQueryResponse>;
  /**
   * Generate content from a template and parse the model output through
   * `schema`. The schema is required for the same reason generateObject takes
   * one: the model's output is untrusted, and a bare type parameter was a
   * claim nothing checked.
   */
  generate: <T>(
    config: ContentGenerationConfig,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ) => Promise<T>;
  generateObject: <T>(
    prompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ) => Promise<{ object: T }>;
  generateImage: (
    prompt: string,
    options?: ImageGenerationOptions,
  ) => Promise<ImageGenerationResult>;
  canGenerateImages: () => boolean;
  /** Redraw a picture following the prompt; throws when the image model cannot edit. */
  editImage: (
    image: ImageBytes,
    prompt: string,
    options?: ImageEditOptions,
  ) => Promise<ImageGenerationResult>;
  canEditImages: () => boolean;
  /** What the brain's image-reading model sees, following the instruction. */
  describeImage: (
    image: ImageBytes,
    instruction: string,
  ) => Promise<string | undefined>;
  canDescribeImages: () => boolean;
}
