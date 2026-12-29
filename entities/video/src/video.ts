import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import { videoCreateRouting } from "./create-routes";
import { describeVideo, isVideo } from "./formats";
import {
  VIDEO_MAX_BYTES,
  videoMetadataSchema,
  type VideoMetadata,
} from "./schema";

const VIDEO_INSTRUCTIONS =
  "Video entities store short videos for social posts: MP4, MOV or WebM, up to 50 MB and 3 seconds to 10 minutes long. LinkedIn takes MP4 only; Bluesky takes all three. Keep an uploaded video with system_create upload transform preserve. A social post goes out with a video when its videoId names one; the video then wins over the post's documents and cover image.";

const DATA_URL = /^data:[^;,]+;base64,/;

/**
 * What a mirrored file's bytes say: its size, length and frame size. A file
 * holds no title, so a video restored from one is named by its id.
 */
function describeFile(content: string): Partial<VideoMetadata> {
  const prefix = DATA_URL.exec(content)?.[0];
  if (!prefix) return {};
  const bytes = Buffer.from(content.slice(prefix.length), "base64");
  if (!isVideo(bytes)) return {};
  try {
    return { sizeBytes: bytes.byteLength, ...describeVideo(bytes) };
  } catch {
    return {};
  }
}

/**
 * A video: an MP4, MOV or WebM's bytes kept as a durable asset, its title, filename, size,
 * length and frame size beside them. One comes in as an upload; a social post
 * names it to go out with it.
 */
export const video: EntityDefinition<"video", typeof videoMetadataSchema> =
  defineEntity({
    type: "video",
    purpose: "Short videos that social posts go out with.",
    metadata: videoMetadataSchema,
    config: {
      embeddable: false,
      // Bytes live in asset rows; the stored reference is not searchable text.
      binaryStorage: "asset",
      // Its mirrored files come back up to the size a video is kept at.
      assetMaxBytes: VIDEO_MAX_BYTES,
      fullTextSearchable: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    },
    // The stored reference, whose record arrives beside it; or a mirrored
    // file's bytes, which say what the video is.
    markdown: {
      decode: ({ content }) => ({ content, metadata: describeFile(content) }),
    },
    instructions: VIDEO_INSTRUCTIONS,
    create: videoCreateRouting,
  });
