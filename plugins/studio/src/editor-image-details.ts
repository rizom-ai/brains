import { z } from "@brains/utils/zod";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import {
  listMedia,
  mediaUnavailable,
  mediaUses,
  mediaVersion,
  readMedia,
  saveMediaMetadata,
  type StudioMediaType,
} from "./editor-media";
import { ownView } from "./group-notes";
import { jsonResponse } from "./editor-response";
import { otherBrainsDisclosure } from "./other-brains";
import { sharingDisclosure, withSharingWrite } from "./record-sharing";
import type { StudioContext } from "./studio-context";

const IMAGE: StudioMediaType = {
  entityType: "image",
  noun: "image",
  details: ["title", "alt"],
};

const detailsQuerySchema = z.object({ id: z.string().min(1) });

const detailsPayloadSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim(),
  alt: z.string().trim(),
  /** The version the edit was based on; stale writes are rejected. */
  baseVersion: z.string().optional(),
  audience: z.string().length(64).optional(),
});

const storedMetadataSchema = z.looseObject({
  title: z.string().optional(),
  alt: z.string().optional(),
  altSource: z.enum(["fallback", "generated", "owner"]).optional(),
});

/** An image's title and alt text, who wrote the alt text, and its version. */
export async function handleGetImageDetails(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  const query = detailsQuerySchema.safeParse({
    id: new URL(request.url).searchParams.get("id"),
  });
  if (!query.success)
    return jsonResponse({ error: "Image id is required" }, 400);
  const image = await readMedia(context, IMAGE, query.data.id, access);
  if (!image) return mediaUnavailable(IMAGE);
  const metadata = storedMetadataSchema.parse(image.metadata);
  const links = [
    `entity://image/${image.id}`,
    `entity://image/${encodeURIComponent(image.id)}`,
  ];
  return jsonResponse({
    id: image.id,
    title: metadata.title ?? "",
    alt: metadata.alt ?? "",
    altSource: metadata.altSource ?? "fallback",
    contentHash: image.contentHash,
    version: mediaVersion(IMAGE, image),
    visibility: image.visibility,
    updated: image.updated,
    ...(await sharingDisclosure(context, access, image)),
    ...otherBrainsDisclosure(access, image),
    // Only an actual cover or image link counts as a use.
    usedIn: await mediaUses(
      context,
      IMAGE,
      image.id,
      access,
      ({ frontmatter, body }) =>
        frontmatter["coverImageId"] === image.id ||
        links.some((link) => body.includes(link)),
    ),
  });
}

/**
 * Save an image's title and alt text; the bytes are left as stored. Alt text
 * the person changed becomes the owner's, which the brain's vision model
 * never replaces.
 */
export async function handleUpdateImageDetails(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
): Promise<Response> {
  const payload = detailsPayloadSchema.safeParse(
    await request.json().catch(() => undefined),
  );
  if (!payload.success)
    return jsonResponse({ error: "Invalid image details" }, 400);
  const { id, title, alt, baseVersion, audience } = payload.data;
  // Read, review who will see it, and write as one step per image.
  return withSharingWrite(
    context,
    { entityType: IMAGE.entityType, id },
    async () => {
      const stored = await readMedia(context, IMAGE, id, access);
      if (!stored) return mediaUnavailable(IMAGE);
      const before = storedMetadataSchema.parse(stored.metadata).alt ?? "";
      return saveMediaMetadata(
        context,
        IMAGE,
        {
          id,
          baseVersion,
          audience,
          metadata: {
            title,
            ...(alt !== before.trim() && { alt, altSource: "owner" }),
          },
        },
        access,
        recordAuditEvent,
      );
    },
  );
}

/**
 * The brain's images, newest first, as the Images view shows them: each one's
 * title and alt text and who wrote it. The bytes are never loaded here.
 */
export async function handleListImages(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  // A public-facing picker is what is public alone, whoever asks.
  const publicOnly =
    new URL(request.url).searchParams.get("scope") === "public";
  const page = await listMedia(
    context,
    IMAGE,
    request,
    publicOnly ? { visibilityScope: "public" } : await ownView(context, access),
  );
  if (!page) return jsonResponse({ error: "Invalid image page" }, 400);
  return jsonResponse({
    total: page.total,
    images: page.entities.map((image) => {
      const metadata = storedMetadataSchema.parse(image.metadata);
      return {
        id: image.id,
        title: metadata.title ?? "",
        alt: metadata.alt ?? "",
        altSource: metadata.altSource ?? "fallback",
        updated: image.updated,
      };
    }),
  });
}
