import { generateImage } from "ai";
import { describeModelFailure } from "./failure-log";
import type { Logger } from "@brains/utils/logger";
import type {
  AspectRatio,
  ImageGenerationOptions,
  ImageGenerationResult,
} from "./types";
import { getImageModel, type ProviderClients } from "./provider-clients";
import { selectImageProvider } from "./provider-selection";

export async function generateImageResult(
  prompt: string,
  imageModel: string | undefined,
  options: ImageGenerationOptions | undefined,
  clients: ProviderClients,
  logger: Logger,
): Promise<ImageGenerationResult> {
  const signal = options?.signal;
  signal?.throwIfAborted();
  const { provider, modelId } = selectImageProvider(imageModel);
  const model = getImageModel(clients, imageModel);

  logger.debug("Generating image", {
    prompt: prompt.slice(0, 100),
    provider,
    model: modelId,
  });

  try {
    const aspectRatio: AspectRatio = options?.aspectRatio ?? "16:9";
    const result =
      provider === "google"
        ? await generateImage({
            model,
            prompt,
            aspectRatio,
            ...(signal ? { abortSignal: signal } : {}),
          })
        : await generateImage({
            model,
            prompt,
            size: ASPECT_RATIO_TO_OPENAI_SIZE[aspectRatio],
            ...(signal ? { abortSignal: signal } : {}),
            ...(provider === "openai" && {
              providerOptions: { openai: { quality: "medium" } },
            }),
          });

    const base64 = result.image.base64;
    const dataUrl = `data:image/png;base64,${base64}`;

    logger.debug("Image generated successfully", {
      provider,
      model: modelId,
    });

    return { base64, dataUrl };
  } catch (error) {
    signal?.throwIfAborted();
    logger.error("Failed to generate image", describeModelFailure(error));
    throw new Error("Image generation failed", { cause: error });
  }
}

const ASPECT_RATIO_TO_OPENAI_SIZE: Record<
  AspectRatio,
  "1024x1024" | "1536x1024" | "1024x1536"
> = {
  "1:1": "1024x1024",
  "16:9": "1536x1024",
  "9:16": "1024x1536",
  "4:3": "1536x1024",
  "3:4": "1024x1536",
};
