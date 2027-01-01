import { generateText, NoObjectGeneratedError, Output } from "ai";
import { describeModelFailure } from "./failure-log";
import { ReportedError } from "@brains/utils/error";
import { AIOutputValidationError } from "./errors";
import { refusedByProvider } from "./provider-declined";
import type { GenerationUsageMeter } from "./generation-usage-meter";
import type { LanguageModel } from "ai";
import type { Logger } from "@brains/utils/logger";
import type {
  AIGenerationSchema,
  AIModelConfig,
  AIModelConfigUpdate,
  IAIService,
  ImageBytes,
  ImageEditOptions,
  ImageGenerationOptions,
  ImageGenerationResult,
  JudgeInput,
} from "./types";
import {
  resolveTextModelCapabilities,
  type TextModelCapabilities,
} from "./provider-selection";
import {
  canGenerateImages,
  createProviderClients,
  getLanguageModel,
  type ProviderClients,
  type ProviderFetch,
} from "./provider-clients";
import { generateImageResult } from "./image-generation";
import { canEditImages, editImageResult } from "./image-edit";
import {
  getTextGenerationOptions,
  toTokenUsage,
  withAIModelDefaults,
  type TokenUsage,
} from "./generation-options";

/**
 * AI Service for generating responses using Vercel AI SDK
 */
export class AIService implements IAIService {
  private config: AIModelConfig;
  private logger: Logger;
  private readonly usage: GenerationUsageMeter | undefined;
  private readonly fetchFor: ProviderFetch | undefined;
  private providers: ProviderClients;
  private capabilities: TextModelCapabilities;
  private cachedModel: LanguageModel | null = null;
  private cachedAnswerModel: LanguageModel | null = null;
  private cachedVisionModel: LanguageModel | null = null;

  public static createFresh(
    config: AIModelConfig,
    logger: Logger,
    usage?: GenerationUsageMeter,
    fetchFor?: ProviderFetch,
  ): AIService {
    return new AIService(config, logger, usage, fetchFor);
  }

  private constructor(
    config: AIModelConfig,
    logger: Logger,
    usage?: GenerationUsageMeter,
    fetchFor?: ProviderFetch,
  ) {
    this.fetchFor = fetchFor;
    this.usage = usage;
    this.config = withAIModelDefaults(config);
    this.logger = logger.child("AIService");
    this.providers = createProviderClients({ ...this.config, fetchFor });
    this.capabilities = resolveTextModelCapabilities(this.config.model);
  }

  /**
   * Get the language model instance for the configured provider.
   */
  public getModel(): LanguageModel {
    // Without an answer model, a local model answers tool results itself.
    // A model named as the vision model too sees images itself; any other
    // is told what the vision model saw.
    const seesImages =
      this.config.visionModel !== undefined &&
      this.config.visionModel === this.config.model;
    this.cachedModel ??= getLanguageModel(
      this.providers,
      this.requireTextModel(),
      {
        ...(seesImages
          ? { readsImages: true }
          : { describeImagesWith: this.getVisionModel() }),
        answersWithoutThinking: !this.config.answerModel,
      },
    );
    return this.cachedModel;
  }

  /** The model that answers tool results, when one is configured. */
  public getAnswerModel(): LanguageModel | undefined {
    const answerModel = this.config.answerModel;
    if (!answerModel) return undefined;
    this.cachedAnswerModel ??= getLanguageModel(this.providers, answerModel, {
      describeImagesWith: this.getVisionModel(),
    });
    return this.cachedAnswerModel;
  }

  /** The model that describes images, when one is configured. */
  private getVisionModel(): LanguageModel | undefined {
    const visionModel = this.config.visionModel;
    if (!visionModel) return undefined;
    this.cachedVisionModel ??= getLanguageModel(this.providers, visionModel, {
      readsImages: true,
    });
    return this.cachedVisionModel;
  }

  /**
   * Generate text response
   */
  public async generateText(
    systemPrompt: string,
    userPrompt: string,
    signal?: AbortSignal,
  ): Promise<{
    text: string;
    usage: TokenUsage;
  }> {
    signal?.throwIfAborted();
    const measurement = this.usage?.begin(this.writingModelId());
    if (measurement)
      signal = signal
        ? AbortSignal.any([signal, measurement.signal])
        : measurement.signal;
    this.logger.debug("Generating text response", {
      model: this.config.model,
    });

    try {
      const result = await generateText({
        model: this.getWritingModel(),
        instructions: systemPrompt,
        prompt: userPrompt,
        ...(measurement ? { maxRetries: 0 } : {}),
        ...(signal ? { abortSignal: signal } : {}),
        ...getTextGenerationOptions(
          this.config,
          this.capabilities.provider,
          this.capabilities.supportsTemperature,
        ),
      });

      measurement?.finish(result.usage);
      const usage = toTokenUsage(result.usage);

      this.logUsage("text_generation", usage);

      return { text: result.text, usage };
    } catch (error) {
      signal?.throwIfAborted();
      if (refusedByProvider(error)) measurement?.finish("refused");
      if (error instanceof ReportedError) throw error;
      this.logger.error("Failed to generate text", describeModelFailure(error));
      throw new Error("AI text generation failed", { cause: error });
    }
  }

  /**
   * Generate structured object response
   */
  public async generateObject<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: AIGenerationSchema<T>,
    signal?: AbortSignal,
  ): Promise<{
    object: T;
    usage: TokenUsage;
  }> {
    signal?.throwIfAborted();
    const measurement = this.usage?.begin(this.writingModelId());
    if (measurement)
      signal = signal
        ? AbortSignal.any([signal, measurement.signal])
        : measurement.signal;
    this.logger.debug("Generating structured response", {
      model: this.config.model,
    });

    try {
      const generationOptions = getTextGenerationOptions(
        this.config,
        this.capabilities.provider,
        this.capabilities.supportsTemperature,
      );
      const result = await generateText({
        model: this.getWritingModel(),
        instructions: systemPrompt,
        prompt: userPrompt,
        output: Output.object({ schema }),
        ...(measurement ? { maxRetries: 0 } : {}),
        ...(signal ? { abortSignal: signal } : {}),
        ...generationOptions,
        providerOptions: {
          ...generationOptions.providerOptions,
          anthropic: { structuredOutputMode: "jsonTool" },
        },
      });

      measurement?.finish(result.usage);
      const usage = toTokenUsage(result.usage);

      this.logUsage("object_generation", usage);

      return { object: result.output, usage };
    } catch (error) {
      signal?.throwIfAborted();
      if (refusedByProvider(error)) measurement?.finish("refused");
      if (error instanceof ReportedError) throw error;
      this.logger.error(
        "Failed to generate object",
        describeModelFailure(error),
      );
      if (NoObjectGeneratedError.isInstance(error)) {
        if (error.usage) measurement?.finish(error.usage);
        throw new AIOutputValidationError(error);
      }
      throw new Error("AI object generation failed", { cause: error });
    }
  }

  /**
   * Make a bounded schema-constrained judgment against supplied material.
   */
  public async judge<T>(input: JudgeInput<T>): Promise<{
    verdict: T;
    usage: TokenUsage;
  }> {
    const { object, usage } = await this.generateObject(
      "You are a careful judge. Answer only by filling the requested verdict schema. Do not author new source material; evaluate only the supplied material against the instruction.",
      [
        "## Judgment instruction",
        input.instruction,
        "",
        "## Material",
        input.material,
      ].join("\n"),
      input.schema,
      input.signal,
    );

    return { verdict: object, usage };
  }

  /**
   * Update configuration
   */
  public updateConfig(config: AIModelConfigUpdate): void {
    const previousModel = this.config.model;
    this.config = withAIModelDefaults({ ...this.config, ...config });
    const modelChanged = this.config.model !== previousModel;
    const keyFieldsChanged =
      config.providerKeys !== undefined ||
      config.modelRuntimeUrl !== undefined ||
      modelChanged;
    if (keyFieldsChanged) {
      this.providers = createProviderClients({
        ...this.config,
        fetchFor: this.fetchFor,
      });
      this.cachedModel = null;
    }
    // A local model is built with the answer and vision models it relies on.
    if (config.answerModel !== undefined || config.visionModel !== undefined) {
      this.cachedModel = null;
    }
    if (
      keyFieldsChanged ||
      config.answerModel !== undefined ||
      config.visionModel !== undefined
    ) {
      this.cachedAnswerModel = null;
    }
    if (keyFieldsChanged || config.visionModel !== undefined) {
      this.cachedVisionModel = null;
    }
    if (modelChanged) {
      this.capabilities = resolveTextModelCapabilities(this.config.model);
    }
    this.logger.info("AI configuration updated", {
      model: this.config.model,
    });
  }

  /**
   * Get current configuration
   */
  public getConfig(): AIModelConfig {
    return { ...this.config };
  }

  private get imageAccessDisabled(): boolean {
    return !!this.config.disableDefaultImageModel && !this.config.imageModel;
  }

  /**
   * Check if image generation is available
   */
  public canGenerateImages(): boolean {
    if (this.imageAccessDisabled) return false;
    return canGenerateImages(this.providers, this.config.imageModel);
  }

  /**
   * Generate an image from a text prompt
   */
  public async generateImage(
    prompt: string,
    options?: ImageGenerationOptions,
  ): Promise<ImageGenerationResult> {
    if (this.imageAccessDisabled)
      throw new Error("Select an image model first");
    return generateImageResult(
      prompt,
      this.config.imageModel,
      options,
      this.providers,
      this.logger,
    );
  }

  /** Whether the image model can redraw an image it is given. */
  public canEditImages(): boolean {
    if (this.imageAccessDisabled) return false;
    return canEditImages(this.providers, this.config.imageModel);
  }

  /** Redraw an image following the prompt. */
  public async editImage(
    image: ImageBytes,
    prompt: string,
    options?: ImageEditOptions,
  ): Promise<ImageGenerationResult> {
    if (this.imageAccessDisabled)
      throw new Error("Select an image model first");
    return editImageResult(
      image,
      prompt,
      this.config.imageModel,
      options ?? {},
      this.providers,
      this.logger,
    );
  }

  /**
   * The model that reads an image: the vision model, else the configured
   * model when it is a cloud model, which reads images itself. A local model
   * without a vision model sees none.
   */
  private getImageReader(): LanguageModel | undefined {
    const visionModel = this.getVisionModel();
    if (visionModel) return visionModel;
    return this.capabilities.provider === "local" ? undefined : this.getModel();
  }

  /** Whether a model can describe an image. */
  public canDescribeImages(): boolean {
    return this.getImageReader() !== undefined;
  }

  /**
   * What a model sees in an image, following the instruction: its trimmed
   * text, or undefined when no model reads images or it said nothing.
   */
  public async describeImage(
    image: ImageBytes,
    instruction: string,
  ): Promise<string | undefined> {
    const model = this.getImageReader();
    if (!model) return undefined;
    const result = await generateText({
      model,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: instruction },
            { type: "file", data: image.bytes, mediaType: image.mediaType },
          ],
        },
      ],
    });
    return result.text.trim() || undefined;
  }

  /**
   * Text and object generation choose no tools, so the answer model writes
   * them when one is set; the configured model keeps the agent's tool choice.
   */
  private getWritingModel(): LanguageModel {
    return this.getAnswerModel() ?? this.getModel();
  }

  private writingModelId(): string | undefined {
    return this.config.answerModel ?? this.config.model;
  }

  private logUsage(operation: string, usage: TokenUsage): void {
    this.logger.info("ai:usage", {
      operation,
      provider: this.capabilities.provider,
      model: this.writingModelId(),
      inputTokens: usage.promptTokens,
      outputTokens: usage.completionTokens,
    });
  }

  private requireTextModel(): string {
    if (!this.config.model) {
      throw new Error(
        "AI text model is not configured. Set a model in the brain definition or brain.yaml.",
      );
    }

    return this.config.model;
  }
}
