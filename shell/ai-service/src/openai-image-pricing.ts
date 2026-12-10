import { selectImageProvider } from "./provider-selection";

/** What an image call reported: its token counts, and how its input splits into text and image. */
export interface ImageCallUsage {
  usage: { inputTokens: number | undefined; outputTokens: number | undefined };
  /** The provider's input split for the image; absent when it reported none. */
  inputDetails:
    | { textTokens: number | undefined; imageTokens: number | undefined }
    | undefined;
}

/** Per-token rates in nano-dollars, so every published rate is an integer. */
interface ImageRates {
  textInput: number;
  imageInput: number;
  imageOutput: number;
}

/**
 * Published OpenAI image model rates, per 1M tokens, for the Image API's
 * generations endpoint (cached-input rates apply only through the Responses
 * API, which the brain does not draw through).
 *
 * gpt-image-2, read 2026-12-10 from https://developers.openai.com/api/docs/pricing
 * (Images, Standard): text input $5.00, image input $8.00, image output
 * $30.00. No text output rate is published; the model returns none.
 */
const openAiImageRates: Readonly<Record<string, ImageRates>> = {
  "gpt-image-2": { textInput: 5_000, imageInput: 8_000, imageOutput: 30_000 },
};

/**
 * One image call's cost in micro-USD from what the provider reported,
 * rounded up; undefined when the model is unpriced or the usage is
 * incomplete, never a guess.
 */
export function openAiImageCostMicroUsd(
  model: string | undefined,
  call: ImageCallUsage,
): number | undefined {
  const { provider, modelId } = selectImageProvider(model);
  if (provider !== "openai") return undefined;
  const rates = openAiImageRates[modelId];
  const { inputTokens, outputTokens } = call.usage;
  const text = call.inputDetails?.textTokens;
  const image = call.inputDetails?.imageTokens ?? 0;
  if (
    !rates ||
    inputTokens === undefined ||
    outputTokens === undefined ||
    text === undefined ||
    text + image !== inputTokens
  )
    return undefined;
  const nano =
    text * rates.textInput +
    image * rates.imageInput +
    outputTokens * rates.imageOutput;
  return Math.ceil(nano / 1_000);
}
