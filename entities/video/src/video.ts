import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { videoCreateRouting } from "./create-routes";
import { videoMetadataSchema } from "./schema";

const VIDEO_INSTRUCTIONS =
  "Video entities store short MP4 videos for social posts: up to 50 MB and 3 seconds to 10 minutes long. Keep an uploaded MP4 with system_create upload transform preserve. A social post goes out with a video when its videoId names one; the video then wins over the post's documents and cover image.";

/**
 * A video: an MP4's bytes kept as a durable asset, its title, filename, size,
 * length and frame size beside them. One comes in as an upload; a social post
 * names it to go out with it.
 */
export const video: EntityDefinition<"video", typeof videoMetadataSchema> =
  defineEntity({
    type: "video",
    purpose: "Short MP4 videos that social posts go out with.",
    metadata: videoMetadataSchema,
    config: {
      embeddable: false,
      // Bytes live in asset rows; the stored reference is not searchable text.
      binaryStorage: "asset",
      fullTextSearchable: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    },
    // The stored reference; what the file is arrives beside it.
    markdown: {
      decode: ({ content }) => ({ content, metadata: {} }),
    },
    instructions: VIDEO_INSTRUCTIONS,
    create: videoCreateRouting,
  });
