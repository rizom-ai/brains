import {
  describedImageAlt,
  extractCoverImageId,
  extractOgImageId,
  imageDataUrl,
  mapMarkdownImageUrls,
} from "@brains/image";
import { EntityUrlGenerator } from "@brains/site-composition";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { pluralize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { SiteImageLookup } from "@brains/site-engine";
import type {
  BaseEntity,
  EntityContentForm,
} from "@brains/sdk/internal/entity-runtime";
import type { SiteEntityReads } from "./site-builder-services";
import type { BuildPipelineContext } from "./build-pipeline-context";

const entityWithSlugSchema: z.ZodObject<
  {
    id: z.ZodString;
    entityType: z.ZodString;
    content: z.ZodString;
    metadata: z.ZodObject<{ slug: z.ZodString }, z.core.$loose>;
  },
  z.core.$loose
> = z.looseObject({
  id: z.string(),
  entityType: z.string(),
  content: z.string(),
  metadata: z.looseObject({
    slug: z.string(),
  }),
});

type EntityWithSlug = z.output<typeof entityWithSlugSchema>;

const imageEntitySchema: z.ZodObject<
  {
    content: z.ZodString;
    metadata: z.ZodObject<
      {
        width: z.ZodOptional<z.ZodNumber>;
        height: z.ZodOptional<z.ZodNumber>;
      },
      z.core.$loose
    >;
  },
  z.core.$loose
> = z.looseObject({
  content: z.string(),
  metadata: z.looseObject({
    width: z.number().optional(),
    height: z.number().optional(),
  }),
});

// Type for enriched entity with url, typeLabel, listUrl, and listLabel
export interface EnrichedEntity extends EntityWithSlug {
  url: string;
  typeLabel: string;
  listUrl: string;
  listLabel: string;
  coverImageUrl?: string | undefined;
  ogImageUrl?: string | undefined;
  coverImageWidth?: number | undefined;
  coverImageHeight?: number | undefined;
  coverImageSrcset?: string | undefined;
  coverImageSizes?: string | undefined;
  /** The cover image's own alt text, when it describes the image. */
  coverImageAlt?: string | undefined;
}

export interface ContentEnrichmentOptions {
  pipelineContext: Pick<BuildPipelineContext, "services" | "entityDisplay">;
  imageBuildService?: SiteImageLookup | null | undefined;
  siteUrl?: string | undefined;
  /** Ends preparing images a section names when the build is cancelled. */
  signal?: AbortSignal | undefined;
}

/** A whole value naming an image, as markdown does: `entity://image/<id>`. */
const IMAGE_REFERENCE = /^entity:\/\/image\/([^\s/]+)$/;

/**
 * An image a section's data names by reference, as its prepared file: the
 * largest optimized variant, else the file as built. A reference the build
 * cannot prepare is left as it is.
 */
async function servedImage(
  reference: string,
  options: ContentEnrichmentOptions,
): Promise<string> {
  const id = IMAGE_REFERENCE.exec(reference)?.[1];
  const images = options.imageBuildService;
  if (!id || !images) return reference;
  const prepared =
    images.get(id) ??
    (await images.resolve?.(
      id,
      options.signal ?? new AbortController().signal,
    ));
  return prepared ? (prepared.largest ?? prepared.src) : reference;
}

/**
 * Auto-enrich data with URL, typeLabel, and coverImageUrl fields.
 * Recursively traverses data and adds url/typeLabel/coverImageUrl to any entity objects.
 */
export async function enrichWithUrls(
  data: unknown,
  options: ContentEnrichmentOptions,
): Promise<unknown> {
  return enrichValue(
    data,
    options,
    new EntityUrlGenerator(options.pipelineContext.entityDisplay),
  );
}

async function enrichValue(
  data: unknown,
  options: ContentEnrichmentOptions,
  urlGenerator: EntityUrlGenerator,
): Promise<unknown> {
  if (data === null || data === undefined) {
    return data;
  }

  if (Array.isArray(data)) {
    return Promise.all(
      data.map((item) => enrichValue(item, options, urlGenerator)),
    );
  }

  if (typeof data === "string") {
    return servedImage(data, options);
  }

  if (typeof data !== "object") {
    return data;
  }

  // Recursively enrich all nested objects first (in parallel)
  const enriched: Record<string, unknown> = {};
  const entries = Object.entries(data);
  const enrichedValues = await Promise.all(
    entries.map(([, value]) => enrichValue(value, options, urlGenerator)),
  );
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry) {
      enriched[entry[0]] = enrichedValues[i];
    }
  }

  // Check if this object is an entity with slug metadata
  const entityCheck = entityWithSlugSchema.safeParse(data);
  if (!entityCheck.success) {
    return enriched;
  }

  const entity = entityCheck.data;
  const entityType = entity.entityType;
  const slug = entity.metadata.slug;

  const config = options.pipelineContext.entityDisplay?.[entityType];

  const typeLabel = config
    ? config.label
    : entityType.charAt(0).toUpperCase() + entityType.slice(1);

  // Compute listUrl and listLabel (plural) for breadcrumbs
  const pluralName = config
    ? (config.pluralName ?? config.label.toLowerCase() + "s")
    : pluralize(entityType);
  const listUrl = `/${pluralName}`;
  const listLabel = pluralName.charAt(0).toUpperCase() + pluralName.slice(1);

  // Cover and OG images are fields: read in the form the type's ordinary
  // read holds them, so a body's opening text is never taken for them.
  const form = readFormOf(
    options.pipelineContext.services.entityService,
    entityType,
  );

  // Resolve cover image: prefer pre-optimized build image, fall back to data URL
  const coverImageId = extractCoverImageId(entity, form);
  const coverImageFields = await resolveImageFields(coverImageId, options);

  const ogImageId = extractOgImageId(entity, form) ?? coverImageId;
  const ogImage = await resolveImageForHead(ogImageId, options);

  const enrichedEntity: EnrichedEntity = {
    ...enriched,
    ...entity,
    url: urlGenerator.generateUrl(entityType, slug),
    typeLabel,
    listUrl,
    listLabel,
    ...coverImageFields,
    ...(ogImage && { ogImageUrl: ogImage }),
  };

  return enrichedEntity;
}

/**
 * The form a type's ordinary read holds its content in. A record of a type
 * the brain does not register is not an ordinary read of one, so it is read
 * as the document it carries.
 */
function readFormOf(
  entityService: SiteEntityReads,
  entityType: string,
): EntityContentForm {
  return entityService.getEntityTypes().includes(entityType)
    ? entityService.getEntityReadForm(entityType)
    : "document";
}

async function resolveImageFields(
  imageId: string | undefined,
  options: ContentEnrichmentOptions,
): Promise<Partial<EnrichedEntity>> {
  const preResolved = imageId
    ? options.imageBuildService?.get(imageId)
    : undefined;
  if (preResolved) {
    return {
      coverImageUrl: preResolved.src,
      coverImageWidth: preResolved.width,
      coverImageHeight: preResolved.height,
      ...(preResolved.alt && { coverImageAlt: preResolved.alt }),
      ...(preResolved.srcset && {
        coverImageSrcset: preResolved.srcset,
        coverImageSizes: preResolved.sizes,
      }),
    };
  }

  const image = await resolveCoverImage(
    imageId,
    options.pipelineContext.services.entityService,
  );
  if (!image) return {};
  return {
    coverImageUrl: image.url,
    ...(image.width && { coverImageWidth: image.width }),
    ...(image.height && { coverImageHeight: image.height }),
    ...(image.alt && { coverImageAlt: image.alt }),
  };
}

async function resolveImageForHead(
  imageId: string | undefined,
  options: ContentEnrichmentOptions,
): Promise<string | undefined> {
  if (!imageId) return undefined;
  const preResolved = options.imageBuildService?.get(imageId);
  // The stored file, not the WebP variant: social crawlers take JPEG or PNG.
  if (preResolved)
    return toAbsoluteUrl(
      preResolved.original ?? preResolved.src,
      options.siteUrl,
    );

  const image = await resolveCoverImage(
    imageId,
    options.pipelineContext.services.entityService,
  );
  if (!image) return undefined;
  // A data: URL is unusable as an og:image/twitter:image — social crawlers
  // reject it — so omit the head image rather than emit broken metadata. The
  // pre-resolved branch above returns a real optimized file URL.
  if (image.url.startsWith("data:")) return undefined;
  return toAbsoluteUrl(image.url, options.siteUrl);
}

function toAbsoluteUrl(url: string, siteUrl: string | undefined): string {
  if (/^https?:\/\//i.test(url) || url.startsWith("data:")) return url;
  if (!siteUrl) return url;
  return `${siteUrl.replace(/\/$/, "")}/${url.replace(/^\//, "")}`;
}

async function resolveCoverImage(
  imageId: string | undefined,
  entityService: SiteEntityReads,
): Promise<
  | {
      url: string;
      width?: number;
      height?: number;
      alt?: string;
    }
  | undefined
> {
  if (!imageId) return undefined;

  const image = await entityService.getEntity({
    entityType: "image",
    id: imageId,
  });
  const imageCheck = imageEntitySchema.safeParse(image);
  if (!imageCheck.success) return undefined;
  // Without a built file the image renders inline; assets are encoded here.
  const url = await imageDataUrl(entityService, imageCheck.data);
  if (!url) return undefined;

  const alt = describedImageAlt(imageCheck.data.metadata);
  return {
    url,
    ...(alt && { alt }),
    ...(imageCheck.data.metadata.width && {
      width: imageCheck.data.metadata.width,
    }),
    ...(imageCheck.data.metadata.height && {
      height: imageCheck.data.metadata.height,
    }),
  };
}

/**
 * Discover rendered Markdown images (inline and reference-style) and
 * cover/OG references to prepare before rendering, without loading image
 * entities. Images in code and ordinary links are not rendered, so not
 * prepared.
 */
export async function collectAllImageIds(
  entityService: SiteEntityReads,
  logger: Logger,
  publishedOnly: boolean,
): Promise<string[]> {
  const imageIds = new Set<string>();

  try {
    // Get all entity types that have been registered
    const entityTypes = entityService.getEntityTypes();

    for (const entityType of entityTypes) {
      if (entityType === "image") continue; // Skip image entities themselves

      await forEachEntityPage(
        entityService,
        entityType,
        publishedOnly,
        (entities) =>
          entities.forEach((entity) => {
            // Each page is read as stored, so its content is the document.
            const coverImageId = extractCoverImageId(entity, "document");
            if (coverImageId) {
              imageIds.add(coverImageId);
            }
            const ogImageId = extractOgImageId(entity, "document");
            if (ogImageId) {
              imageIds.add(ogImageId);
            }
            if (entity.content.includes("entity://image/")) {
              mapMarkdownImageUrls(entity.content, (url) => {
                const match = /^entity:\/\/image\/(.+)$/.exec(url);
                if (match?.[1]) imageIds.add(match[1]);
                return url;
              });
            }
          }),
      );
    }
  } catch (error) {
    logger.warn("Failed to collect image IDs for pre-resolution", {
      error: getErrorMessage(error),
    });
  }

  return [...imageIds];
}

/** Every string a section's copy holds, however deeply nested. */
function stringsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(stringsIn);
  if (value !== null && typeof value === "object") {
    return Object.values(value).flatMap(stringsIn);
  }
  return [];
}

/** The image ids markdown names as `![alt](entity://image/<id>)`. */
function markdownImageIds(text: string): string[] {
  if (!text.includes("entity://image/")) return [];
  const ids: string[] = [];
  mapMarkdownImageUrls(text, (url) => {
    const match = /^entity:\/\/image\/(.+)$/.exec(url);
    if (match?.[1]) ids.push(match[1]);
    return url;
  });
  return ids;
}

/**
 * The images a site's own fallback copy names: a section a site package
 * ships with its copy shows its photos before the brain saves copy of its
 * own, so those images are prepared like the ones saved entities name.
 */
export function collectFallbackImageIds(
  routes: ReadonlyArray<{ sections?: ReadonlyArray<{ content?: unknown }> }>,
): string[] {
  return [
    ...new Set(
      routes
        .flatMap((route) => route.sections ?? [])
        .flatMap((section) => stringsIn(section.content))
        .flatMap(markdownImageIds),
    ),
  ];
}

/** Entities a scan holds at once: a book brain has tens of thousands. */
const SCAN_PAGE_SIZE = 1000;

/** Visit every entity of a type, one page at a time, in stable id order. */
async function forEachEntityPage(
  entityService: SiteEntityReads,
  entityType: string,
  publishedOnly: boolean,
  visit: (entities: BaseEntity[]) => void,
  offset = 0,
): Promise<void> {
  const page = await entityService.listEntities({
    entityType,
    options: {
      limit: SCAN_PAGE_SIZE,
      offset,
      publishedOnly,
      filter: { visibilityScope: "public" },
      sortFields: [{ field: "id", direction: "asc" }],
      // The stored record: a declared type reads back its body alone, and
      // its cover and OG images are named in its frontmatter.
      source: true,
    },
  });
  visit(page);
  if (page.length < SCAN_PAGE_SIZE) return;
  await forEachEntityPage(
    entityService,
    entityType,
    publishedOnly,
    visit,
    offset + page.length,
  );
}
