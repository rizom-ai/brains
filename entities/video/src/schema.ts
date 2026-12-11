import { z } from "@brains/sdk/entities";

/** The one format LinkedIn takes, and the only one a video is kept in. */
export const VIDEO_MEDIA_TYPE = "video/mp4";
/** The largest video kept: 50 MB. */
export const VIDEO_MAX_BYTES: number = 50 * 1024 * 1024;
/** The shortest and longest video kept, as LinkedIn takes them. */
export const VIDEO_MIN_SECONDS = 3;
export const VIDEO_MAX_SECONDS: number = 10 * 60;

/** A video's record: what its file is, read from its bytes when it was kept. */
export const videoMetadataSchema: z.ZodObject<{
  title: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  mimeType: z.ZodLiteral<"video/mp4">;
  sizeBytes: z.ZodNumber;
  durationSeconds: z.ZodNumber;
  width: z.ZodNumber;
  height: z.ZodNumber;
  sourceUploadId: z.ZodOptional<z.ZodString>;
}> = z.object({
  // A video restored from its mirrored file has neither: the file holds
  // only its bytes, and it is named by its id.
  title: z.string().min(1).optional(),
  filename: z.string().min(1).optional(),
  mimeType: z.literal(VIDEO_MEDIA_TYPE),
  sizeBytes: z.number().int().positive(),
  durationSeconds: z.number().positive(),
  width: z.number().int().min(0),
  height: z.number().int().min(0),
  sourceUploadId: z.string().optional(),
});

export type VideoMetadata = z.output<typeof videoMetadataSchema>;
