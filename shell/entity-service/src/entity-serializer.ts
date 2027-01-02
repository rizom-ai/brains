import { getErrorMessage } from "@brains/utils/error";
import {
  FRONTMATTER_BLOCK,
  generateMarkdown,
  headerlessDocument,
  readMarkdownFrontmatter,
  rewordedFields,
} from "@brains/utils/markdown-frontmatter";
import { groupsAtVisibility } from "@brains/contracts";
import { isPlainRecord } from "@brains/utils/predicates";
import { z } from "@brains/utils/zod";
import {
  NOTE_ENTITY_TYPE,
  type BaseEntity,
  type EntityAdapter,
  type EntityRegistry,
  type SourceReadOption,
} from "./types";
import {
  contentOfYamlFile,
  storedFileExtension,
  yamlFileOf,
} from "./yaml-storage";
import {
  ENTITY_SYSTEM_FIELDS,
  applyFromBrainsToMarkdown,
  applyGroupsToMarkdown,
  applyVisibilityToMarkdown,
  extractVisibilityFromMarkdown,
} from "./frontmatter";
import { startingVisibility } from "./publish-policy";
import type { Logger } from "@brains/utils/logger";
import type { EntityData } from "./entity-data";
import type { EntityContentForm } from "./entity-write-contracts";
import { toEntityValidationError } from "./errors";
import { stableJson } from "./entity-revision";
import { unkeptBodyText, type UnkeptTextOptions } from "./unkept-body-text";
import {
  dropFields,
  isEmptyProperty,
  isUnreadField,
  objectShapeOf,
  preserveSourceFrontmatter,
  unwrittenFields,
  type HeaderSchemas,
  withoutFrontmatterFields,
} from "./frontmatter-extensions";

/**
 * Whether two frontmatter values are the same, whatever their keys' order:
 * parsed YAML, so plain objects, arrays and scalars. The serializer runs in
 * browser bundles too, so it cannot reach node:util.
 */
function sameValue(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => sameValue(item, right[index]))
    );
  }
  if (isPlainRecord(left) && isPlainRecord(right)) {
    const keys = Object.keys(left);
    return (
      keys.length === Object.keys(right).length &&
      keys.every(
        (key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]),
      )
    );
  }
  return Object.is(left, right);
}

/** Whether two values are the same words, one of them perhaps as a list. */
function saysTheSame(stated: unknown, held: unknown): boolean {
  const words = (value: unknown): string =>
    JSON.stringify([value].flat().map(String));
  return sameValue(stated, held) || words(stated) === words(held);
}

/** Whether written text is the timestamp an unquoted date in a file reads as. */
function isSameDate(stated: unknown, written: unknown): boolean {
  return (
    stated instanceof Date &&
    !Number.isNaN(stated.getTime()) &&
    stated.toISOString() === written
  );
}

/** The header block of a document as written, or none. */
export function headerText(markdown: string): string | undefined {
  return HEADER.exec(markdown)?.[0].replace(/\n$/u, "");
}

/**
 * The written document's frontmatter in the order of the document it
 * replaces: each written key where that document has it, the document's
 * own value when it equals the written one (so a nested value keeps its
 * key order), and the keys the document lacks after the rest. A field
 * `keepsText` names stays in its author's words while its value is the same.
 */
function inDocumentOrder(
  written: string,
  replaced: string,
  entityType: string,
  places: readonly (readonly string[])[] = [],
  keepsText: (key: string, value: unknown) => boolean = (): boolean => false,
): string {
  // A header the write leaves as the document it replaces states it is
  // kept byte for byte: its author's YAML style is not redrawn.
  const writtenHeader = headerText(written);
  if (writtenHeader !== undefined && writtenHeader === headerText(replaced))
    return written;
  const source = headerOf(replaced);
  const target = readMarkdownFrontmatter(written);
  if (!isPlainRecord(source) || !isPlainRecord(target.data)) return written;
  // An unstructured note owns the whole file. Reassembling its visibility
  // and unclaimed fields can redraw the YAML even for a prose-only edit.
  // Reuse only a complete header the parser consumes in full, and only if
  // every value (including access policy) matches what we would write.
  if (
    entityType === NOTE_ENTITY_TYPE &&
    writtenHeader !== undefined &&
    sameValue(source, target.data)
  ) {
    const original = FRONTMATTER_BLOCK.exec(replaced)?.[0];
    if (original && readMarkdownFrontmatter(original).content === "") {
      return (
        (original.endsWith("\n") ? original : `${original}\n`) + target.content
      );
    }
  }
  const fields = target.data;
  // A key the written document states in place of one the replaced
  // document holds (one stored form's key for another's) takes its place.
  const standIns = (key: string): string[] =>
    places
      .filter((group) => group.includes(key))
      .flatMap((group) =>
        group.filter(
          (other) =>
            other !== key &&
            Object.hasOwn(fields, other) &&
            !Object.hasOwn(source, other),
        ),
      );
  const placed = Object.keys(source).flatMap((key) =>
    Object.hasOwn(fields, key) ? [key] : standIns(key),
  );
  // A key the written document adds takes the place its place group's
  // order gives it among the group's keys already placed: before the first
  // that follows it in the group, else after the last (a list's aliases
  // follow the list). Any other added key closes the header.
  const ordered = Object.keys(fields)
    .filter((key) => !Object.hasOwn(source, key) && !placed.includes(key))
    .reduce<string[]>(
      (list, key) => {
        const group = places.find((members) => members.includes(key));
        if (!group) return [...list, key];
        const rank = group.indexOf(key);
        const before = list.findIndex(
          (held) => group.includes(held) && group.indexOf(held) > rank,
        );
        const at =
          before >= 0
            ? before
            : list.reduce(
                (last, held, index) =>
                  group.includes(held) ? index + 1 : last,
                list.length,
              );
        return [...list.slice(0, at), key, ...list.slice(at)];
      },
      [...new Set(placed)],
    );
  const result = Object.fromEntries(
    ordered.map((key) => [
      key,
      sameValue(source[key], fields[key]) ||
      (keepsText(key, source[key]) && isSameDate(source[key], fields[key]))
        ? source[key]
        : fields[key],
    ]),
  );
  return generateMarkdown(result, target.content, {
    document: replaced,
    keepsText: (key) => keepsText(key, source[key]),
  });
}

/** A document's header, or none when it has none or it does not parse. */
function headerOf(markdown: string): Record<string, unknown> | undefined {
  try {
    const { data } = readMarkdownFrontmatter(markdown);
    return isPlainRecord(data) ? data : undefined;
  } catch {
    // A stored header kept for an editor to repair states nothing a write
    // can keep: the write is ordered and stated as the type declares it.
    return undefined;
  }
}

/** The value a schema supplies for a key a document leaves out, if any. */
function schemaDefault(schema: unknown): { value: unknown } | undefined {
  if (!(schema instanceof z.ZodType)) return undefined;
  const result = schema.safeParse(undefined);
  return result.success && result.data !== undefined
    ? { value: result.data }
    : undefined;
}

/**
 * The written document without a key the document it replaces does not
 * state and whose value is the one the schema supplies: a file states only
 * what its author stated. Metadata keeps the default, so readers see it
 * whether or not the file says so.
 */
function withoutUnstatedDefaults(
  written: string,
  replaced: string,
  schema: z.ZodObject<z.ZodRawShape> | undefined,
): string {
  if (!schema) return written;
  const document = readMarkdownFrontmatter(written);
  if (!isPlainRecord(document.data)) return written;
  const source = headerOf(replaced) ?? {};
  const fields = Object.entries(document.data);
  const kept = fields.filter(([key, value]) => {
    if (
      key === "visibility" ||
      key === "groups" ||
      key === "fromBrains" ||
      Object.hasOwn(source, key)
    )
      return true;
    const supplied = schemaDefault(schema.shape[key]);
    return !supplied || !sameValue(supplied.value, value);
  });
  if (kept.length === fields.length) return written;
  return kept.length > 0
    ? generateMarkdown(Object.fromEntries(kept), document.content, {
        document: written,
      })
    : headerlessDocument(document.content);
}

const HEADER = /^---[^\n]*\n(?:[\s\S]*?\n)?---(?:\n|$)/u;

/**
 * A text document framed the one way every path writes it: the header,
 * then the body with no blank line above it and one newline at its end. A
 * document without a body is its header and one empty line.
 */
export function framedDocument(markdown: string): string {
  const header = HEADER.exec(markdown)?.[0];
  const rest = header === undefined ? markdown : markdown.slice(header.length);
  const body = rest.replace(/^(?:[ \t]*\n)+/u, "").trimEnd();
  if (header === undefined) return body.length > 0 ? `${body}\n` : "";
  const closed = header.endsWith("\n") ? header : `${header}\n`;
  return body.length > 0 ? `${closed}${body}\n` : `${closed}\n`;
}

/** What of a type's adapter settles the form its writes hand in. */
export type WrittenFormAdapter = Pick<
  EntityAdapter<BaseEntity>,
  "metadataFromFrontmatter" | "contentIsDocument"
>;

/**
 * Whether a write to a type hands in the whole document: its writer says
 * so, or the type's content is its document, as every type's is but one
 * whose reads hand back the body alone.
 */
export function writesDocument(
  adapter: WrittenFormAdapter,
  form: EntityContentForm | undefined,
): boolean {
  return (
    form === "document" ||
    adapter.metadataFromFrontmatter !== true ||
    adapter.contentIsDocument === true
  );
}

/**
 * Written content as the document every later step reads: a document is
 * that already; a body becomes one that states no header, so nothing it
 * opens with is read as one.
 */
export function writtenDocument(
  adapter: WrittenFormAdapter,
  content: string,
  form: EntityContentForm | undefined,
): string {
  return writesDocument(adapter, form) ? content : headerlessDocument(content);
}

/**
 * EntitySerializer handles conversion between entities and markdown
 * Extracted from EntityService for single responsibility
 */
export class EntitySerializer {
  private entityRegistry: EntityRegistry;
  private logger: Logger;

  constructor(entityRegistry: EntityRegistry, logger: Logger) {
    this.entityRegistry = entityRegistry;
    this.logger = logger.child("EntitySerializer");
  }

  /**
   * Serialize an entity to markdown format. `stored` is the markdown the
   * entity replaces, given when the update carries a declared type's body
   * alone: the authored frontmatter the type does not write is kept from it.
   */
  public serializeEntity(entity: BaseEntity, stored?: string): string {
    const adapter = this.entityRegistry.getAdapter(entity.entityType);
    const assetBacked =
      this.entityRegistry.getEntityTypeConfig(entity.entityType)
        .binaryStorage === "asset";
    // An asset-backed row stores the bare reference; its policy lives on the row.
    const markdown = adapter.toMarkdown(entity);
    const serialized = assetBacked
      ? markdown
      : applyFromBrainsToMarkdown(
          applyGroupsToMarkdown(
            applyVisibilityToMarkdown(
              markdown,
              entity.visibility,
              startingVisibility(entity.entityType, this.entityRegistry),
            ),
            groupsAtVisibility(entity.groups, entity.visibility),
          ),
          entity.fromBrains ?? [],
        );
    const yaml =
      storedFileExtension(
        this.entityRegistry.getEntityTypeConfig(entity.entityType).storage,
      ) === ".yaml";
    const ownerSchema =
      adapter.writtenFrontmatterSchema ?? adapter.frontmatterSchema;
    const extensions = this.entityRegistry.getFrontmatterExtensions(
      entity.entityType,
    );
    const groupingFields = this.entityRegistry
      .getGroupings()
      .filter((grouping) => grouping.types.includes(entity.entityType))
      .map((grouping) => grouping.field);
    // A YAML file is data: a value its type reads past is no property there.
    const schemas: HeaderSchemas = yaml ? {} : adapter;
    const written = preserveSourceFrontmatter(
      stored === undefined
        ? entity.content
        : unwrittenSource(stored, serialized),
      serialized,
      assetBacked ? undefined : ownerSchema,
      extensions,
      groupingFields,
      [
        ...unwrittenFields(
          this.entityRegistry.getEntityTypeConfig(entity.entityType),
        ),
        // A key the type states in the body stays out of the header.
        ...(adapter.bodyFieldKeys ?? []),
      ],
      schemas,
    );
    // Bytes keep the form they were handed; text takes the stored form.
    if (
      this.entityRegistry.getEntityTypeConfig(entity.entityType)
        .binaryStorage !== undefined
    ) {
      return written;
    }
    const replaced = stored ?? entity.content;
    // A note's header is its author's text. In another type's, a field the
    // brain does not write keeps its text where YAML would reword it.
    const reworded = rewordedFields(replaced);
    const brainWritten = new Set([
      "visibility",
      "groups",
      "fromBrains",
      ...Object.keys(ownerSchema?.shape ?? {}),
      ...extensions.flatMap((schema) => Object.keys(schema.shape)),
      ...groupingFields,
    ]);
    const ordered = inDocumentOrder(
      written,
      replaced,
      entity.entityType,
      adapter.headerKeyPlaces ?? [],
      (key, value) =>
        entity.entityType === NOTE_ENTITY_TYPE ||
        (reworded.has(key) &&
          (!brainWritten.has(key) || isUnreadField(schemas, key, value))),
    );
    const framed = framedDocument(
      adapter.metadataFromFrontmatter === true
        ? withoutUnstatedDefaults(ordered, replaced, adapter.frontmatterSchema)
        : ordered,
    );
    // A YAML type's document is the one its file holds: its header, and
    // nothing under it. Text written there is unkept text (below).
    return yaml
      ? contentOfYamlFile(yamlFileOf(headerText(framed) ?? framed))
      : framed;
  }

  /**
   * Why text a document holds under its header is not in its stored form, a
   * message for each passage: what a write refuses, and a file is left with.
   */
  public unkeptText(
    markdown: string,
    stored: string,
    entityType: string,
    options?: UnkeptTextOptions,
  ): string[] {
    const config = this.entityRegistry.getEntityTypeConfig(entityType);
    if (config.binaryStorage !== undefined) return [];
    const type = {
      shape: this.entityRegistry.getAdapter(entityType).bodyShape,
      fieldsOnly: storedFileExtension(config.storage) === ".yaml",
    };
    return unkeptBodyText(markdown, stored, type, options);
  }

  /**
   * The header keys a document holds that its type does not name, at the
   * top level or one level inside an object the type owns, as `parent.key`:
   * kept as written, and reported by whoever wrote them.
   */
  public unknownFrontmatterKeys(
    markdown: string,
    entityType: string,
  ): string[] {
    const adapter = this.entityRegistry.getAdapter(entityType);
    const config = this.entityRegistry.getEntityTypeConfig(entityType);
    const schemas = [
      adapter.frontmatterSchema,
      adapter.writtenFrontmatterSchema,
    ].filter((schema) => schema !== undefined);
    const header = headerOf(markdown);
    if (config.binaryStorage !== undefined || schemas.length === 0 || !header)
      return [];
    const known = new Set([
      ...schemas.flatMap((schema) => Object.keys(schema.shape)),
      ...this.entityRegistry
        .getFrontmatterExtensions(entityType)
        .flatMap((schema) => Object.keys(schema.shape)),
      ...this.entityRegistry
        .getGroupings()
        .filter((grouping) => grouping.types.includes(entityType))
        .map((grouping) => grouping.field),
      ...ENTITY_SYSTEM_FIELDS,
      ...unwrittenFields(config),
    ]);
    const unwritten = new Set(unwrittenFields(config));
    return Object.entries(header).flatMap(([key, value]) => {
      if (!known.has(key)) return [key];
      if (!isPlainRecord(value)) return [];
      const shapes = schemas
        .map((schema) => objectShapeOf(schema.shape[key]))
        .filter((shape) => shape !== undefined);
      if (shapes.length === 0) return [];
      return Object.keys(value)
        .filter(
          (nested) =>
            !shapes.some((shape) => Object.hasOwn(shape, nested)) &&
            !unwritten.has(`${key}.${nested}`),
        )
        .map((nested) => `${key}.${nested}`);
    });
  }

  /**
   * The header keys of a file whose stored form does not hold what the file
   * says there, as `key` or `parent.key`: the type reads the field and
   * keeps nothing of it, or reads past a value it does not accept and states
   * its own. None for a key the type has retired, or states elsewhere.
   */
  public unkeptFrontmatterKeys(
    markdown: string,
    stored: string,
    entityType: string,
  ): string[] {
    const adapter = this.entityRegistry.getAdapter(entityType);
    const config = this.entityRegistry.getEntityTypeConfig(entityType);
    const shape = adapter.frontmatterSchema?.shape ?? {};
    const header = headerOf(markdown);
    const kept = headerOf(stored) ?? {};
    if (config.binaryStorage !== undefined || !header) return [];
    const elsewhere = new Set([
      ...unwrittenFields(config),
      ...(adapter.bodyFieldKeys ?? []),
    ]);
    return Object.entries(header).flatMap(([key, value]) => {
      // A property left empty says nothing that could be lost.
      if (
        !Object.hasOwn(shape, key) ||
        elsewhere.has(key) ||
        isEmptyProperty(value)
      )
        return [];
      if (!Object.hasOwn(kept, key)) return [key];
      const held = kept[key];
      if (isPlainRecord(value) && isPlainRecord(held))
        return Object.keys(value)
          .filter((nested) => !Object.hasOwn(held, nested))
          .map((nested) => `${key}.${nested}`)
          .filter((path) => !elsewhere.has(path));
      return isUnreadField(adapter, key, value) && !saysTheSame(value, held)
        ? [key]
        : [];
    });
  }

  /**
   * Deserialize markdown content to an entity (partial)
   * Returns parsed fields from markdown - caller should merge with metadata
   */
  public deserializeEntity(
    markdown: string,
    entityType: string,
  ): Partial<BaseEntity> {
    const adapter = this.entityRegistry.getAdapter(entityType);
    const current = withoutFrontmatterFields(
      markdown,
      this.retiredFields(entityType),
    );
    let parsedFromMarkdown: Partial<BaseEntity>;
    try {
      parsedFromMarkdown = adapter.fromMarkdown(current);
    } catch (error) {
      throw toEntityValidationError(entityType, error) ?? error;
    }
    const {
      metadata: parsedMetadata,
      visibility: _parsedVisibility,
      ...parsed
    } = parsedFromMarkdown;
    // Left unset when the file declares no visibility, so callers can tell
    // "the file said nothing" from "the file said public".
    const visibility = extractVisibilityFromMarkdown(markdown);
    const metadata = this.stripPolicyMetadata(
      this.entityRegistry.projectMetadata(
        entityType,
        current,
        parsedMetadata ?? {},
      ),
      entityType,
    );
    return {
      ...parsed,
      ...(visibility && { visibility }),
      metadata,
    };
  }

  /**
   * Convert a database row to a validated entity, or null if parsing/validation fails
   */
  public async convertToEntity(
    entityData: EntityData,
    source?: SourceReadOption,
  ): Promise<BaseEntity | null> {
    try {
      return this.reconstructEntity(entityData, source);
    } catch (error) {
      const errorMessage = getErrorMessage(error);
      this.logger.error(
        `Failed to parse entity of type ${entityData.entityType} with ID ${entityData.id}: ${errorMessage}`,
      );
      return null;
    }
  }

  /**
   * Convert multiple database rows to entities, skipping any that fail validation
   */
  public async convertToEntities(
    rows: EntityData[],
    entityType: string,
    source?: SourceReadOption,
  ): Promise<BaseEntity[]> {
    const entityList: BaseEntity[] = [];

    for (const entityData of rows) {
      try {
        entityList.push(this.reconstructEntity(entityData, source));
      } catch (error) {
        const errorMessage = getErrorMessage(error);
        this.logger.error(
          `Failed to parse entity of type ${entityType} with ID ${entityData.id}: ${errorMessage}`,
        );
      }
    }

    return entityList;
  }

  /**
   * Reconstruct a typed entity from a database row by merging DB fields,
   * metadata, and adapter-parsed content, then validating against the schema.
   *
   * A type whose metadata is its frontmatter may hold rows an entity plugin
   * class stored, whose metadata the declaration no longer accepts until the
   * boot pass re-derives it. Such a row reads with the metadata re-derived
   * from its stored markdown, as the pass derives it; nothing is written. A
   * row whose markdown does not decode either fails as it would have.
   */
  public reconstructEntity(
    entityData: EntityData,
    source?: SourceReadOption,
  ): BaseEntity {
    try {
      return this.reconstructFromRow(entityData, source);
    } catch (error) {
      const derived = this.declaredMetadataFromMarkdown(entityData);
      if (!derived) throw error;
      return this.reconstructFromRow(
        { ...entityData, metadata: derived },
        source,
      );
    }
  }

  /**
   * A declared type's metadata as its stored markdown declares it, or
   * undefined for another type or markdown that does not decode.
   */
  private declaredMetadataFromMarkdown(
    entityData: EntityData,
  ): Record<string, unknown> | undefined {
    const { entityType, content } = entityData;
    if (
      !this.entityRegistry.hasEntityType(entityType) ||
      this.entityRegistry.getAdapter(entityType).metadataFromFrontmatter !==
        true
    ) {
      return undefined;
    }
    try {
      return this.deserializeEntity(content, entityType).metadata ?? {};
    } catch {
      return undefined;
    }
  }

  private reconstructFromRow(
    entityData: EntityData,
    source?: SourceReadOption,
  ): BaseEntity {
    const adapter = this.entityRegistry.getAdapter(entityData.entityType);
    // Stored content keeps retired keys until rewritten; parse past them.
    const parsedContent = adapter.fromMarkdown(
      withoutFrontmatterFields(
        entityData.content,
        this.retiredFields(entityData.entityType),
      ),
    );
    // Strip parsed metadata — DB metadata is the source of truth.
    // `system_update({ operation: { fields } })` mutates DB metadata without touching
    // markdown, so parsed frontmatter can be stale. Body-parsed top-level
    // fields (e.g. `about`, `skills`) still land via parsedRest.
    const {
      metadata: _parsedMeta,
      visibility: _parsedVisibility,
      ...parsedRest
    } = parsedContent;

    const entity: unknown = {
      id: entityData.id,
      entityType: entityData.entityType,
      content: entityData.content,
      contentHash: entityData.contentHash,
      created: new Date(entityData.created).toISOString(),
      updated: new Date(entityData.updated).toISOString(),
      visibility: entityData.visibility,
      ...parsedRest,
      ...this.stripPolicyMetadata(entityData.metadata, entityData.entityType),
      metadata: this.stripPolicyMetadata(
        entityData.metadata,
        entityData.entityType,
      ),
    };

    // Joined after the type's schema, which need not know the fields.
    const parsed: BaseEntity = {
      ...adapter.schema.parse(entity),
      ...(entityData.groups?.length ? { groups: entityData.groups } : {}),
      ...(entityData.fromBrains?.length
        ? { fromBrains: entityData.fromBrains }
        : {}),
      ...(entityData.createdBy && { createdBy: entityData.createdBy }),
      ...(entityData.updatedBy && { updatedBy: entityData.updatedBy }),
      ...(entityData.frozen && { frozen: true }),
    };
    // A declared type reads back its decoded body; its source is the stored
    // markdown. Every other type's content is the stored markdown already.
    return source === true && adapter.metadataFromFrontmatter === true
      ? { ...parsed, content: entityData.content }
      : parsed;
  }

  /**
   * Prepare entity for database storage
   */
  public prepareEntityForStorage(
    entity: BaseEntity,
    entityType: string,
    stored?: string,
  ): {
    markdown: string;
    metadata: Record<string, unknown>;
  } {
    // Get adapter for the entity type
    const adapter = this.entityRegistry.getAdapter(entityType);

    // Convert to markdown using adapter
    const markdown = this.serializeEntity(entity, stored);

    // Extract metadata using adapter, keeping visibility as a top-level field.
    const metadata = this.stripPolicyMetadata(
      this.entityRegistry.projectMetadata(
        entityType,
        markdown,
        adapter.extractMetadata(entity),
      ),
      entityType,
    );

    return { markdown, metadata };
  }

  /**
   * Whether an update carries frontmatter for a type whose metadata is its
   * frontmatter: what it writes there is told from what a read handed back
   * against the stored document.
   */
  public carriesFrontmatter(
    entity: BaseEntity,
    form: EntityContentForm | undefined,
  ): boolean {
    return (
      this.entityRegistry.getAdapter(entity.entityType)
        .metadataFromFrontmatter === true &&
      !this.keepsStoredFrontmatter(entity, form)
    );
  }

  /**
   * Whether an update has to keep authored frontmatter from the stored
   * record: a declared type's reads hand back its body alone, so a writer
   * that sends the body back has not seen that frontmatter, and leaving it
   * out removes nothing. A writer that sends the whole document, as a file
   * import or an editor does, states all of it in its header; a document
   * that states no header, such as a file saved without one, removes
   * nothing either, so its memberships and extension fields stay.
   */
  public keepsStoredFrontmatter(
    entity: BaseEntity,
    form: EntityContentForm | undefined,
  ): boolean {
    if (
      this.entityRegistry.getAdapter(entity.entityType)
        .metadataFromFrontmatter !== true
    ) {
      return false;
    }
    if (!this.writesDocument(entity.entityType, form)) return true;
    const written = readMarkdownFrontmatter(entity.content);
    return (
      !isPlainRecord(written.data) || Object.keys(written.data).length === 0
    );
  }

  /**
   * Whether a write hands in the whole document: its writer says so, or the
   * type's content is its document, as every type's is but one whose reads
   * hand back the body alone.
   */
  public writesDocument(
    entityType: string,
    form: EntityContentForm | undefined,
  ): boolean {
    return writesDocument(this.entityRegistry.getAdapter(entityType), form);
  }

  /**
   * A written entity with its content as the document every later step
   * reads (`writtenDocument`).
   */
  public asDocument<T extends { entityType: string; content: string }>(
    entity: T,
    form: EntityContentForm | undefined,
  ): T {
    return {
      ...entity,
      content: writtenDocument(
        this.entityRegistry.getAdapter(entity.entityType),
        entity.content,
        form,
      ),
    };
  }

  /**
   * An update to a type whose metadata is its frontmatter, with the
   * frontmatter it writes carried into its metadata: it is laid over the
   * metadata the caller read and decoded through the type's adapter, so the
   * stored metadata matches the stored frontmatter at once rather than at
   * the next import. Only the fields the caller wrote are laid over: a type
   * read as written hands back its header as stored, so a field update that
   * changes its metadata returns that header unchanged, and a header field
   * that still reads as `stored` holds is the read's, not a write.
   */
  public withFrontmatterWrites<T extends BaseEntity>(
    entity: T,
    stored?: string,
  ): T {
    const adapter = this.entityRegistry.getAdapter(entity.entityType);
    if (adapter.metadataFromFrontmatter !== true) return entity;
    const document = readMarkdownFrontmatter(entity.content);
    if (!isPlainRecord(document.data)) return entity;
    const written = writtenOver(document.data, stored);
    if (Object.keys(written).length === 0) return entity;
    // The adapter writes a document: the body is framed as one stating no
    // header, so nothing it opens with is read as one.
    const encoded = readMarkdownFrontmatter(
      adapter.toMarkdown({
        ...entity,
        content: headerlessDocument(document.content),
      }),
    );
    let decoded: Partial<BaseEntity>;
    try {
      decoded = adapter.fromMarkdown(
        generateMarkdown(
          {
            // The header as handed in keeps the fields metadata does not
            // name; metadata states its own; the fields written win.
            ...document.data,
            ...(isPlainRecord(encoded.data) ? encoded.data : {}),
            ...written,
          },
          document.content,
        ),
      );
    } catch (error) {
      throw toEntityValidationError(entity.entityType, error) ?? error;
    }
    return {
      ...entity,
      metadata: this.stripPolicyMetadata(
        decoded.metadata ?? entity.metadata,
        entity.entityType,
      ),
    };
  }

  /**
   * The entity with its type's retired fields left out of its content, so
   * validators and storage see only the fields the type still owns. Its
   * content is a document (`asDocument`): a body handed in here would have
   * the block of fields it opens with read as its header.
   */
  public withoutRetiredFields<
    T extends { entityType: string; content: string },
  >(entity: T): T {
    const content = withoutFrontmatterFields(
      entity.content,
      this.retiredFields(entity.entityType),
    );
    return content === entity.content ? entity : { ...entity, content };
  }

  /** Metadata without policy fields or the type's retired fields. */
  private stripPolicyMetadata(
    metadata: Record<string, unknown>,
    entityType: string,
  ): Record<string, unknown> {
    const {
      visibility: _visibility,
      groups: _groups,
      fromBrains: _fromBrains,
      ...rest
    } = metadata;
    const unwritten = unwrittenFields(
      this.entityRegistry.getEntityTypeConfig(entityType),
    );
    return dropFields(rest, unwritten) ?? rest;
  }

  private retiredFields(entityType: string): readonly string[] {
    return (
      this.entityRegistry.getEntityTypeConfig(entityType).retiredFields ?? []
    );
  }
}

/**
 * The stored frontmatter a serialized document does not write, as a source
 * for preserving it: what the type writes comes from the entity, never the
 * stored copy.
 */
function unwrittenSource(stored: string, serialized: string): string {
  const storedFields = readMarkdownFrontmatter(stored).data;
  const written = readMarkdownFrontmatter(serialized).data;
  if (!isPlainRecord(storedFields)) return "";
  const kept = Object.fromEntries(
    Object.entries(storedFields).filter(
      ([key]) => !isPlainRecord(written) || !Object.hasOwn(written, key),
    ),
  );
  return Object.keys(kept).length > 0 ? generateMarkdown(kept, "") : "";
}

/**
 * The header fields an update writes: each one whose value differs from the
 * header `stored` holds, or every field when there is no stored document.
 */
function writtenOver(
  header: Record<string, unknown>,
  stored: string | undefined,
): Record<string, unknown> {
  if (stored === undefined) return header;
  let storedHeader: unknown;
  try {
    storedHeader = readMarkdownFrontmatter(stored).data;
  } catch {
    // A stored header that does not parse, kept for an editor to repair,
    // holds nothing to tell a read from a write: every field is written.
    return header;
  }
  if (!isPlainRecord(storedHeader)) return header;
  return Object.fromEntries(
    Object.entries(header).filter(
      ([key, value]) =>
        !Object.hasOwn(storedHeader, key) ||
        stableJson(value) !== stableJson(storedHeader[key]),
    ),
  );
}
