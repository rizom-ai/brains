import type { SourceCitation } from "@brains/contracts";
import { httpUrlSchema } from "@brains/utils/http-url";
import { z } from "@brains/utils/zod";

/** Where the site shows an entity, read from its display config. */
export interface EntityLinks {
  /** Whether the site offers this type as a source. */
  isCitable: (entityType: string) => boolean;
  /** The site path of an entity of this type. */
  urlFor: (entityType: string, slug: string) => string;
  /** The domain the site is published at; without it, sources carry no address. */
  siteBaseUrl: string | undefined;
}

/** What a citation needs of an entity. */
export interface CitableEntity {
  id: string;
  entityType: string;
  metadata: Record<string, unknown>;
}

export function metadataString(
  metadata: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = metadata[key];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function siteBase(links: EntityLinks): string | undefined {
  const domain = links.siteBaseUrl
    ?.replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  return domain ? `https://${domain}` : undefined;
}

/** The address of an entity's page, when the site cites its type. */
function pageUrl(
  entity: CitableEntity,
  links: EntityLinks | undefined,
): string | undefined {
  if (!links?.isCitable(entity.entityType)) return undefined;
  const base = siteBase(links);
  if (!base) return undefined;
  const slug = metadataString(entity.metadata, "slug") ?? entity.id;
  const path = links.urlFor(entity.entityType, slug);
  return URL.canParse(path, base) ? new URL(path, base).href : undefined;
}

const publishedEntity = z.object({
  id: z.string().min(1),
  entityType: z.string().min(1),
  visibility: z.literal("public"),
  metadata: z.looseObject({ status: z.literal("published") }),
});

/** Give the model the same address as the source card, not a guessed slug.
 * Only a published entry on this site's own citable routes gets a hint. */
export function publishedSourceUrl(
  value: unknown,
  links: EntityLinks,
): string | undefined {
  const parsed = publishedEntity.safeParse(value);
  const base = siteBase(links);
  if (!parsed.success || !base || !URL.canParse(base)) return undefined;
  const entity = parsed.data;
  const url = pageUrl(entity, links);
  if (!url || (recordedUrl(entity) ?? url) !== url) return undefined;
  const page = new URL(url);
  return page.origin === new URL(base).origin &&
    !page.username &&
    !page.password
    ? url
    : undefined;
}

/** The web page an entity records for itself. A value that is not an
 * absolute http(s) address is no link, and the site's page is cited instead. */
function recordedUrl(entity: CitableEntity): string | undefined {
  // An agent records its RPC endpoint, not a page. Cite the directory
  // profile only when this site publishes it, never the transport address.
  if (entity.entityType === "agent") return undefined;
  return ["url", "permalink", "canonicalUrl"]
    .map((key) => metadataString(entity.metadata, key))
    .find((value) => httpUrlSchema.safeParse(value).success);
}

/** An entity's name as its page carries it, as a section by its siglum. */
export function entityTitle(entity: CitableEntity): string {
  return (
    metadataString(entity.metadata, "pageTitle") ??
    metadataString(entity.metadata, "title") ??
    metadataString(entity.metadata, "name") ??
    metadataString(entity.metadata, "slug") ??
    entity.id
  );
}

/**
 * An entity as a source: named as its page names it, as a section by its
 * siglum, and linked to that page when the site cites its type. An address
 * the entity records itself wins.
 */
export function entitySourceCitation(
  entity: CitableEntity,
  links: EntityLinks | undefined,
): SourceCitation {
  const title = entityTitle(entity);
  const url = recordedUrl(entity) ?? pageUrl(entity, links);
  return {
    id: `${entity.entityType}:${entity.id}`,
    title,
    source: entity.entityType,
    entityType: entity.entityType,
    entityId: entity.id,
    ...(url ? { url } : {}),
  };
}
