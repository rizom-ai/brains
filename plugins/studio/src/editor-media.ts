import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { computeContentHash } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import {
  recordStudioMutationAudit,
  requireEntityAction,
  studioMutationOptions,
} from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { splitEntityContent } from "./editor-content";
import { isViaGroup, ownView, type OwnView } from "./group-notes";
import { entityDisplayTitle } from "./entity-display-title";
import { jsonResponse } from "./editor-response";
import { editorValidationResponse } from "./editor-validation";
import { checkAudience } from "./record-sharing";
import type { StudioContext } from "./studio-context";

/** A stored file type Studio gives a page of its own. */
export interface StudioMediaType {
  entityType: string;
  /** What a person calls one: "image", "document". */
  noun: string;
  /** The metadata a person writes about one, on its page. */
  details: readonly string[];
}

/**
 * The version of a media entry its details page shows: its file, and what is
 * written about it. Facts the brain keeps with them are not part of it, so
 * reading a file's text never comes between a person and their save.
 */
export function mediaVersion(
  media: StudioMediaType,
  entity: Pick<BaseEntity, "contentHash" | "metadata">,
): string {
  return computeContentHash(
    JSON.stringify([
      entity.contentHash,
      ...media.details.map((field) => entity.metadata[field] ?? ""),
    ]),
  );
}

/** An entry named in another's details. */
export interface StudioEntryLink {
  entityType: string;
  id: string;
  title: string;
}

/** The answer for a media entry that is not there, or not readable here. */
export function mediaUnavailable(media: StudioMediaType): Response {
  const { noun } = media;
  return jsonResponse(
    { error: `${noun.charAt(0).toUpperCase()}${noun.slice(1)} unavailable` },
    404,
  );
}

/** The answer for a save made against another version than the stored one. */
function mediaChanged(media: StudioMediaType, current: BaseEntity): Response {
  return jsonResponse(
    {
      error: `This ${media.noun} changed since it was opened. Reload to review before saving again.`,
      currentContentHash: current.contentHash,
    },
    409,
  );
}

/**
 * One media entry as stored: the bytes stay an asset reference and are never
 * loaded. Null when the brain has no such type or the caller cannot read it.
 */
export async function readMedia(
  context: StudioContext,
  media: StudioMediaType,
  id: string,
  access: StudioRequestAccess,
): Promise<BaseEntity | null> {
  if (!context.entityService.getEntityTypes().includes(media.entityType))
    return null;
  return context.entityService.getEntityRaw({
    entityType: media.entityType,
    id,
    ...(await ownView(context, access)),
    source: true,
  });
}

const libraryQuerySchema = z.object({
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(48),
});

/**
 * A page of one media type, newest first, of what the caller's view admits.
 * Null when the request names no valid page.
 */
export async function listMedia(
  context: StudioContext,
  media: StudioMediaType,
  request: Request,
  filter: OwnView,
): Promise<{ total: number; entities: BaseEntity[] } | null> {
  const params = new URL(request.url).searchParams;
  const query = libraryQuerySchema.safeParse({
    offset: params.get("offset") ?? undefined,
    limit: params.get("limit") ?? undefined,
  });
  if (!query.success) return null;
  if (!context.entityService.getEntityTypes().includes(media.entityType))
    return { total: 0, entities: [] };
  const [entities, total] = await Promise.all([
    context.entityService.listEntities({
      entityType: media.entityType,
      options: {
        source: true,
        offset: query.data.offset,
        limit: query.data.limit,
        sortFields: [{ field: "updated", direction: "desc" }],
        filter,
      },
    }),
    context.entityService.countEntities({
      entityType: media.entityType,
      options: { filter },
    }),
  ]);
  return { total, entities };
}

/**
 * Save what a person wrote about a media entry into its metadata, leaving
 * the bytes as stored. A save made against an older version is refused.
 */
export async function saveMediaMetadata(
  context: StudioContext,
  media: StudioMediaType,
  input: {
    id: string;
    baseVersion?: string | undefined;
    audience?: string | undefined;
    metadata: Record<string, unknown>;
  },
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
): Promise<Response> {
  const { entityType, noun } = media;
  const readable = await readMedia(context, media, input.id, access);
  if (!readable) return mediaUnavailable(media);
  if (isViaGroup(access, readable)) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "denied",
      entityType,
      input.id,
      "visibility-policy",
    );
    return jsonResponse(
      {
        error: `This ${noun} is kept for your group. Only an Admin changes its details.`,
      },
      403,
    );
  }
  // From here on it is theirs by their own view, which a write is made in.
  const read = await context.getEntityWriteSnapshot({
    entityType,
    id: input.id,
    visibilityScope: access.visibilityScope,
    source: true,
  });
  if (!read) return mediaUnavailable(media);
  const existing = read.entity;
  if (
    input.baseVersion !== undefined &&
    input.baseVersion !== mediaVersion(media, existing)
  ) {
    return mediaChanged(media, existing);
  }
  const denied = await requireEntityAction(
    context,
    entityType,
    "update",
    access,
  );
  if (denied) {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "denied",
      entityType,
      input.id,
      "entity-action-policy",
    );
    return denied;
  }

  // Any shared file: its readers see the new title too.
  const review = await checkAudience(
    context,
    access,
    existing,
    existing.visibility,
    input.audience,
  );
  if (review) return review;

  const entity = {
    ...existing,
    metadata: { ...existing.metadata, ...input.metadata },
  };
  let result;
  try {
    result = await context.entityService.updateEntity({
      entity,
      // The record was read as stored: its content is its whole document.
      options: {
        ...studioMutationOptions(access),
        contentForm: "document",
        conditionalWrite: { expectedRevision: read.revision },
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "EntityWriteConflictError") {
      const current = await readMedia(context, media, input.id, access);
      return current ? mediaChanged(media, current) : mediaUnavailable(media);
    }
    const invalid = editorValidationResponse(error);
    if (invalid) return invalid;
    throw error;
  }
  await recordStudioMutationAudit(
    recordAuditEvent,
    access,
    "update",
    "allowed",
    entityType,
    input.id,
  );
  return jsonResponse({
    entityId: result.entityId,
    skipped: result.skipped,
    version: mediaVersion(media, entity),
  });
}

/** How many entries a media entry's details name as using it. */
const USED_IN_LIMIT = 20;

/**
 * The entries that use a media entry, that the reader can see. A search
 * narrows each type to entries that mention the id; `uses` says whether a
 * mention is an actual use.
 */
export async function mediaUses(
  context: StudioContext,
  media: StudioMediaType,
  id: string,
  access: StudioRequestAccess,
  uses: (entry: {
    frontmatter: Record<string, unknown>;
    body: string;
  }) => boolean,
): Promise<StudioEntryLink[]> {
  const view = await ownView(context, access);
  const candidates = await Promise.all(
    context.entityService
      .getEntityTypes()
      .filter((type) => type !== media.entityType)
      .map((entityType) =>
        context.entityService.listEntities({
          entityType,
          options: {
            source: true,
            limit: USED_IN_LIMIT,
            filter: {
              ...view,
              contentContains: id,
            },
          },
        }),
      ),
  );
  return candidates
    .flat()
    .filter((entity) =>
      uses(splitEntityContent(entity.entityType, entity.content, context)),
    )
    .slice(0, USED_IN_LIMIT)
    .map((entity) => ({
      entityType: entity.entityType,
      id: entity.id,
      title: entityDisplayTitle(context, entity) ?? entity.id,
    }));
}
