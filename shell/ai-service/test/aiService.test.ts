import {
  describe,
  expect,
  it,
  beforeEach,
  mock,
  afterEach,
  spyOn,
} from "bun:test";
import { AIService } from "../src/aiService";
import { GenerationUsageMeter } from "../src/generation-usage-meter";
import { AIOutputValidationError } from "../src/errors";
import {
  createSilentLogger,
  createTestLogger,
  caughtError,
} from "@brains/test-utils";
import { LogLevel } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import * as ai from "ai";
import type { LanguageModelUsage } from "ai";
import * as anthropicSdk from "@ai-sdk/anthropic";
import * as openaiSdk from "@ai-sdk/openai";

// Valid 1x1 PNG image as base64
const VALID_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const DEFAULT_TEXT_MODEL = "claude-haiku-4-5";
const ANTHROPIC_KEYS = { anthropic: "sk-ant-test" };
const OPENAI_KEYS = { openai: "sk-proj-test" };
const GOOGLE_KEYS = { google: "AIzatest" };

function usage(inputTokens: number, outputTokens: number): LanguageModelUsage {
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    inputTokenDetails: {
      noCacheTokens: inputTokens,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    },
    outputTokenDetails: { textTokens: outputTokens, reasoningTokens: 0 },
  };
}

/**
 * An SDK call result carrying only the fields these tests assert on.
 *
 * The AI SDK results also declare reasoning, finishReason, warnings, request,
 * response, providerMetadata and more. None of that is what the service under
 * test reads, and writing it out at every call site would bury the fields
 * that matter.
 *
 * The widening lives here so it is named once, and the fields stay typed: a
 * drift in the text, object, image or usage shape still fails to compile,
 * which is how the missing per-modality token details were found.
 */
function sdkResult<F extends (...args: never[]) => PromiseLike<unknown>>(
  fields: Partial<Awaited<ReturnType<F>>>,
): Awaited<ReturnType<F>> {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- deliberate; the comment above explains why
  return fields as Awaited<ReturnType<F>>;
}

/**
 * A stand-in for generateText. generateText is generic over its tools and
 * output; the stand-in answers every instantiation from one function.
 */
function fakeGenerateText(
  respond: (
    settings: Parameters<typeof ai.generateText>[0],
  ) => Awaited<ReturnType<typeof ai.generateText>>,
): typeof ai.generateText {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- deliberate; the comment above explains why
  return (async (settings: Parameters<typeof ai.generateText>[0]) =>
    respond(settings)) as typeof ai.generateText;
}

/** What generateText returns for a call with structured output. */
function objectResult<T>(
  object: T,
  objectUsage: LanguageModelUsage,
): Awaited<ReturnType<typeof ai.generateText>> {
  return sdkResult<typeof ai.generateText>({
    output: object,
    usage: objectUsage,
  });
}

/** The real provider model the service hands to the SDK call. */
function providerModel(provider: string, modelId: string): unknown {
  return expect.objectContaining({
    provider: expect.stringContaining(provider),
    modelId,
  });
}

describe("AIService", () => {
  let logger: ReturnType<typeof createSilentLogger>;
  // The SDK calls are spied on the real module namespace and restored after
  // each test. mock.module would replace the "ai" module for every later test
  // file in the same process, and bun cannot undo it.
  let generateTextSpy: ReturnType<typeof spyOn<typeof ai, "generateText">>;
  // Structured output is a generateText call with an output setting; this
  // names the same spy where a test is about object generation.
  let generateObjectSpy: ReturnType<typeof spyOn<typeof ai, "generateText">>;
  let generateImageSpy: ReturnType<typeof spyOn<typeof ai, "generateImage">>;
  let createAnthropicSpy: ReturnType<
    typeof spyOn<typeof anthropicSdk, "createAnthropic">
  >;
  let createOpenAISpy: ReturnType<
    typeof spyOn<typeof openaiSdk, "createOpenAI">
  >;

  it("reports auxiliary generation through the host meter and scopes provider retries and cancellation", async () => {
    const meter = GenerationUsageMeter.createFresh();
    const service = AIService.createFresh(
      { model: "gpt-5.6-luna", providerKeys: { openai: "local-test-only" } },
      logger,
      meter,
    );
    generateObjectSpy.mockResolvedValueOnce(
      objectResult(
        { result: "yes" },
        {
          inputTokens: 10,
          outputTokens: 3,
          totalTokens: 13,
          inputTokenDetails: {
            noCacheTokens: 10,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
          },
          outputTokenDetails: { textTokens: 3, reasoningTokens: 0 },
        },
      ),
    );
    const measured = await meter.measure(() =>
      service.generateObject(
        "system",
        "question",
        z.object({ result: z.string() }),
      ),
    );
    expect(measured.settlement.usage).toMatchObject({
      modelCalls: 1,
      inputTokens: 10,
      outputTokens: 3,
    });
    expect(measured.settlement.cost).toMatchObject({
      state: "known",
      microUsd: 6,
    });
    expect(generateObjectSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        maxRetries: 0,
        abortSignal: expect.any(AbortSignal),
      }),
    );
    expect(generateObjectSpy.mock.calls[0]?.[0].abortSignal?.aborted).toBe(
      true,
    );
    generateObjectSpy.mockClear();
    await service.generateObject(
      "system",
      "ordinary",
      z.object({ result: z.string() }),
    );
    expect(generateObjectSpy.mock.calls[0]?.[0].maxRetries).toBeUndefined();
  });

  it("retains an unreported auxiliary attempt as unknown cost", async () => {
    const meter = GenerationUsageMeter.createFresh();
    const service = AIService.createFresh(
      { model: "gpt-5.6-luna", providerKeys: { openai: "local-test-only" } },
      logger,
      meter,
    );
    generateObjectSpy.mockRejectedValueOnce(new Error("Provider failed"));
    const measured = await meter.measure(async () => {
      const failure = await service
        .generateObject("system", "question", z.object({ result: z.string() }))
        .catch(caughtError);
      expect(caughtError(failure).message).toBe("AI object generation failed");
    });
    expect(measured.settlement.usage.modelCalls).toBe(1);
    expect(measured.settlement.cost).toEqual({
      state: "unknown",
      reason: "missing-usage",
    });
  });

  it("charges nothing for an auxiliary call the provider refused", async () => {
    const meter = GenerationUsageMeter.createFresh();
    const service = AIService.createFresh(
      { model: "gpt-5.6-luna", providerKeys: { openai: "local-test-only" } },
      logger,
      meter,
    );
    const refusal = new ai.APICallError({
      message: "Too many requests",
      url: "https://provider.test",
      requestBodyValues: {},
      statusCode: 429,
    });
    generateTextSpy.mockRejectedValue(refusal);
    const measured = await meter.measure(async () => {
      await service.generateText("system", "question").catch(caughtError);
      await service
        .generateObject("system", "question", z.object({ result: z.string() }))
        .catch(caughtError);
    });
    expect(measured.settlement.cost).toMatchObject({
      state: "known",
      microUsd: 0,
    });
  });

  beforeEach(() => {
    logger = createSilentLogger();

    generateTextSpy = spyOn(ai, "generateText").mockImplementation(
      fakeGenerateText((settings) =>
        settings.output
          ? objectResult({ result: "structured data" }, usage(15, 25))
          : sdkResult<typeof ai.generateText>({
              text: "Generated text response",
              usage: usage(10, 20),
            }),
      ),
    );
    generateObjectSpy = generateTextSpy;
    generateImageSpy = spyOn(ai, "generateImage").mockResolvedValue(
      sdkResult<typeof ai.generateImage>({
        image: new ai.DefaultGeneratedFile({
          data: VALID_PNG_BASE64,
          mediaType: "image/png",
        }),
        images: [
          new ai.DefaultGeneratedFile({
            data: VALID_PNG_BASE64,
            mediaType: "image/png",
          }),
        ],
        usage: {
          inputTokens: undefined,
          outputTokens: undefined,
          totalTokens: undefined,
        },
        providerMetadata: {},
      }),
    );
    // Provider factories run for real: they only build model handles, and the
    // spies record which key each one was built with.
    createAnthropicSpy = spyOn(anthropicSdk, "createAnthropic");
    createOpenAISpy = spyOn(openaiSdk, "createOpenAI");
  });

  afterEach(() => {
    mock.restore();
  });

  describe("Configuration", () => {
    it("should not invent a default text model", () => {
      const service = AIService.createFresh({}, logger);
      const config = service.getConfig();

      expect(config.model).toBeUndefined();
      expect(config.temperature).toBe(0.7);
    });

    it("should accept custom configuration", () => {
      const customConfig = {
        model: "claude-3-opus-20240229",
        temperature: 0.5,
        providerKeys: { anthropic: "test-key" },
      };

      const service = AIService.createFresh(customConfig, logger);
      const config = service.getConfig();

      expect(config.model).toBe(customConfig.model);
      expect(config.temperature).toBe(customConfig.temperature);
    });

    it("should update configuration", () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );

      service.updateConfig({
        model: "claude-3-haiku-20240307",
        temperature: 0.9,
      });

      const config = service.getConfig();
      expect(config.model).toBe("claude-3-haiku-20240307");
      expect(config.temperature).toBe(0.9);
    });

    it("should rebuild providers when configuration changes", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );

      service.updateConfig({
        providerKeys: { openai: "sk-openai" },
        model: "openai:gpt-4o-mini",
      });

      await service.generateText("System", "User");

      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          model: providerModel("openai", "gpt-4o-mini"),
        }),
      );
    });
  });

  describe("Text Generation", () => {
    it("should generate text successfully", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const systemPrompt = "You are a helpful assistant";
      const userPrompt = "Hello, world!";

      const result = await service.generateText(systemPrompt, userPrompt);

      expect(result.text).toBe("Generated text response");
      expect(result.usage).toEqual({
        promptTokens: 10,
        completionTokens: 20,
        totalTokens: 30,
      });

      // Verify the mock was called with correct parameters
      expect(generateTextSpy).toHaveBeenCalledWith({
        model: providerModel("anthropic", DEFAULT_TEXT_MODEL),
        instructions: systemPrompt,
        prompt: userPrompt,
        temperature: 0.7,
      });
    });

    it("should pass cancellation to the text provider", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const signal = new AbortController().signal;

      await service.generateText("System", "User", signal);

      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ abortSignal: signal }),
      );
    });

    it("should preserve the abort reason", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const controller = new AbortController();
      const reason = new Error("request cancelled");
      generateTextSpy.mockImplementationOnce(() => {
        controller.abort(reason);
        return Promise.reject(reason);
      });

      await expect(
        service.generateText("System", "User", controller.signal),
      ).rejects.toBe(reason);
    });

    it("should emit ai:usage log entry with token counts", async () => {
      const testLogger = createTestLogger(LogLevel.INFO);
      // Spy on child so child logger calls inherit the spy
      const childLogger = testLogger.child("AIService");
      const childSpy = spyOn(childLogger, "info");
      const childMock = spyOn(testLogger, "child").mockReturnValue(childLogger);

      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        testLogger,
      );
      await service.generateText("System", "User");

      const usageCall = childSpy.mock.calls.find(
        (call) => call[0] === "ai:usage",
      );
      expect(usageCall).toBeDefined();
      expect(usageCall?.[1]).toMatchObject({
        operation: "text_generation",
        inputTokens: 10,
        outputTokens: 20,
      });

      childSpy.mockRestore();
      childMock.mockRestore();
    });

    it("should use Anthropic provider when model is claude", async () => {
      const service = AIService.createFresh(
        { providerKeys: { anthropic: "test-key" }, model: "claude-haiku-4-5" },
        logger,
      );

      await service.generateText("System", "User");

      expect(createAnthropicSpy).toHaveBeenCalledWith({
        apiKey: "test-key",
      });
    });

    it("should handle generation errors", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const error = new Error("Generation failed");

      generateTextSpy.mockRejectedValueOnce(error);

      await expect(service.generateText("System", "User")).rejects.toThrow(
        "AI text generation failed",
      );
    });

    it("should respect a custom temperature", async () => {
      const service = AIService.createFresh(
        {
          model: DEFAULT_TEXT_MODEL,
          providerKeys: ANTHROPIC_KEYS,
          temperature: 0.3,
        },
        logger,
      );

      await service.generateText("System", "User");

      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ temperature: 0.3 }),
      );
    });

    it("should use the default temperature when none is specified", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );

      await service.generateText("System", "User");

      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.objectContaining({ temperature: 0.7 }),
      );
    });

    // The AI SDK does not read maxTokens: an output cap is maxOutputTokens.
    // Passing it configures nothing.
    it("passes no setting the AI SDK does not read", async () => {
      const service = AIService.createFresh(
        {
          model: DEFAULT_TEXT_MODEL,
          providerKeys: ANTHROPIC_KEYS,
        },
        logger,
      );

      await service.generateText("System", "User");
      await service.generateObject("System", "User", z.object({}));

      expect(generateTextSpy).toHaveBeenCalledTimes(2);
      for (const [settings] of generateTextSpy.mock.calls) {
        expect(settings).not.toHaveProperty("maxTokens");
      }
    });

    it("should strip explicit provider prefix before passing model to SDK", async () => {
      const service = AIService.createFresh(
        { providerKeys: OPENAI_KEYS, model: "openai:gpt-4o-mini" },
        logger,
      );

      await service.generateText("System", "User");

      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          model: providerModel("openai", "gpt-4o-mini"),
        }),
      );
    });

    it("should omit temperature for OpenAI reasoning models", async () => {
      const service = AIService.createFresh(
        { model: "gpt-6-luna", temperature: 0.3, providerKeys: OPENAI_KEYS },
        logger,
      );

      await service.generateText("System", "User");

      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.not.objectContaining({ temperature: expect.anything() }),
      );
    });

    it("should pass configured reasoning effort to OpenAI", async () => {
      const service = AIService.createFresh(
        {
          model: "gpt-5.6-luna",
          reasoningEffort: "low",
          providerKeys: OPENAI_KEYS,
        },
        logger,
      );

      await service.generateText("System", "User");

      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          providerOptions: {
            openai: {
              reasoningEffort: "low",
              forceReasoning: true,
              reasoningSummary: null,
            },
          },
        }),
      );
    });
  });

  describe("Judgment", () => {
    it("should generate a schema-constrained verdict from instruction and material", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const schema = z.object({ met: z.boolean(), reason: z.string() });
      generateObjectSpy.mockResolvedValueOnce(
        objectResult(
          { met: true, reason: "Evidence satisfies the goal." },
          {
            inputTokens: 8,
            outputTokens: 5,
            totalTokens: 13,
            // LanguageModelUsage carries per-modality detail; the loose spy type
            // this replaces let these stubs omit it entirely.
            inputTokenDetails: {
              noCacheTokens: 8,
              cacheReadTokens: 0,
              cacheWriteTokens: 0,
            },
            outputTokenDetails: { textTokens: 5, reasoningTokens: 0 },
          },
        ),
      );

      const result = await service.judge({
        instruction: "Decide whether the goal is met.",
        material: "The KB contains the requested fact.",
        schema,
      });

      expect(result.verdict).toEqual({
        met: true,
        reason: "Evidence satisfies the goal.",
      });
      expect(generateObjectSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          instructions: expect.stringContaining("careful judge"),
          prompt: expect.stringContaining("Decide whether the goal is met."),
          output: expect.anything(),
        }),
      );
    });

    it("should pass cancellation to the object provider", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const schema = z.object({ met: z.boolean() });
      const signal = new AbortController().signal;
      generateObjectSpy.mockResolvedValueOnce(
        objectResult(
          { met: true },
          {
            inputTokens: 1,
            outputTokens: 1,
            totalTokens: 2,
            inputTokenDetails: {
              noCacheTokens: 1,
              cacheReadTokens: 0,
              cacheWriteTokens: 0,
            },
            outputTokenDetails: { textTokens: 1, reasoningTokens: 0 },
          },
        ),
      );

      await service.judge({
        instruction: "Judge this.",
        material: "Evidence.",
        schema,
        signal,
      });

      expect(generateObjectSpy).toHaveBeenCalledWith(
        expect.objectContaining({ abortSignal: signal }),
      );
    });
  });

  describe("Object Generation", () => {
    const testSchema = z.object({
      result: z.string(),
    });

    it("should generate structured object successfully", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const systemPrompt = "Generate structured data";
      const userPrompt = "Create an object";

      const result = await service.generateObject(
        systemPrompt,
        userPrompt,
        testSchema,
      );

      expect(result.object).toEqual({ result: "structured data" });
      expect(result.usage).toEqual({
        promptTokens: 15,
        completionTokens: 25,
        totalTokens: 40,
      });

      // Verify the mock was called with correct parameters
      expect(generateObjectSpy).toHaveBeenCalledWith({
        model: providerModel("anthropic", DEFAULT_TEXT_MODEL),
        instructions: systemPrompt,
        prompt: userPrompt,
        output: expect.anything(),
        temperature: 0.7,
        providerOptions: {
          anthropic: { structuredOutputMode: "jsonTool" },
        },
      });
    });

    it("should handle object generation errors", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const error = new Error("Object generation failed");

      generateObjectSpy.mockRejectedValueOnce(error);

      await expect(
        service.generateObject("System", "User", testSchema),
      ).rejects.toThrow("AI object generation failed");
    });

    it("distinguishes invalid structured output from transient provider failures", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const invalid = new ai.NoObjectGeneratedError({
        text: "not valid JSON",
        response: {
          id: "response",
          timestamp: new Date(),
          modelId: DEFAULT_TEXT_MODEL,
        },
        usage: {
          inputTokens: 1,
          outputTokens: 1,
          totalTokens: 2,
          inputTokenDetails: {
            noCacheTokens: 1,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
          },
          outputTokenDetails: { textTokens: 1, reasoningTokens: 0 },
        },
        finishReason: "stop",
      });
      generateObjectSpy.mockRejectedValueOnce(invalid);
      const result = await service
        .generateObject("System", "User", testSchema)
        .catch((error: unknown) => error);
      expect(result).toBeInstanceOf(AIOutputValidationError);
      expect(result).toMatchObject({ cause: invalid });
      const transient = new Error("Provider unavailable");
      generateObjectSpy.mockRejectedValueOnce(transient);
      const retryable = await service
        .generateObject("System", "User", testSchema)
        .catch((error: unknown) => error);
      expect(retryable).not.toBeInstanceOf(AIOutputValidationError);
      expect(retryable).toMatchObject({ cause: transient });
    });

    it("preserves cancellation rather than classifying it as invalid output", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const controller = new AbortController();
      const reason = new Error("cancelled");
      generateObjectSpy.mockImplementationOnce(async () => {
        controller.abort(reason);
        throw new Error("provider rejected aborted request");
      });
      const result = await service
        .generateObject("System", "User", testSchema, controller.signal)
        .catch((error: unknown) => error);
      expect(result).toBe(reason);
    });

    it("should respect configuration for object generation", async () => {
      const service = AIService.createFresh(
        {
          model: "claude-3-opus-20240229",
          temperature: 0.2,
          providerKeys: ANTHROPIC_KEYS,
        },
        logger,
      );

      await service.generateObject("System", "User", testSchema);

      expect(generateObjectSpy).toHaveBeenCalledWith(
        expect.objectContaining({ temperature: 0.2 }),
      );
    });

    it("should omit temperature for reasoning models during object generation", async () => {
      const service = AIService.createFresh(
        {
          model: "gpt-6-luna",
          providerKeys: OPENAI_KEYS,
          temperature: 0.2,
        },
        logger,
      );

      await service.generateObject("System", "User", testSchema);

      expect(generateObjectSpy).toHaveBeenCalledWith(
        expect.not.objectContaining({ temperature: expect.anything() }),
      );
    });

    it("should preserve OpenAI reasoning options for object generation", async () => {
      const service = AIService.createFresh(
        {
          model: "gpt-5.6-luna",
          reasoningEffort: "low",
          providerKeys: OPENAI_KEYS,
        },
        logger,
      );

      await service.generateObject("System", "User", testSchema);

      expect(generateObjectSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          providerOptions: {
            openai: {
              reasoningEffort: "low",
              forceReasoning: true,
              reasoningSummary: null,
            },
            anthropic: { structuredOutputMode: "jsonTool" },
          },
        }),
      );
    });
  });

  describe("Edge Cases", () => {
    it("should handle empty prompts", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );

      const result = await service.generateText("", "");

      expect(result.text).toBe("Generated text response");
      expect(generateTextSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          instructions: "",
          prompt: "",
        }),
      );
    });

    it("should handle very long prompts", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const longPrompt = "x".repeat(10000);

      const result = await service.generateText(longPrompt, longPrompt);

      expect(result.text).toBe("Generated text response");
    });

    it("should preserve original error messages", async () => {
      const service = AIService.createFresh(
        { model: DEFAULT_TEXT_MODEL, providerKeys: ANTHROPIC_KEYS },
        logger,
      );
      const customError = new Error("Custom API error");

      generateTextSpy.mockRejectedValueOnce(customError);

      await expect(service.generateText("System", "User")).rejects.toThrow(
        "AI text generation failed",
      );
    });
  });

  describe("Image Generation", () => {
    describe("canGenerateImages", () => {
      it("should return false when no image provider keys are set", () => {
        const service = AIService.createFresh({}, logger);
        expect(service.canGenerateImages()).toBe(false);
      });

      it("should return true when an OpenAI key is set", () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );
        expect(service.canGenerateImages()).toBe(true);
      });

      it("should return true when the image model's provider has a key", () => {
        const service = AIService.createFresh(
          {
            providerKeys: GOOGLE_KEYS,
            imageModel: "gemini-3-pro-image-preview",
          },
          logger,
        );
        expect(service.canGenerateImages()).toBe(true);
      });

      it("should return false when only another provider has a key", () => {
        const service = AIService.createFresh(
          { providerKeys: ANTHROPIC_KEYS },
          logger,
        );
        expect(service.canGenerateImages()).toBe(false);
      });
    });

    describe("canEditImages", () => {
      it("can edit with OpenAI's image model, and not with Google's", () => {
        expect(
          AIService.createFresh(
            { providerKeys: OPENAI_KEYS },
            logger,
          ).canEditImages(),
        ).toBe(true);
        expect(
          AIService.createFresh(
            {
              providerKeys: GOOGLE_KEYS,
              imageModel: "gemini-3-pro-image-preview",
            },
            logger,
          ).canEditImages(),
        ).toBe(false);
      });

      it("redraws a picture with the configured model, measured like a drawing", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        const result = await service.editImage(
          {
            bytes: Uint8Array.from(Buffer.from(VALID_PNG_BASE64, "base64")),
            mediaType: "image/png",
          },
          "Redraw as a print",
        );

        expect(result.base64).toBe(VALID_PNG_BASE64);
        const call = generateImageSpy.mock.calls.at(-1)?.[0];
        expect(call?.prompt).toEqual({
          text: "Redraw as a print",
          images: [expect.any(Uint8Array)],
        });
        expect(call?.size).toBe("1024x1024");
      });
    });

    describe("generateImage with OpenAI", () => {
      it("should generate image with default options", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        const result = await service.generateImage("A sunset");

        expect(result.base64).toBe(VALID_PNG_BASE64);
        expect(result.dataUrl).toBe(
          `data:image/png;base64,${VALID_PNG_BASE64}`,
        );
      });

      it("reports the drawing's measured cost from the provider's usage, and none without it", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );
        expect(
          (await service.generateImage("A sunset")).costMicroUsd,
        ).toBeUndefined();
        generateImageSpy.mockResolvedValueOnce(
          sdkResult<typeof ai.generateImage>({
            image: new ai.DefaultGeneratedFile({
              data: VALID_PNG_BASE64,
              mediaType: "image/png",
            }),
            images: [
              new ai.DefaultGeneratedFile({
                data: VALID_PNG_BASE64,
                mediaType: "image/png",
              }),
            ],
            usage: {
              inputTokens: 170,
              outputTokens: 1_756,
              totalTokens: 1_926,
            },
            providerMetadata: {
              openai: { images: [{ textTokens: 170, imageTokens: 0 }] },
            },
          }),
        );
        expect((await service.generateImage("A sunset")).costMicroUsd).toBe(
          53_530,
        );
      });

      it("should pass cancellation to the image provider", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );
        const signal = new AbortController().signal;

        await service.generateImage("A sunset", { signal });

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({ abortSignal: signal }),
        );
      });

      it("should map aspectRatio to DALL-E size for OpenAI provider", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        await service.generateImage("A sunset", { aspectRatio: "1:1" });

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            size: "1024x1024",
          }),
        );
      });

      it("should map 16:9 to 1536x1024", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        await service.generateImage("A sunset", { aspectRatio: "16:9" });

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            size: "1536x1024",
          }),
        );
      });

      it("should map 9:16 to 1024x1536", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        await service.generateImage("A sunset", { aspectRatio: "9:16" });

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            size: "1024x1536",
          }),
        );
      });

      it("should default to 16:9 (1536x1024) when no aspectRatio given", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        await service.generateImage("A sunset");

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            size: "1536x1024",
          }),
        );
      });
    });

    describe("generateImage with Google", () => {
      it("should use Google provider when imageModel is a gemini model", async () => {
        const service = AIService.createFresh(
          {
            providerKeys: GOOGLE_KEYS,
            imageModel: "gemini-3-pro-image-preview",
          },
          logger,
        );

        const result = await service.generateImage("A sunset");

        expect(result.base64).toBe(VALID_PNG_BASE64);
        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            model: providerModel("google", "gemini-3-pro-image-preview"),
          }),
        );
      });

      it("should pass aspectRatio directly to Google provider", async () => {
        const service = AIService.createFresh(
          {
            providerKeys: GOOGLE_KEYS,
            imageModel: "gemini-3-pro-image-preview",
          },
          logger,
        );

        await service.generateImage("A sunset", { aspectRatio: "16:9" });

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            aspectRatio: "16:9",
          }),
        );
      });

      it("should not pass size to Google provider", async () => {
        const service = AIService.createFresh(
          {
            providerKeys: GOOGLE_KEYS,
            imageModel: "gemini-3-pro-image-preview",
          },
          logger,
        );

        await service.generateImage("A sunset", { aspectRatio: "1:1" });

        const call = generateImageSpy.mock.calls[0]?.[0];
        expect(call).not.toHaveProperty("size");
      });
    });

    describe("provider selection", () => {
      it("should use imageModel to select provider", async () => {
        const service = AIService.createFresh(
          {
            providerKeys: GOOGLE_KEYS,
            imageModel: "gemini-3-pro-image-preview",
          },
          logger,
        );

        await service.generateImage("A sunset");

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            model: providerModel("google", "gemini-3-pro-image-preview"),
          }),
        );
      });

      it("should default to OpenAI when no imageModel is set", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        await service.generateImage("A sunset");

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            model: providerModel("openai", "gpt-image-2"),
          }),
        );
      });

      it("should use Google when imageModel is gemini", async () => {
        const service = AIService.createFresh(
          {
            providerKeys: GOOGLE_KEYS,
            imageModel: "gemini-3-pro-image-preview",
          },
          logger,
        );

        await service.generateImage("A sunset");

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            model: providerModel("google", "gemini-3-pro-image-preview"),
          }),
        );
      });

      it("builds the image provider from its own key", async () => {
        const service = AIService.createFresh(
          {
            model: DEFAULT_TEXT_MODEL,
            imageModel: "gemini-3-pro-image-preview",
            providerKeys: { anthropic: "sk-ant-text", google: "AIza-image" },
          },
          logger,
        );

        await service.generateImage("A sunset");

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            model: providerModel("google", "gemini-3-pro-image-preview"),
          }),
        );
        expect(createOpenAISpy).not.toHaveBeenCalled();
      });

      it("should pass imageModel to Google provider", async () => {
        const service = AIService.createFresh(
          {
            providerKeys: GOOGLE_KEYS,
            imageModel: "gemini-3-pro-image-preview",
          },
          logger,
        );

        await service.generateImage("A sunset");

        expect(generateImageSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            model: providerModel("google", "gemini-3-pro-image-preview"),
          }),
        );
      });
    });

    describe("error handling", () => {
      it("should throw when no image provider is available", async () => {
        const service = AIService.createFresh({}, logger);

        await expect(service.generateImage("A sunset")).rejects.toThrow(
          "gpt-image-2 needs OPENAI_API_KEY",
        );
      });

      it("should handle generation API errors", async () => {
        const service = AIService.createFresh(
          { providerKeys: OPENAI_KEYS },
          logger,
        );

        generateImageSpy.mockRejectedValueOnce(
          new Error("Rate limit exceeded"),
        );

        await expect(service.generateImage("A sunset")).rejects.toThrow(
          "Image generation failed",
        );
      });
    });
  });
});
