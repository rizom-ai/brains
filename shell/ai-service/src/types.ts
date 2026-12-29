import type { LanguageModel } from "ai";
import type { ZodType } from "@brains/utils/zod";
import type { ProviderKeys } from "./providers";

export type ReasoningEffort =
  "none" | "low" | "medium" | "high" | "xhigh" | "max";

/**
 * AI model configuration
 */
export interface AIModelConfig {
  /** Text model — determines provider automatically. e.g. "gpt-4o-mini", "claude-haiku-4-5", "openai:gpt-4o" */
  model?: string;
  /** Image model — determines provider automatically. e.g. "gpt-image-2", "gemini-3-pro-image-preview" */
  imageModel?: string;
  /** Do not infer image access from a key intended for a different role. */
  disableDefaultImageModel?: boolean;
  /** Each provider's API key; a model runs only on a provider with one. */
  providerKeys?: ProviderKeys;
  temperature?: number;
  webSearch?: boolean;
  /** OpenAI reasoning effort. Ignored by providers that do not support it. */
  reasoningEffort?: ReasoningEffort;
  /** The model runtime serving `local:` models. */
  modelRuntimeUrl?: string;
  /** A `local:` model that answers tool results in place of `model`. */
  answerModel?: string;
  /**
   * A `local:` model that sees images: it describes them for a model that
   * reads only text, and the model it names as `model` too sees them itself.
   */
  visionModel?: string;
}

export type AIModelConfigUpdate = Partial<AIModelConfig>;

export type AIGenerationSchema<T> = ZodType<T>;

/**
 * AI Service interface for generating text and structured objects
 */
export interface JudgeInput<T> {
  instruction: string;
  material: string;
  schema: AIGenerationSchema<T>;
  /** Cancel the underlying provider request. */
  signal?: AbortSignal;
}

export interface IAIService {
  generateText(
    systemPrompt: string,
    userPrompt: string,
    signal?: AbortSignal,
  ): Promise<{
    text: string;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  }>;

  generateObject<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): Promise<{
    object: T;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  }>;

  judge<T>(input: JudgeInput<T>): Promise<{
    verdict: T;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  }>;

  updateConfig(config: AIModelConfigUpdate): void;

  getConfig(): AIModelConfig;

  getModel(): LanguageModel;

  /** The model that answers tool results, when one is configured. */
  getAnswerModel?(): LanguageModel | undefined;

  /**
   * Generate an image from a text prompt
   */
  generateImage(
    prompt: string,
    options?: ImageGenerationOptions,
  ): Promise<ImageGenerationResult>;

  /**
   * Check if image generation is available (OpenAI or Google API key configured)
   */
  canGenerateImages(): boolean;

  /**
   * Redraw an image following the prompt (an OpenAI GPT Image model); throws
   * ImageEditUnavailableError when the image model cannot edit.
   */
  editImage?(
    image: ImageBytes,
    prompt: string,
    options?: ImageEditOptions,
  ): Promise<ImageGenerationResult>;

  /** Whether the image model can redraw an image it is given. */
  canEditImages?(): boolean;

  /** Whether a model can describe an image (see {@link describeImage}). */
  canDescribeImages?(): boolean;

  /**
   * What the vision model, or a cloud model that reads images, sees in an
   * image following the instruction; undefined when none can.
   */
  describeImage?(
    image: ImageBytes,
    instruction: string,
  ): Promise<string | undefined>;
}

/** An image's bytes and the media type they are. */
export interface ImageBytes {
  bytes: Uint8Array;
  mediaType: string;
}

/**
 * Aspect ratio for image generation
 */
export type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3" | "3:4";

/**
 * Options for image generation
 */
export interface ImageGenerationOptions {
  /** Aspect ratio for the generated image (default: "16:9") */
  aspectRatio?: AspectRatio;
  /** Cancel the underlying provider request. */
  signal?: AbortSignal;
}

/**
 * Result of image generation
 */
export interface ImageGenerationResult {
  /** Raw base64-encoded image data */
  base64: string;
  /** Data URL format: data:image/png;base64,... */
  dataUrl: string;
  /** What the call cost in micro-USD, measured from the provider's usage; absent when unknown. */
  costMicroUsd?: number;
}

/** The sizes an edited image comes back at. */
export type ImageEditSize = "1024x1024" | "1536x1024" | "1024x1536";

/**
 * Options for editing an image
 */
export interface ImageEditOptions {
  /** The size the redrawn image comes back at (default: "1024x1024") */
  size?: ImageEditSize;
  /** Cancel the underlying provider request. */
  signal?: AbortSignal;
}
