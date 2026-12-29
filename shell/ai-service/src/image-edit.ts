import { generateImage } from "ai";
import type { Logger } from "@brains/utils/logger";
import { describeModelFailure } from "./failure-log";
import { ReportedError } from "@brains/utils/error";
import { getImageModel, type ProviderClients } from "./provider-clients";
import { selectImageProvider } from "./provider-selection";
import { canGenerateImages } from "./provider-clients";
import { measuredImageCost } from "./image-generation";
import type {
  ImageBytes,
  ImageEditOptions,
  ImageGenerationResult,
} from "./types";

/** The image models that redraw a picture they are given: OpenAI's GPT Image models. */
const EDITING_MODELS = /^gpt-image-/;

/** No configured image model can redraw a picture it is given. */
export class ImageEditUnavailableError extends Error {
  constructor(model: string) {
    super(`Image editing is not available: ${model} cannot edit an image`);
    this.name = "ImageEditUnavailableError";
  }
}

/**
 * Whether the image model, the default one when unset, can redraw a picture
 * it is given: an OpenAI GPT Image model the brain has a key for.
 */
export function canEditImages(
  clients: ProviderClients,
  imageModel: string | undefined,
): boolean {
  const { provider, modelId } = selectImageProvider(imageModel);
  return (
    provider === "openai" &&
    EDITING_MODELS.test(modelId) &&
    canGenerateImages(clients, imageModel)
  );
}

/**
 * A picture redrawn following the prompt, at the size asked for (square by
 * default), with what it cost as the provider reported it. Throws
 * {@link ImageEditUnavailableError} before calling anything when the model
 * cannot edit.
 */
export async function editImageResult(
  image: ImageBytes,
  prompt: string,
  imageModel: string | undefined,
  options: ImageEditOptions,
  clients: ProviderClients,
  logger: Logger,
): Promise<ImageGenerationResult> {
  const signal = options.signal;
  signal?.throwIfAborted();
  const { modelId } = selectImageProvider(imageModel);
  if (!canEditImages(clients, imageModel))
    throw new ImageEditUnavailableError(imageModel ?? modelId);
  const model = getImageModel(clients, imageModel);

  logger.debug("Editing image", {
    prompt: prompt.slice(0, 100),
    model: modelId,
  });

  try {
    const result = await generateImage({
      model,
      prompt: { text: prompt, images: [image.bytes] },
      size: options.size ?? "1024x1024",
      providerOptions: { openai: { quality: "medium" } },
      ...(signal ? { abortSignal: signal } : {}),
    });
    const base64 = result.image.base64;
    const costMicroUsd = measuredImageCost(imageModel, result);
    return {
      base64,
      dataUrl: `data:image/png;base64,${base64}`,
      ...(costMicroUsd !== undefined && { costMicroUsd }),
    };
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof ReportedError) throw error;
    logger.error("Failed to edit image", describeModelFailure(error));
    throw new Error("Image editing failed", { cause: error });
  }
}
