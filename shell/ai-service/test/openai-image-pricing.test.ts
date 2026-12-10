import { describe, expect, it } from "bun:test";
import { openAiImageCostMicroUsd } from "../src/openai-image-pricing";

describe("gpt-image-2 cost from its reported usage", () => {
  it("prices text input, image input and image output at the published rates, rounded up", () => {
    // 170 text tokens at $5/1M + 1,756 image output tokens at $30/1M:
    // $0.00085 + $0.05268 = $0.05353.
    expect(
      openAiImageCostMicroUsd("openai:gpt-image-2", {
        usage: { inputTokens: 170, outputTokens: 1_756 },
        inputDetails: { textTokens: 170, imageTokens: 0 },
      }),
    ).toBe(53_530);
    // Image input at $8/1M.
    expect(
      openAiImageCostMicroUsd("gpt-image-2", {
        usage: { inputTokens: 1_000, outputTokens: 1 },
        inputDetails: { textTokens: 0, imageTokens: 1_000 },
      }),
    ).toBe(8_030);
  });

  it("leaves the cost unknown without usage, without the input split, or for another model", () => {
    expect(
      openAiImageCostMicroUsd("gpt-image-2", {
        usage: { inputTokens: undefined, outputTokens: 1_756 },
        inputDetails: { textTokens: 170, imageTokens: 0 },
      }),
    ).toBeUndefined();
    expect(
      openAiImageCostMicroUsd("gpt-image-2", {
        usage: { inputTokens: 170, outputTokens: 1_756 },
        inputDetails: undefined,
      }),
    ).toBeUndefined();
    // A split that does not add up to the input is not trusted.
    expect(
      openAiImageCostMicroUsd("gpt-image-2", {
        usage: { inputTokens: 300, outputTokens: 1_756 },
        inputDetails: { textTokens: 170, imageTokens: 0 },
      }),
    ).toBeUndefined();
    expect(
      openAiImageCostMicroUsd("gpt-image-1", {
        usage: { inputTokens: 170, outputTokens: 1_756 },
        inputDetails: { textTokens: 170, imageTokens: 0 },
      }),
    ).toBeUndefined();
    expect(
      openAiImageCostMicroUsd("google:imagen-4", {
        usage: { inputTokens: 170, outputTokens: 1_756 },
        inputDetails: { textTokens: 170, imageTokens: 0 },
      }),
    ).toBeUndefined();
  });
});
