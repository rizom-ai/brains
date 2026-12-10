import { afterEach, describe, expect, it, spyOn } from "bun:test";
import * as ai from "ai";
import { APICallError } from "@ai-sdk/provider";
import { createMockLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { AIService } from "../src/aiService";

const PROMPT = "PRIVATE-MAIL-BODY Dear Jan, the interview is on Friday";
const MODEL_TEXT = "PRIVATE-MODEL-TEXT quoting the mail";

/** Everything the logger was handed, as one string. */
function everythingLogged(logger: ReturnType<typeof createMockLogger>): string {
  return JSON.stringify(
    Object.values(logger).flatMap((method) =>
      "mock" in method ? method.mock.calls : [],
    ),
  );
}

function providerError(): APICallError {
  return new APICallError({
    message: "Bad request",
    url: "https://api.example.test/v1/responses",
    requestBodyValues: { input: PROMPT },
    statusCode: 400,
    responseBody: `{"error":"${PROMPT}"}`,
    isRetryable: false,
  });
}

function service(logger: ReturnType<typeof createMockLogger>): AIService {
  return AIService.createFresh(
    { model: "gpt-5.6-luna", providerKeys: { openai: "local-test-only" } },
    logger,
  );
}

describe("a failed model call's log", () => {
  afterEach(() => {
    // Restores every spy this file made.
    spyOn(ai, "generateText").mockRestore();
  });

  it("names the failure without the prompt when text generation fails", async () => {
    const logger = createMockLogger();
    spyOn(ai, "generateText").mockRejectedValue(providerError());
    await service(logger)
      .generateText("System", PROMPT)
      .catch(() => undefined);
    const logged = everythingLogged(logger);
    expect(logged).toContain("APICallError");
    expect(logged).toContain("400");
    expect(logged).not.toContain("PRIVATE-MAIL-BODY");
  });

  it("names the failure without the prompt when object generation fails", async () => {
    const logger = createMockLogger();
    spyOn(ai, "generateText").mockRejectedValue(providerError());
    await service(logger)
      .generateObject("System", PROMPT, z.object({ a: z.string() }))
      .catch(() => undefined);
    const logged = everythingLogged(logger);
    expect(logged).toContain("APICallError");
    expect(logged).not.toContain("PRIVATE-MAIL-BODY");
  });

  it("keeps the model's text out when its output fails the schema", async () => {
    const logger = createMockLogger();
    spyOn(ai, "generateText").mockRejectedValue(
      new ai.NoObjectGeneratedError({
        message: "No object generated",
        text: MODEL_TEXT,
        response: {
          id: "r",
          timestamp: new Date(),
          modelId: "m",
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
      }),
    );
    await service(logger)
      .generateObject("System", PROMPT, z.object({ a: z.string() }))
      .catch(() => undefined);
    const logged = everythingLogged(logger);
    expect(logged).toContain("NoObjectGeneratedError");
    expect(logged).not.toContain("PRIVATE-MODEL-TEXT");
    expect(logged).not.toContain("PRIVATE-MAIL-BODY");
  });
});
