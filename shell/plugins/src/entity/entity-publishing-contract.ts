import type { PublishProvider } from "@brains/contracts";
import type { FeedItem } from "@brains/site-composition";
import type { z } from "@brains/utils/zod";
import type {
  EntityMetadataSchema,
  EntityVisibility,
} from "./entity-storage-contract";

/** How a type's records go out: its syndication feed and the publish pipeline. */

/** The site build a feed item is made for. */
export interface EntityFeedBuild {
  /**
   * A preview carries every record; a production build only those the type
   * counts as published, which the type may narrow further.
   */
  readonly environment: "preview" | "production";
}

/**
 * How a type contributes to a syndication feed. The type says how one of its
 * records becomes an item; the site build decides which records qualify
 * (published only, or everything in a preview), where the file goes, and how
 * a slug becomes a URL.
 */
export interface EntityFeedDeclaration<TEntity> {
  /**
   * Path the feed is written to, relative to the build output. The channel
   * links the site's URL as configured, and the feed's self link hangs off
   * it.
   */
  readonly path: string;
  /** The channel's title when the site config gives none; "Feed" without it. */
  readonly title?: string | undefined;
  /**
   * The channel's description when the site config gives none; "Latest
   * updates" without it.
   */
  readonly description?: string | undefined;
  /** Null for a record that does not belong in this build's feed. */
  toItem(entity: TEntity, build: EntityFeedBuild): FeedItem | null;
}

/**
 * How this type is published. The brain's publish pipeline calls the
 * provider when a record goes out, then records the outcome on the record
 * itself: its status becomes `published`, the time goes in
 * `timestampField` (`publishedAt` by default), and the provider's result
 * id in `resultIdField` when one is named. Both fields belong in the
 * metadata schema.
 */
export interface EntityPublishDeclaration<
  TMetadataSchema extends EntityMetadataSchema = EntityMetadataSchema,
> {
  readonly provider: PublishProvider;
  readonly resultIdField?: MetadataField<TMetadataSchema> | undefined;
  readonly timestampField?: MetadataField<TMetadataSchema> | undefined;
}

type MetadataField<TMetadataSchema extends EntityMetadataSchema> = Extract<
  keyof z.output<TMetadataSchema>,
  string
>;

/**
 * An image the publish pipeline renders before a record goes out, such as
 * a social card. It is rendered from one of this type's attachments through
 * the brain's image job, saved as an image entity, and its id recorded in
 * `field`. A record whose field is already set keeps it.
 */
export interface EntityPublishAssetDeclaration {
  /** The attachment it is rendered from; the type declares it in `attachments`. */
  readonly attachmentType: string;
  /** `coverImageId` requires `coverImage: true`. */
  readonly field: "coverImageId" | "ogImageId";
  /** Only records in this state need it. */
  readonly requiredWhen?:
    | {
        readonly status?: string | undefined;
        readonly visibility?: EntityVisibility | undefined;
      }
    | undefined;
}
