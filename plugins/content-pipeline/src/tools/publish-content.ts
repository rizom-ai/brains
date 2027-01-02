import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  publishRefusal,
  publishVideoMediaTypes,
  recordFields,
} from "@brains/contracts";
import { assetRefSchema } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import type {
  EntityContentForm,
  PublishImageData,
  PublishMediaData,
  PublishVideoData,
} from "@brains/contracts";
import type { PublishableMetadata } from "../schemas/publishable";
import type { PipelineContext } from "../lib/pipeline-context";
import { parseBase64DataUrl } from "@brains/utils/data-url";

type PublishableEntity = BaseEntity<PublishableMetadata>;

const publishDocumentReferenceSchema = z.object({
  id: z.string().min(1),
});

type PublishDocumentReference = z.output<typeof publishDocumentReferenceSchema>;

interface ParsedPublishContent {
  bodyContent: string;
  coverImageId?: string;
  videoId?: string;
  documents?: PublishDocumentReference[];
  sourceEntityType?: string;
  sourceEntityId?: string;
}

export interface PreparedPublishContent {
  bodyContent: string;
  imageData?: PublishImageData;
  documentData?: PublishMediaData[];
  /** Set, the post goes out with this video and no other media. */
  videoData?: PublishVideoData;
}

export async function preparePublishContent(
  context: PipelineContext,
  entity: PublishableEntity,
): Promise<PreparedPublishContent> {
  const {
    bodyContent,
    coverImageId,
    videoId,
    documents,
    sourceEntityType,
    sourceEntityId,
  } = parsePublishContent(
    entity,
    context.entityService.getEntityReadForm(entity.entityType),
  );
  // A post goes out with one kind of media: a video is the post, so it
  // wins over documents and a cover image, and one that cannot be read
  // fails the publish rather than send the text alone.
  if (videoId) {
    return {
      bodyContent,
      videoData: await fetchPublishVideoData(context, videoId),
    };
  }
  const imageData = coverImageId
    ? await fetchPublishImageData(context, coverImageId)
    : undefined;

  // Explicit documents[] wins when it yields any data; otherwise fall through
  // to source-derived attachment resolution. An empty `documents: []` array,
  // or one whose entries all fail to fetch, should not silently suppress a
  // valid source-derived attachment.
  let documentData: PublishMediaData[] | undefined;
  if (documents && documents.length > 0) {
    const fetched = await fetchPublishDocumentData(context, documents);
    if (fetched.length > 0) {
      documentData = fetched;
    }
  }
  documentData ??= await resolveSourceAttachmentData(
    context,
    sourceEntityType,
    sourceEntityId,
  );

  const prepared: PreparedPublishContent = { bodyContent };
  if (imageData) {
    prepared.imageData = imageData;
  }
  if (documentData && documentData.length > 0) {
    prepared.documentData = documentData;
  }
  return prepared;
}

function parsePublishContent(
  entity: PublishableEntity,
  form: EntityContentForm,
): ParsedPublishContent {
  const { content } = entity;
  // Only the frontmatter parse is tolerated, and only because gray-matter
  // raises on malformed YAML: a body whose frontmatter block will not parse
  // carries nothing we can use, so it publishes verbatim. The field reads
  // below work on already-parsed data, so a fault there is a bug — not a
  // reason to quietly publish the post with its frontmatter still visible and
  // its cover image and attachments dropped.
  let parsed;
  try {
    // A record's fields are its metadata, whatever form its file is in. Its
    // body is its content: all of it when the type reads back as a body,
    // whatever that body opens with, and without its header otherwise.
    parsed = recordFields(entity, form);
  } catch {
    return { bodyContent: content };
  }
  const fields = z
    .record(z.string(), z.unknown())
    .catch({})
    .parse(parsed.fields);

  const rawCoverImageId = fields["coverImageId"];
  const coverImageId =
    typeof rawCoverImageId === "string" ? rawCoverImageId : undefined;
  const videoId = parseStringField(fields["videoId"]);
  const documents = parseDocumentReferences(fields["documents"]);
  const sourceEntityType = parseStringField(fields["sourceEntityType"]);
  const sourceEntityId = parseStringField(fields["sourceEntityId"]);

  return {
    bodyContent: parsed.body,
    ...(coverImageId && { coverImageId }),
    ...(videoId && { videoId }),
    ...(documents.length > 0 && { documents }),
    ...(sourceEntityType && { sourceEntityType }),
    ...(sourceEntityId && { sourceEntityId }),
  };
}

function parseDocumentReferences(value: unknown): PublishDocumentReference[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const result = publishDocumentReferenceSchema.safeParse(item);
    return result.success ? [result.data] : [];
  });
}

function parseStringField(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

async function resolveSourceAttachmentData(
  context: PipelineContext,
  sourceEntityType: string | undefined,
  sourceEntityId: string | undefined,
): Promise<PublishMediaData[] | undefined> {
  if (!sourceEntityType || !sourceEntityId) {
    return undefined;
  }

  const attachment = await context.attachments.resolve({
    sourceEntityType,
    sourceEntityId,
    attachmentType: "carousel",
  });

  if (attachment?.type !== "document" || attachment.title !== undefined)
    return attachment ? [attachment] : undefined;
  const title = await publicTitle(context, sourceEntityType, sourceEntityId);
  return [{ ...attachment, ...(title !== undefined && { title }) }];
}

async function fetchPublishImageData(
  context: PipelineContext,
  coverImageId: string,
): Promise<PublishImageData | undefined> {
  // Read at the public scope, as stored: the bytes are read for this image
  // only, never for a reference another image shares.
  const image = await context.entityService.getEntityRaw({
    entityType: "image",
    id: coverImageId,
  });
  if (!image?.content) return undefined;

  const ref = assetRefSchema.safeParse(image.content);
  if (ref.success) {
    const mimeType = storedImageMediaType(image.metadata);
    if (!mimeType) return undefined;
    return {
      data: Buffer.from(await context.entityService.readAsset(ref.data)),
      mimeType,
    };
  }
  const parsed = parseBase64DataUrl(image.content);
  if (!parsed?.mimeType.startsWith("image/")) return undefined;

  return {
    data: parsed.data,
    mimeType: parsed.mimeType,
  };
}

async function fetchPublishDocumentData(
  context: PipelineContext,
  documents: PublishDocumentReference[],
): Promise<PublishMediaData[]> {
  const results = await Promise.all(
    documents.map((item) => fetchPublishDocumentItem(context, item)),
  );
  return results.filter((item): item is PublishMediaData => item !== undefined);
}

async function fetchPublishDocumentItem(
  context: PipelineContext,
  reference: PublishDocumentReference,
): Promise<PublishMediaData | undefined> {
  // Read at the public scope, as stored: the bytes are read for this
  // document only, never for a reference another document shares.
  const entity = await context.entityService.getEntityRaw({
    entityType: "document",
    id: reference.id,
  });
  if (!entity?.content) return undefined;
  // A provider is handed a post's documents as PDFs: a document in another
  // format, such as an EPUB, is not attached as one.
  const mimeType = entity.metadata["mimeType"];
  if (mimeType !== undefined && mimeType !== "application/pdf")
    return undefined;

  const ref = assetRefSchema.safeParse(entity.content);
  const data = ref.success
    ? Buffer.from(await context.entityService.readAsset(ref.data))
    : pdfDataUrlBytes(entity.content);
  if (!data) return undefined;

  // A rendered document goes by the title of what it was made from.
  const title =
    parseStringField(entity.metadata["title"]) ??
    (await publicTitle(
      context,
      parseStringField(entity.metadata["sourceEntityType"]),
      parseStringField(entity.metadata["sourceEntityId"]),
    ));
  return {
    type: "document",
    data,
    mimeType: "application/pdf",
    filename: getFilename(entity, reference.id),
    ...(title !== undefined && { title }),
  };
}

/** An entry's title, read at the public scope: a private one names nothing. */
async function publicTitle(
  context: PipelineContext,
  entityType: string | undefined,
  id: string | undefined,
): Promise<string | undefined> {
  if (!entityType || !id || !context.entityService.hasEntityType(entityType))
    return undefined;
  const entity = await context.entityService.getEntityRaw({ entityType, id });
  return parseStringField(entity?.metadata["title"]);
}

/**
 * A post's video, read at the public scope as stored, its bytes streamed
 * from the asset store each time the provider opens it.
 */
async function fetchPublishVideoData(
  context: PipelineContext,
  videoId: string,
): Promise<PublishVideoData> {
  const video = await context.entityService.getEntityRaw({
    entityType: "video",
    id: videoId,
  });
  const ref = video ? assetRefSchema.safeParse(video.content) : undefined;
  if (!video || !ref?.success) {
    throw publishRefusal(
      `Cannot publish: the post's video ${videoId} is not available`,
    );
  }
  const { metadata } = video;
  const filename = parseStringField(metadata["filename"]) ?? `${videoId}.mp4`;
  const title = parseStringField(metadata["title"]);
  const sizeBytes = metadata["sizeBytes"];
  if (typeof sizeBytes !== "number") {
    throw publishRefusal(
      `Cannot publish: the post's video ${videoId} has no recorded size`,
    );
  }
  const recorded = publishVideoMediaTypes.find(
    (type) => type === metadata["mimeType"],
  );
  const measure = (field: string): number | undefined => {
    const value = metadata[field];
    return typeof value === "number" && value > 0 ? value : undefined;
  };
  const durationSeconds = measure("durationSeconds");
  const width = measure("width");
  const height = measure("height");
  return {
    type: "video",
    // A record from before videos had formats is an MP4.
    mimeType: recorded ?? "video/mp4",
    filename,
    sizeBytes,
    ...(title !== undefined && { title }),
    ...(durationSeconds !== undefined && { durationSeconds }),
    ...(width !== undefined && height !== undefined && { width, height }),
    open: () => context.entityService.openAsset(ref.data),
  };
}

/** An inline PDF stored before assets. */
function pdfDataUrlBytes(content: string): Buffer | undefined {
  const parsed = parseBase64DataUrl(content);
  return parsed?.mimeType === "application/pdf" ? parsed.data : undefined;
}

function getFilename(entity: BaseEntity, fallbackId: string): string {
  const filename = entity.metadata["filename"];
  return typeof filename === "string" && filename.length > 0
    ? filename
    : `${fallbackId}.pdf`;
}

/** The media type an asset-backed image is served as: recorded, else its format's. */
function storedImageMediaType(
  metadata: Record<string, unknown>,
): string | undefined {
  const recorded = metadata["mediaType"];
  if (typeof recorded === "string" && recorded.startsWith("image/")) {
    return recorded;
  }
  const format = metadata["format"];
  return typeof format === "string"
    ? `image/${format === "jpg" ? "jpeg" : format}`
    : undefined;
}
