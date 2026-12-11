import type {
  EntityCreateAttachment,
  EntityCreateContext,
  EntityCreateRouting,
} from "@brains/sdk/entities";
import {
  entityRuntime,
  uploadTitle,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { slugify } from "@brains/utils/string-utils";
import { describeMp4 } from "./mp4";
import {
  VIDEO_MAX_BYTES,
  VIDEO_MAX_SECONDS,
  VIDEO_MEDIA_TYPE,
  VIDEO_MIN_SECONDS,
  type VideoMetadata,
  type videoMetadataSchema,
} from "./schema";

type CreateResultAttachment = ReturnType<EntityCreateAttachment>;

interface Resolution {
  readonly refuse: string;
}

function videoAttachment(input: {
  entityId: string;
  filename: string;
}): CreateResultAttachment {
  const url = `/api/chat/attachments/video?id=${encodeURIComponent(input.entityId)}`;
  return {
    mediaType: VIDEO_MEDIA_TYPE,
    url,
    downloadUrl: `${url}&download=1`,
    filename: input.filename,
    source: {
      entityType: "video",
      entityId: input.entityId,
      attachmentType: "uploaded",
    },
  };
}

/** Why a video of this size and length is not kept, if it is not. */
export function videoRefusal(
  sizeBytes: number,
  durationSeconds: number,
): string | undefined {
  if (sizeBytes > VIDEO_MAX_BYTES) {
    return `A video can be at most 50 MB; this one is ${(sizeBytes / 1024 / 1024).toFixed(1)} MB`;
  }
  if (
    durationSeconds < VIDEO_MIN_SECONDS ||
    durationSeconds > VIDEO_MAX_SECONDS
  ) {
    return `A video must be 3 seconds to 10 minutes long; this one is ${Math.round(durationSeconds)} seconds`;
  }
  return undefined;
}

/** An uploaded MP4 kept as a video, its length and frame size read from it. */
async function routeUpload(context: EntityCreateContext): Promise<Resolution> {
  const { input } = context;
  const uploadRef = input.from?.kind === "upload" ? input.from : undefined;
  if (!uploadRef) return { refuse: "Unsupported upload ref kind" };

  let upload;
  try {
    upload = await context.uploads.read(uploadRef.id);
  } catch {
    // An unreadable reference is one this create cannot keep.
    return { refuse: "Upload ref not found" };
  }

  // The bytes say what the file is, whatever it was called.
  let described;
  try {
    described = describeMp4(upload.content);
  } catch (error) {
    return { refuse: getErrorMessage(error) };
  }
  const refusal = videoRefusal(
    upload.content.byteLength,
    described.durationSeconds,
  );
  if (refusal) return { refuse: refusal };

  const title = uploadTitle({
    title: input.title,
    filename: upload.record.filename,
  });
  const id = slugify(title);
  if (!id) {
    return {
      refuse:
        "Could not derive a video id from the uploaded filename. Provide a title.",
    };
  }

  const filename = upload.record.filename;
  const metadata: VideoMetadata = {
    title,
    filename,
    mimeType: VIDEO_MEDIA_TYPE,
    sizeBytes: upload.content.byteLength,
    ...described,
    sourceUploadId: uploadRef.id,
  };
  // The bytes are staged by the runtime and published with the record.
  return entityRuntime(context).stored({
    record: { id, metadata },
    bytes: upload.content,
    maxBytes: VIDEO_MAX_BYTES,
    attachment: ({ entityId }) => videoAttachment({ entityId, filename }),
  });
}

/** A video comes in as an upload: an MP4 attached to a conversation. */
export const videoCreateRouting: EntityCreateRouting<
  typeof videoMetadataSchema
> = {
  fromUpload: {
    mediaTypes: [VIDEO_MEDIA_TYPE],
    maxBytes: VIDEO_MAX_BYTES,
    resolve: routeUpload,
  },
};
