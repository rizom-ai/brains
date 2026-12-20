import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import { bookPreview, documentFile, readerFileFormat } from "./document-file";
import { entityTypeLabels, TRANSLATION_TYPE } from "./config";
import { jsonResponse } from "./editor-response";
import {
  missing,
  params,
  readerSummary,
  type ReaderContent,
  type ReaderRecord,
} from "./record-sharing";
import type { StudioContext } from "./studio-context";

import {
  STUDIO_PUBLISHED_PREFIX,
  STUDIO_PUBLISHED_RENDERER,
} from "./account-workspace";

/** The newest records a shelf lists; the rest stay on the site. */
export const PUBLISHED_SHELF_LIMIT = 200;

/**
 * What a production site build may read: `public` records past their type's
 * publish gate. Fixed here so no request parameter can widen it.
 */
const PUBLISHED = {
  publishedOnly: true,
  filter: { visibilityScope: "public" },
} as const;

/** One Library shelf of a Public account: a type's published records. */
export interface StudioPublishedShelf {
  readonly id: `${typeof STUDIO_PUBLISHED_PREFIX}${string}`;
  readonly pluginId: "studio";
  readonly label: string;
  readonly rendererName: typeof STUDIO_PUBLISHED_RENDERER;
  readonly priority: number;
  readonly permission: "public";
  readonly entityTypes: readonly [string];
  readonly section: "library";
}

export interface PublishedRecord extends ReaderRecord {
  id: string;
}
export type PublishedDetail = PublishedRecord & ReaderContent;

const shelf = z.strictObject({ type: z.string().min(1) });
const detailQuery = shelf.extend({
  id: z.string().min(1),
  section: z
    .string()
    .regex(/^[1-9]\d{0,8}$/)
    .transform(Number)
    .optional(),
});
const fileQuery = shelf.extend({
  id: z.string().min(1),
  download: z.literal("1").optional(),
});

function readable(context: StudioContext, entityType: string): boolean {
  return (
    entityType !== TRANSLATION_TYPE &&
    context.entitySharing().readable(entityType)
  );
}

/** Every readable type with at least one published public record. */
export async function publishedShelves(
  context: StudioContext,
): Promise<StudioPublishedShelf[]> {
  const types = context.entityService
    .getEntityTypes()
    .filter((entityType) => readable(context, entityType));
  const counted = await Promise.all(
    types.map(async (entityType) => ({
      entityType,
      count: await context.entityService.countEntities({
        entityType,
        options: PUBLISHED,
      }),
    })),
  );
  return counted
    .filter(({ count }) => count > 0)
    .map(({ entityType }) => ({
      id: `${STUDIO_PUBLISHED_PREFIX}${entityType}`,
      pluginId: "studio",
      label: entityTypeLabels(entityType, context.entityDisplay?.[entityType])
        .pluralLabel,
      rendererName: STUDIO_PUBLISHED_RENDERER,
      priority: 2,
      permission: "public",
      entityTypes: [entityType],
      section: "library",
    }));
}

function summary(
  context: StudioContext,
  entity: BaseEntity,
): PublishedRecord | undefined {
  const view = context.entitySharing().view(entity);
  const record = view && readerSummary(context, entity, view);
  return record && { ...record, id: entity.id };
}

async function published(
  context: StudioContext,
  entityType: string,
  id: string,
): Promise<BaseEntity | null> {
  if (!readable(context, entityType)) return null;
  return context.entityService.getEntity({
    entityType,
    id,
    visibilityScope: "public",
    publishedOnly: true,
    source: true,
  });
}

/** A shelf's newest records, or one record's own text or book contents. */
export async function publishedRecords(
  context: StudioContext,
  request: Request,
): Promise<Response> {
  const query = params(request);
  if (!query) return missing();
  if (query["id"] === undefined) {
    const input = shelf.safeParse(query);
    if (!input.success || !readable(context, input.data.type)) return missing();
    const entityType = input.data.type;
    const [entities, total] = await Promise.all([
      context.entityService.listEntities({
        entityType,
        options: {
          ...PUBLISHED,
          source: true,
          limit: PUBLISHED_SHELF_LIMIT,
          sortFields: [{ field: "updated", direction: "desc" }],
        },
      }),
      context.entityService.countEntities({ entityType, options: PUBLISHED }),
    ]);
    const records = entities.flatMap(
      (entity) => summary(context, entity) ?? [],
    );
    return jsonResponse({
      records,
      ...(total > entities.length && { total }),
    });
  }
  const input = detailQuery.safeParse(query);
  if (!input.success) return missing();
  const { type, id, section } = input.data;
  const entity = await published(context, type, id);
  const view = entity && context.entitySharing().view(entity);
  const record = entity && summary(context, entity);
  if (!entity || !view || !record) return missing();
  if (section !== undefined && record.format !== "epub") return missing();
  const detail: PublishedDetail = record;
  if (view.facts) detail.facts = view.facts;
  if (record.format === "text") {
    if (view.body !== undefined) detail.body = view.body;
  } else if (record.format === "epub") {
    const book = await bookPreview(context, entity, section);
    if (book) detail.book = book;
    else if (section !== undefined) return missing();
  }
  return jsonResponse({ record: detail });
}

/** A published stored file, inline or as a download. */
export async function publishedFile(
  context: StudioContext,
  request: Request,
): Promise<Response> {
  const input = fileQuery.safeParse(params(request));
  if (!input.success) return missing();
  const entity = await published(context, input.data.type, input.data.id);
  if (!entity || !context.entitySharing().view(entity)?.file) return missing();
  const format = readerFileFormat(entity);
  if (!format) return missing();
  return (
    (await documentFile(
      context,
      entity,
      format === "epub" || input.data.download === "1",
      { sharedRange: request.headers.get("Range") },
    )) ?? missing()
  );
}
