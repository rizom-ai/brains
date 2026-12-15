import {
  defineEntityPackage,
  z,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import { video } from "./video";

/** Videos take no settings; a brain config naming some stays valid. */
const videoConfigSchema: z.ZodObject<
  Record<never, never>,
  z.core.$loose
> = z.looseObject({});

/** Videos: uploaded MP4s, kept as their bytes, that social posts go out with. */
export const videoPackage: EntityPackageDefinition<
  readonly [typeof video],
  readonly [],
  typeof videoConfigSchema
> = defineEntityPackage({
  id: "video",
  config: videoConfigSchema,
  entities: [video],
});

export default videoPackage;
export { describeMp4, isMp4, type Mp4Description } from "./mp4";
export {
  describeVideo,
  isVideo,
  VIDEO_MEDIA_TYPES,
  type VideoDescription,
  type VideoMediaType,
} from "./formats";
export {
  VIDEO_MAX_BYTES,
  VIDEO_MAX_SECONDS,
  VIDEO_MEDIA_TYPE,
  VIDEO_MIN_SECONDS,
  videoMetadataSchema,
  type VideoMetadata,
} from "./schema";
