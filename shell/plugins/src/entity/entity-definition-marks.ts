import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import type {
  AnyEntityDefinition,
  EntityCreateRoute,
} from "./entity-definition-contract";
import type { EntityVisibility } from "./entity-storage-contract";

/**
 * What a first-party definition carries under keys no public type names,
 * and the readers the runtime reads each back with.
 */

const bodyTemplateKey = Symbol("rizom.body-template");

/**
 * A first-party definition whose body has a shape of its own: the
 * definition, carrying the scaffold its body starts from under a key no
 * public type names, which the runtime gives as its adapter's body template
 * (the vault's template for a new record).
 */
export function withBodyTemplate<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  template: string,
): TDefinition {
  return Object.freeze({ ...definition, [bodyTemplateKey]: template });
}

/** The body template a definition carries, or none. */
export function bodyTemplateOf(definition: object): string {
  const found: unknown = Reflect.get(definition, bodyTemplateKey);
  return typeof found === "string" ? found : "";
}

const displayTitleKey = Symbol("rizom.display-title");

/** How a record is named from the whole record read, as its adapter named it. */
export type RecordDisplayTitle<TDefinition extends AnyEntityDefinition> =
  (record: {
    readonly id: string;
    readonly content: string;
    readonly metadata: z.output<TDefinition["metadata"]>;
    readonly created: string;
    readonly updated: string;
  }) => string | undefined;

/**
 * A first-party definition whose adapter named a record from the whole
 * record, its dates among it: the definition, carrying how it names a
 * record under a key no public type names, which the runtime gives as its
 * adapter's display title (a summary with no recorded start is named by the
 * day it was stored). A definition that declares the public displayTitle
 * is refused: one record has one name.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */
export function withDisplayTitle<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  title: RecordDisplayTitle<TDefinition>,
): TDefinition {
  if (definition.displayTitle) {
    throw new Error(
      `Entity "${definition.type}" already declares a display title`,
    );
  }
  return Object.freeze({ ...definition, [displayTitleKey]: title });
}

/**
 * The whole-record title a definition carries, read from a record as read:
 * none for a record whose metadata the type does not read, or for a
 * definition that carries none.
 */
export function recordDisplayTitleOf(definition: AnyEntityDefinition):
  | ((
      entity: {
        readonly id: string;
        readonly content: string;
        readonly created: string;
        readonly updated: string;
      },
      metadata: unknown,
    ) => string | undefined)
  | undefined {
  const found: unknown = Reflect.get(definition, displayTitleKey);
  if (typeof found !== "function") return undefined;
  return (entity, metadata) => {
    const parsed = definition.metadata.safeParse(metadata);
    if (!parsed.success) return undefined;
    const title: unknown = Reflect.apply(found, undefined, [
      {
        id: entity.id,
        content: entity.content,
        metadata: parsed.data,
        created: entity.created,
        updated: entity.updated,
      },
    ]);
    return typeof title === "string" ? title : undefined;
  };
}

const persistValidatorKey = Symbol("rizom.persist-validator");

/** A persistence check that reads the record's id, as an entity plugin class's did. */
export type RecordPersistValidator = (entity: {
  readonly id: string;
  readonly content: string;
  readonly visibility: EntityVisibility;
}) => void | Promise<void>;

/**
 * A first-party definition whose class checked every write against the
 * record's id as well as its document: the definition, carrying the check
 * under a key no public type names, which the runtime runs before every
 * create and update of the type, as it runs the public validatePersist (a
 * form whose id is not a slug is refused). A definition that declares the
 * public validatePersist is refused: one type has one check.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */
export function withPersistValidator<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  validator: RecordPersistValidator,
): TDefinition {
  if (definition.validatePersist) {
    throw new Error(
      `Entity "${definition.type}" already declares a persist check`,
    );
  }
  return Object.freeze({ ...definition, [persistValidatorKey]: validator });
}

/** The id-reading persist check a definition carries, or none. */
export function recordPersistValidatorOf(
  definition: object,
): RecordPersistValidator | undefined {
  const found: unknown = Reflect.get(definition, persistValidatorKey);
  return typeof found === "function"
    ? async (entity): Promise<void> => {
        await Reflect.apply(found, undefined, [entity]);
      }
    : undefined;
}

const folderTitlesKey = Symbol("rizom.folder-titles");

/** How a record names the folders above it, as its adapter did. */
export type FolderTitles<TDefinition extends AnyEntityDefinition> = (record: {
  readonly content: string;
  readonly metadata: z.output<TDefinition["metadata"]>;
}) => Array<string | undefined>;

/**
 * A first-party definition whose records stand in folders the type can
 * name: the definition, carrying how a record names the folders above it
 * under a key no public type names, which the runtime gives as its
 * adapter's folder titles (a book section's headings title the parts its
 * id stands in, in Studio's tree).
 */
export function withFolderTitles<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  titles: FolderTitles<TDefinition>,
): TDefinition {
  return Object.freeze({ ...definition, [folderTitlesKey]: titles });
}

/**
 * The folder titles a definition carries, read from a record as read: none
 * for a record whose metadata the type does not read, or for a definition
 * that carries none.
 */
export function folderTitlesOf(
  definition: AnyEntityDefinition,
):
  | ((entity: { readonly content: string }) => Array<string | undefined>)
  | undefined {
  const found: unknown = Reflect.get(definition, folderTitlesKey);
  if (typeof found !== "function") return undefined;
  return (entity) => {
    const metadata = definition.metadata.safeParse(
      Reflect.get(entity, "metadata"),
    );
    if (!metadata.success) return [];
    const titles: unknown = Reflect.apply(found, undefined, [
      { content: entity.content, metadata: metadata.data },
    ]);
    return Array.isArray(titles)
      ? titles.map((title) => (typeof title === "string" ? title : undefined))
      : [];
  };
}

const restatedMetadataKey = Symbol("rizom.restated-metadata");

/** The metadata as the document a type wrote states it. */
export type RestateMetadata = (
  metadata: Readonly<Record<string, unknown>>,
) => Record<string, unknown>;

/**
 * A first-party definition whose encode writes what its metadata did not
 * state, such as a slug resolved from the title: the definition, carrying
 * how its metadata reads once that document is written, under a key no
 * public type names. The runtime stores the restated metadata beside the
 * document, so the next write reads what the file now says.
 */
export function restatingMetadata<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  restate: RestateMetadata,
): TDefinition {
  return Object.freeze({ ...definition, [restatedMetadataKey]: restate });
}

/** How a definition restates its stored metadata, when it does. */
export function restatedMetadataOf(
  definition: object,
): RestateMetadata | undefined {
  const found: unknown = Reflect.get(definition, restatedMetadataKey);
  return typeof found === "function"
    ? (metadata): Record<string, unknown> => {
        const restated: unknown = Reflect.apply(found, undefined, [metadata]);
        return isPlainRecord(restated) ? restated : { ...metadata };
      }
    : undefined;
}

const urlRouteKey = Symbol("rizom.url-route");

/**
 * A first-party definition created from a URL alone, as system_create hands
 * on a `source: { kind: "url" }` request and as the link plugin class's
 * interceptor captured it: the route that decides such a create, carried
 * under a key no public type names. A URL beside content or a prompt goes
 * the way content or a prompt goes.
 */
export function withUrlRoute<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  route: EntityCreateRoute<TDefinition["metadata"]>,
): TDefinition {
  return Object.freeze({ ...definition, [urlRouteKey]: route });
}

/** The route a definition carries for a create from a URL alone. */
export function urlRouteOf(definition: object): EntityCreateRoute | undefined {
  const found: unknown = Reflect.get(definition, urlRouteKey);
  return isCreateRoute(found) ? found : undefined;
}

function isCreateRoute(value: unknown): value is EntityCreateRoute {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "resolve") === "function"
  );
}

const publishedStatusesKey = Symbol("rizom.published-statuses");

/**
 * A first-party definition whose class's adapter declared the statuses a
 * published-only read (a production site build) publishes: exactly those,
 * so a record without one of them is not published, under a key no public
 * type names (an agent directory publishes approved agents only). The
 * statuses are independent of the publish-action policy, `config.publish`.
 * An empty list is refused.
 *
 * Tracked in docs/legacy-code-inventory.json (first-party-entity-runtime).
 */
export function withPublishedStatuses<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  statuses: readonly string[],
): TDefinition {
  if (statuses.length === 0) {
    throw new Error(
      `Entity "${definition.type}" must publish at least one status`,
    );
  }
  return Object.freeze({
    ...definition,
    [publishedStatusesKey]: Object.freeze([...statuses]),
  });
}

const unpublishedStatusesKey = Symbol("rizom.unpublished-statuses");

/**
 * A first-party definition whose records are published unless their status
 * is one of these, such as a document still rendering or one that failed:
 * every other status, and no status at all, counts as published for a
 * published-only read. An empty list is refused.
 */
export function withUnpublishedStatuses<
  TDefinition extends AnyEntityDefinition,
>(definition: TDefinition, statuses: readonly string[]): TDefinition {
  if (statuses.length === 0) {
    throw new Error(
      `Entity "${definition.type}" must withhold at least one status`,
    );
  }
  return Object.freeze({
    ...definition,
    [unpublishedStatusesKey]: Object.freeze([...statuses]),
  });
}

const unpublishedDashboardReadsKey = Symbol(
  "rizom.unpublished-dashboard-reads",
);

/**
 * A first-party definition whose own Dashboard widgets, for a viewer nobody
 * signed in, read its public records whatever their status, where every
 * other public reader reads published records only. The wishlist's alone:
 * a wish has no publish lifecycle, so no status of it counts as published,
 * and its Top Wishes widget shows a fixed projection of each wish (title,
 * request count, priority, status), never its body. The type stays
 * unpublished for every other reader; the widget decides what it lists.
 */
export function withUnpublishedDashboardReads<
  TDefinition extends AnyEntityDefinition,
>(definition: TDefinition): TDefinition {
  return Object.freeze({
    ...definition,
    [unpublishedDashboardReadsKey]: true,
  });
}

/** Whether a definition's own Dashboard widgets read its unpublished public records. */
export function readsUnpublishedOnDashboard(definition: object): boolean {
  return Reflect.get(definition, unpublishedDashboardReadsKey) === true;
}

/** The statuses a definition withholds from publishing, when it states them. */
export function unpublishedStatusesOf(
  definition: object,
): readonly string[] | undefined {
  const statuses: unknown = Reflect.get(definition, unpublishedStatusesKey);
  return Array.isArray(statuses) &&
    statuses.every((status) => typeof status === "string")
    ? statuses
    : undefined;
}

/** The statuses a definition publishes, when it states them. */
export function publishedStatusesOf(
  definition: object,
): readonly string[] | undefined {
  const statuses: unknown = Reflect.get(definition, publishedStatusesKey);
  return Array.isArray(statuses) &&
    statuses.every((status) => typeof status === "string")
    ? statuses
    : undefined;
}

const frontmatterSchemaKey = Symbol("rizom.frontmatter-schema");

/**
 * A first-party definition whose file header is not its metadata states the
 * header as its frontmatter schema, as its entity plugin class's adapter
 * declared it: what Studio's editor, the Obsidian vault's templates and
 * frontmatter extensions read as the type's frontmatter. A type that
 * states none keeps its metadata as its frontmatter. A type whose metadata
 * holds what its class kept out of the file (a generation error, a stated
 * slug) states the file's own, with the defaults its class gave.
 */
export function withFrontmatterSchema<TDefinition extends AnyEntityDefinition>(
  definition: TDefinition,
  schema: z.ZodObject,
): TDefinition {
  return Object.freeze({ ...definition, [frontmatterSchemaKey]: schema });
}

/** The frontmatter schema a definition states, if it states one. */
export function frontmatterSchemaOf(
  definition: object,
): z.ZodObject | undefined {
  const schema: unknown = Reflect.get(definition, frontmatterSchemaKey);
  return schema instanceof z.ZodObject ? schema : undefined;
}
