import { isDeepStrictEqual } from "node:util";
import { diffArrays } from "diff";
import {
  FRONTMATTER_BLOCK,
  generateMarkdown,
  headerlessDocument,
  mergeMarkdownFrontmatter,
  parseMarkdown,
  updateFrontmatterField,
} from "@brains/utils/markdown-frontmatter";
import {
  bodyFieldsOfAdapter,
  changedBrainOwnedFields,
  contentVisibilitySchema,
  editableFieldsOf,
  extractGroupsFromMarkdown,
  extractVisibilityFromMarkdown,
  changesBesideStatus,
  getPublishBoundaryState,
  updateActionsAt,
  type EntityWriteAction,
} from "@brains/entity-service";
import type { BaseEntity, EntityContentForm } from "@brains/entity-service";
import { entityGroupsSchema } from "@brains/contracts";
import { setCoverImageId, setOgImageId } from "@brains/image";
import { z } from "@brains/utils/zod";
import { getErrorMessage } from "@brains/utils/error";
import { RefusedTextError } from "@brains/utils/unkept-text";
import type { SystemServices } from "./types";
import type { ContentEdit, UpdateOperationInput } from "./schemas";
import { applyContentEdits } from "./content-edits";
import { notSettableError } from "./field-changes";

/**
 * What an update asks for once edits are applied and a source is resolved: a
 * full content replacement or a set of field changes, never both.
 */
export type UpdateOperation =
  | {
      kind: "fields";
      fields: NonNullable<UpdateOperationInput["fields"]>;
    }
  | {
      kind: "content";
      content: string;
      /** What the replacement is: the body, or the whole document. */
      form: EntityContentForm;
    };

/** An entity as an adapter serializes it: its content a document. */
function asDocument(entity: BaseEntity, form: EntityContentForm): BaseEntity {
  return form === "document"
    ? entity
    : { ...entity, content: headerlessDocument(entity.content) };
}

/**
 * Changed lines a replacement preview still lists. Beyond it the preview says
 * the content is replaced wholesale. A count of edits, not a clock, so the
 * same replacement previews the same way on a loaded machine; and a small
 * one, because the diff's work grows with the document's length times this
 * bound (two unrelated 3000-line documents took 8 s to reach 4000 on a CI
 * runner), and a preview of more changed lines than this is not read anyway.
 */
const MAX_PREVIEW_DIFF_EDITS = 400;

interface UpdateError {
  success: false;
  error: string;
}

/**
 * Whether a store holds what an update asked for: an equal value, or for a
 * requested null, no key at all.
 */
export function fieldPersists(
  store: Record<string, unknown>,
  key: string,
  requested: unknown,
): boolean {
  if (requested === null) return !Object.hasOwn(store, key);
  return Object.hasOwn(store, key) && isDeepStrictEqual(store[key], requested);
}

export function sourceFieldKeys(
  entityType: string,
  registry: SystemServices["entityRegistry"],
): Set<string> {
  return new Set([
    ...registry
      .getFrontmatterExtensions(entityType)
      .flatMap((schema) => Object.keys(schema.shape)),
    ...registry
      .getGroupings()
      .filter((grouping) => grouping.types.includes(entityType))
      .map((grouping) => grouping.field),
  ]);
}

function currentFieldValue(
  entity: BaseEntity,
  key: string,
  sourceFields: ReadonlySet<string>,
): unknown {
  if (sourceFields.has(key))
    return parseMarkdown(entity.content).frontmatter[key];
  if (key === "visibility") return entity.visibility;
  return key === "groups" ? entity.groups?.join(", ") : entity.metadata[key];
}

/**
 * A declared type's entity, with the stored frontmatter its own fields do
 * not cover laid over its body, so a field update to a grouping or other
 * frontmatter extension sees the value stored and keeps every other field
 * the document carries. Its reads hand back its body alone, and those
 * fields live only in the stored document; an entity plugin class's
 * content is the stored document already. `form` says which of the two
 * the entity's content is; what is handed back is a document.
 */
export function withStoredSourceFields(
  entity: BaseEntity,
  stored: string,
  form: EntityContentForm,
): BaseEntity {
  // The document the update replaces, every key in its place
  // (docs/external-plugin-authoring.md, The stored format): the write keeps its order and what it
  // states. The type's own values still come from its metadata, which an
  // encode states over these; visibility and groups are the record's own.
  const document = parseMarkdown(stored);
  const kept = Object.fromEntries(
    Object.entries(document.frontmatter).filter(
      ([key]) => key !== "visibility" && key !== "groups",
    ),
  );
  // A body goes under the header as it is, whatever it opens with; a type
  // read as its stored document keeps its own header, these fields laid
  // over it.
  if (form === "body")
    return {
      ...entity,
      content: generateMarkdown(kept, entity.content, { document: stored }),
    };
  return Object.keys(kept).length === 0
    ? entity
    : { ...entity, content: mergeMarkdownFrontmatter(kept, entity.content) };
}

/**
 * Who may read the record once this operation is applied: what its fields or
 * its document state, and otherwise what is stored. A body's opening lines
 * are text and state nothing.
 */
export function readersAfter(
  entity: Pick<BaseEntity, "visibility" | "groups">,
  operation: UpdateOperation,
): Pick<BaseEntity, "visibility" | "groups"> {
  if (operation.kind === "fields") {
    const { visibility, groups } = operation.fields;
    return {
      visibility:
        visibility === undefined
          ? entity.visibility
          : contentVisibilitySchema.parse(visibility),
      // Null keeps the record for no group, as it removes any field.
      groups:
        groups === undefined
          ? (entity.groups ?? [])
          : entityGroupsSchema.parse(groups ?? []),
    };
  }
  const document =
    operation.form === "document" ? operation.content : undefined;
  return {
    visibility:
      (document === undefined
        ? undefined
        : extractVisibilityFromMarkdown(document)) ?? entity.visibility,
    groups:
      (document === undefined
        ? undefined
        : extractGroupsFromMarkdown(document)) ??
      entity.groups ??
      [],
  };
}

export function applyFieldUpdates(
  entity: BaseEntity,
  fields: Record<string, unknown>,
  registry: SystemServices["entityRegistry"],
  form: EntityContentForm,
): BaseEntity {
  const {
    visibility: _visibility,
    groups: _groups,
    coverImageId,
    ogImageId,
    ...metadataFields
  } = fields;

  const withCoverImage = Object.hasOwn(fields, "coverImageId")
    ? setCoverImageId(
        entity,
        typeof coverImageId === "string" ? coverImageId : null,
        form,
      )
    : entity;

  const withOgImage = Object.hasOwn(fields, "ogImageId")
    ? setOgImageId(
        withCoverImage,
        typeof ogImageId === "string" ? ogImageId : null,
        form,
      )
    : withCoverImage;

  const nextMetadata = { ...withOgImage.metadata };
  for (const [key, value] of Object.entries(metadataFields)) {
    if (value === null) {
      delete nextMetadata[key];
    } else {
      nextMetadata[key] = value;
    }
  }

  const nextEntity: BaseEntity & Record<string, unknown> = {
    ...withOgImage,
    ...readersAfter(entity, { kind: "fields", fields }),
    metadata: nextMetadata,
  };

  // Keep metadata-backed top-level fields in sync before adapter serialization.
  // DB metadata is the source of truth on read, but adapters serialize from the
  // typed entity shape; without this, field updates can persist fresh metadata
  // beside stale frontmatter content.
  for (const [key, value] of Object.entries(metadataFields)) {
    if (value === null) {
      delete nextEntity[key];
    } else {
      nextEntity[key] = value;
    }
  }

  const sourceFields = sourceFieldKeys(entity.entityType, registry);
  // A declared type's document carries its own fields too, where it read
  // the stored one: a field it writes from its metadata that the update sets
  // or removes is set or removed there, so the stored copy does not bring a
  // removed one back. A header key it does not write from metadata (a
  // grouping definitions document's groupings) is never written this way.
  const adapter = registry.getAdapter(entity.entityType);
  const writes = new Set(
    Object.keys(
      (adapter.writtenFrontmatterSchema ?? adapter.frontmatterSchema)?.shape ??
        {},
    ),
  );
  const header =
    adapter.metadataFromFrontmatter === true && form === "document"
      ? parseMarkdown(nextEntity.content).frontmatter
      : {};
  let authored = false;
  for (const [key, value] of Object.entries(fields)) {
    if (sourceFields.has(key)) {
      nextEntity.content = updateFrontmatterField(
        nextEntity.content,
        key,
        value,
      );
      authored = true;
    } else if (Object.hasOwn(header, key) && writes.has(key)) {
      nextEntity.content = updateFrontmatterField(
        nextEntity.content,
        key,
        value,
      );
    }
  }
  if (authored)
    nextEntity.metadata = registry.projectMetadata(
      entity.entityType,
      nextEntity.content,
      nextMetadata,
    );
  // A declared type read as its body alone has no header to set a field in.
  // The field is set in the file as the type stores it, and the file is read
  // back, so its codec says what the value is: a note's title set this way is
  // stated, and written to its file instead of left to its heading.
  const stated = Object.keys(metadataFields).filter(
    (key) => writes.has(key) && !sourceFields.has(key),
  );
  if (
    adapter.metadataFromFrontmatter === true &&
    form === "body" &&
    stated.length > 0
  ) {
    let document = adapter.toMarkdown(asDocument(nextEntity, form));
    for (const key of stated)
      document = updateFrontmatterField(document, key, metadataFields[key]);
    const decoded = adapter.fromMarkdown(document).metadata ?? {};
    const metadata = { ...nextEntity.metadata };
    for (const key of writes) {
      if (Object.hasOwn(decoded, key)) metadata[key] = decoded[key];
      else delete metadata[key];
    }
    nextEntity.metadata = metadata;
  }
  // A declared type read as a document needs the changed image fields in
  // metadata too. For body reads the setters already updated metadata.
  if (form === "document" && adapter.metadataFromFrontmatter === true) {
    const metadata = { ...nextEntity.metadata };
    for (const key of ["coverImageId", "ogImageId"]) {
      if (!Object.hasOwn(fields, key)) continue;
      const value = fields[key];
      if (typeof value === "string") metadata[key] = value;
      else delete metadata[key];
    }
    nextEntity.metadata = metadata;
  }
  return nextEntity;
}

/**
 * Text as the file it is stored as. A declared type is read back as its
 * body alone, which states none of the metadata its schema may require,
 * such as a refined note's title and summary: its body goes under the
 * stored metadata, as its adapter writes it. Any other text is the file.
 */
function asStored(
  entity: BaseEntity,
  text: string,
  held: EntityContentForm,
  registry: SystemServices["entityRegistry"],
): string {
  const adapter = registry.getAdapter(entity.entityType);
  return adapter.metadataFromFrontmatter === true && held === "body"
    ? adapter.toMarkdown({ ...entity, content: headerlessDocument(text) })
    : text;
}

/** Whether a type has a header or body field only the brain sets. */
export function hasBrainOwnedFields(
  entityType: string,
  registry: SystemServices["entityRegistry"],
): boolean {
  const owned = (schema: z.ZodObject | undefined): boolean =>
    schema !== undefined &&
    Object.keys(editableFieldsOf(schema).shape).length <
      Object.keys(schema.shape).length;
  return (
    owned(registry.getEffectiveFrontmatterSchema(entityType)) ||
    owned(registry.getAdapter(entityType).bodyFieldsSchema)
  );
}

/**
 * Why a replacement cannot be stored: the fields the brain owns that it
 * would change, of the header or of the body, with those a caller can set.
 * A replacement leaves them as the stored document holds them, as a fields
 * change does by naming none. `storedDocument` is the stored file, for a
 * type read as its body alone; without it the file is written from the
 * entity. Undefined when the operation changes none, or sets fields.
 */
export function brainOwnedChangeError(
  entity: BaseEntity,
  operation: UpdateOperation,
  registry: SystemServices["entityRegistry"],
  form: EntityContentForm,
  storedDocument?: string,
): UpdateError | undefined {
  if (operation.kind !== "content") return undefined;
  const { entityType } = entity;
  const bodyFields = bodyFieldsOfAdapter(
    registry.getAdapter(entityType),
    entityType,
  );
  let changed: string[];
  try {
    changed = changedBrainOwnedFields({
      frontmatterSchema: registry.getEffectiveFrontmatterSchema(entityType),
      bodyFields,
      stored:
        storedDocument ?? asStored(entity, entity.content, form, registry),
      next: asStored(entity, operation.content, operation.form, registry),
    });
  } catch {
    // A file the type cannot write holds nothing to compare.
    return undefined;
  }
  if (changed.length === 0) return undefined;
  const settable = [
    ...Object.keys(registry.getEditableFieldsSchema(entityType)?.shape ?? {}),
    ...Object.keys(bodyFields ? editableFieldsOf(bodyFields.schema).shape : {}),
  ];
  const several = changed.length > 1;
  return {
    success: false,
    error: `${notSettableError(entityType, changed, settable)} This update would change ${several ? "them" : "it"}: send the text with ${several ? "those fields" : "that field"} as stored.`,
  };
}

function applyContentUpdate(
  entity: BaseEntity,
  operation: Extract<UpdateOperation, { kind: "content" }>,
  registry: SystemServices["entityRegistry"],
  entityForm: EntityContentForm,
): BaseEntity {
  const { content, form } = operation;
  const adapter = registry.getAdapter(entity.entityType);
  // A body is decoded as the file it is stored as, under the stored
  // metadata, so only what the body changes is refreshed.
  const previous = adapter.fromMarkdown(
    asStored(entity, entity.content, entityForm, registry),
  );
  const parsed = adapter.fromMarkdown(
    asStored(entity, content, form, registry),
  );
  const metadata = { ...entity.metadata };
  // Refresh changed source-derived values, but keep curated metadata when its
  // source did not change (for example a custom title during a body-only edit).
  for (const key of new Set([
    ...Object.keys(previous.metadata ?? {}),
    ...Object.keys(parsed.metadata ?? {}),
  ])) {
    const next = parsed.metadata?.[key];
    if (isDeepStrictEqual(previous.metadata?.[key], next)) continue;
    if (next === undefined) delete metadata[key];
    else metadata[key] = next;
  }
  return {
    ...entity,
    ...parsed,
    id: entity.id,
    entityType: entity.entityType,
    created: entity.created,
    updated: entity.updated,
    contentHash: entity.contentHash,
    content,
    metadata,
    ...readersAfter(entity, operation),
  };
}

/**
 * Field keys that applyFieldUpdates handles outside entity metadata.
 */
const NON_METADATA_FIELD_KEYS = new Set([
  "visibility",
  "groups",
  "coverImageId",
  "ogImageId",
]);

const persistedFrontmatterSchema = z.record(z.string(), z.unknown());

/**
 * Fields-only updates change metadata and matching top-level fields, but each
 * adapter decides what reaches storage. A field survives when the adapter
 * extracts the requested metadata value or writes it to serialized
 * frontmatter. Adapters that rebuild both from unchanged content otherwise
 * produce a silent no-op.
 *
 * DB metadata is authoritative on read. A mismatched extracted value therefore
 * cannot be rescued by frontmatter, while a null update successfully deletes a
 * key that previously lived in metadata when extraction omits it. Fields that
 * never lived in metadata must disappear from serialized frontmatter instead.
 *
 * The probe is best-effort: an adapter that cannot answer leaves uncertain
 * updates alone rather than blocking them.
 */
function validateFieldUpdatePersistence(
  entity: BaseEntity,
  operation: UpdateOperation,
  entityRegistry: SystemServices["entityRegistry"],
  entityService: SystemServices["entityService"],
  form: EntityContentForm,
): UpdateError | undefined {
  if (operation.kind !== "fields") return undefined;
  const fields = operation.fields;

  const frontmatterSchema = entityRegistry.getEffectiveFrontmatterSchema(
    entity.entityType,
  );
  if (!frontmatterSchema) return undefined;

  const sourceFields = sourceFieldKeys(entity.entityType, entityRegistry);
  const authoredKeys = Object.keys(fields).filter((key) =>
    sourceFields.has(key),
  );
  let updated: BaseEntity;
  try {
    updated = applyFieldUpdates(entity, fields, entityRegistry, form);
    if (authoredKeys.length > 0) {
      const validated = entityRegistry.validateEntity(
        entity.entityType,
        updated,
      );
      const markdown = entityService.serializeEntity(
        asDocument(validated, form),
      );
      const source = parseMarkdown(markdown).frontmatter;
      const metadata =
        entityService.deserializeEntity(markdown, entity.entityType).metadata ??
        {};
      for (const key of authoredKeys) {
        const expected = fields[key];
        if (
          !fieldPersists(source, key, expected) ||
          !fieldPersists(metadata, key, expected)
        ) {
          return {
            success: false,
            error: `The requested ${key} value would not survive frontmatter persistence.`,
          };
        }
      }
    }
  } catch (error) {
    return {
      success: false,
      error: getErrorMessage(error, "Invalid field update"),
    };
  }
  // Where covers and social cards are metadata (see applyFieldUpdates),
  // whether a write keeps them is settled the same way as any field.
  const imageFieldsAreMetadata =
    entityRegistry.getAdapter(entity.entityType).metadataFromFrontmatter ===
    true;
  const requested = Object.keys(fields).filter(
    (key) =>
      !sourceFields.has(key) &&
      (!NON_METADATA_FIELD_KEYS.has(key) ||
        (imageFieldsAreMetadata && key !== "visibility" && key !== "groups")) &&
      key in frontmatterSchema.shape,
  );
  if (requested.length === 0) return undefined;

  const adapter = entityRegistry.getAdapter(entity.entityType);
  let persistedMetadata: Record<string, unknown>;
  // The probe validates the document the write frames, so a body is never
  // read for a header; the entity keeps its content in the form it was read.
  const document = asDocument(updated, form);
  try {
    // Persistence validates before serialization. A root property the schema
    // strips must not make this best-effort probe promise a successful write.
    const validated = entityRegistry.validateEntity(
      entity.entityType,
      document,
    );
    updated = { ...validated, content: updated.content };
    persistedMetadata = adapter.extractMetadata(updated);
  } catch {
    // A document that does not validate promises nothing here: the probe
    // has no answer, and the write itself refuses it with its reason.
    return undefined;
  }

  const dropped: string[] = [];
  const needsFrontmatterProbe: string[] = [];
  for (const key of requested) {
    const requestedValue = fields[key];
    // Extracted metadata answers for the keys it holds. A key it omits is
    // settled by serialized frontmatter, except a null deleting a key that
    // metadata held, which the omission already honours.
    if (Object.hasOwn(persistedMetadata, key)) {
      if (!fieldPersists(persistedMetadata, key, requestedValue))
        dropped.push(key);
    } else if (
      requestedValue !== null ||
      !Object.hasOwn(entity.metadata, key)
    ) {
      needsFrontmatterProbe.push(key);
    }
  }

  if (needsFrontmatterProbe.length > 0) {
    let persistedFrontmatter: Record<string, unknown> | undefined;
    try {
      persistedFrontmatter = adapter.parseFrontMatter(
        adapter.toMarkdown(asDocument(updated, form)),
        persistedFrontmatterSchema,
      );
    } catch {
      if (dropped.length === 0) return undefined;
    }

    if (persistedFrontmatter) {
      for (const key of needsFrontmatterProbe) {
        if (!fieldPersists(persistedFrontmatter, key, fields[key]))
          dropped.push(key);
      }
    }
  }

  if (dropped.length === 0) return undefined;

  return {
    success: false,
    error:
      `${entity.entityType} does not persist ${dropped.join(", ")} through 'fields'. ` +
      "The update would report success without changing anything. " +
      "Provide the whole document, frontmatter included, via 'document' instead.",
  };
}

/**
 * Turns replacement text into the content operation it stands for, by what
 * its writer says it is. A document replaces the whole document. A body
 * replaces the body: of a type read as its body, it is that content; of a
 * type read as its stored document, it goes under the stored frontmatter, so
 * metadata the caller never saw survives. Types without a body have nothing
 * to replace and need the whole document. Blank text stays blank, so
 * empty-replacement validation still rejects it.
 */
export function resolveReplacementContent(
  entity: BaseEntity,
  text: string,
  form: EntityContentForm,
  services: Pick<SystemServices, "entityRegistry" | "entityService">,
): Extract<UpdateOperation, { kind: "content" }> | UpdateError {
  const registry = services.entityRegistry;
  const held = services.entityService.getEntityReadForm(entity.entityType);
  if (form === "document" || held === "body" || !text.trim())
    return { kind: "content", content: text, form };
  const storedFrontmatter = FRONTMATTER_BLOCK.exec(entity.content)?.[0];
  if (storedFrontmatter === undefined)
    return {
      kind: "content",
      content: headerlessDocument(text),
      form: "document",
    };
  if (registry.getAdapter(entity.entityType).hasBody === false)
    return {
      success: false,
      error: `${entity.entityType} has no body. Replace its whole document, frontmatter included, with the document operation.`,
    };
  return {
    kind: "content",
    content: storedFrontmatter + text,
    form: "document",
  };
}

/**
 * Edits applied to the stored document of a type read as its body alone:
 * the text system_get shows, header and final line break included. Edits that
 * leave the header as it was replace the body, in the form it is read.
 */
export function editStoredDocument(
  document: string,
  edits: ContentEdit[],
): Extract<UpdateOperation, { kind: "content" }> {
  const edited = applyContentEdits(document, edits);
  const header = FRONTMATTER_BLOCK.exec(document)?.[0] ?? "";
  return edited.startsWith(header) &&
    (header !== "" || !FRONTMATTER_BLOCK.test(edited))
    ? {
        kind: "content",
        content: edited.slice(header.length).trim(),
        form: "body",
      }
    : { kind: "content", content: edited, form: "document" };
}

function validateContentReplacement(
  entityType: string,
  operation: UpdateOperation,
  entityRegistry: SystemServices["entityRegistry"],
): UpdateError | undefined {
  if (operation.kind !== "content") return undefined;

  const trimmedContent = operation.content.trim();
  const frontmatterSchema =
    entityRegistry.getEffectiveFrontmatterSchema(entityType);
  if (!frontmatterSchema) return undefined;

  if (!trimmedContent) {
    return {
      success: false,
      error:
        "Full content replacement cannot be empty for this entity type. Use 'fields' for partial updates.",
    };
  }

  const adapter = entityRegistry.getAdapter(entityType);
  // A type whose metadata is decoded from its file derives some of it, such
  // as a social post's slug, which the file never states: a replacement with
  // frontmatter is checked as the file will be stored. Its content is the
  // body, so a body alone keeps the stored metadata.
  const decoded = adapter.metadataFromFrontmatter === true;
  if (decoded && operation.form === "body") return undefined;
  try {
    if (decoded) adapter.fromMarkdown(operation.content);
    else adapter.parseFrontMatter(operation.content, frontmatterSchema);
  } catch (error) {
    // Text with no place in the type says where it stands and what goes there.
    if (error instanceof RefusedTextError)
      return { success: false, error: error.message };
    // Only the replacement's own frontmatter is parsed here: a failure is
    // the caller's text not decoding, answered with what to send instead.
    return {
      success: false,
      error:
        "Invalid replacement for this entity type. Provide the whole document with valid frontmatter in 'document', or use 'fields' for partial updates.",
    };
  }

  return undefined;
}

function validateCoverImageFieldUpdate(
  entityType: string,
  operation: UpdateOperation,
  entityRegistry: SystemServices["entityRegistry"],
): UpdateError | undefined {
  if (operation.kind !== "fields" || !("coverImageId" in operation.fields)) {
    return undefined;
  }

  const coverImageId = operation.fields["coverImageId"];
  if (
    coverImageId !== null &&
    coverImageId !== undefined &&
    typeof coverImageId !== "string"
  ) {
    return {
      success: false,
      error: "coverImageId must be a string or null",
    };
  }

  if (
    coverImageId === "__PENDING__" ||
    (typeof coverImageId === "string" && coverImageId.startsWith("upload-"))
  ) {
    return {
      success: false,
      error: "coverImageId must reference an existing image id or be null",
    };
  }

  const adapter = entityRegistry.getAdapter(entityType);
  if (adapter.supportsCoverImage) return undefined;
  return {
    success: false,
    error: `Entity type '${entityType}' doesn't support cover images`,
  };
}

function getUpdatedStatus(
  entity: BaseEntity,
  operation: UpdateOperation,
  entityRegistry: SystemServices["entityRegistry"],
): unknown {
  if (operation.kind === "fields" && "status" in operation.fields) {
    return operation.fields["status"];
  }

  if (operation.kind === "content") {
    const frontmatterSchema = entityRegistry.getEffectiveFrontmatterSchema(
      entity.entityType,
    );
    // A body states no field: the status stays the stored one.
    if (!frontmatterSchema || operation.form === "body")
      return entity.metadata["status"];
    try {
      return entityRegistry
        .getAdapter(entity.entityType)
        .parseFrontMatter(operation.content, frontmatterSchema)["status"];
    } catch {
      return entity.metadata["status"];
    }
  }

  return entity.metadata["status"];
}

export function buildUpdateDiff(
  entity: BaseEntity,
  operation: UpdateOperation,
  registry: SystemServices["entityRegistry"],
): string {
  const sourceFields = sourceFieldKeys(entity.entityType, registry);
  if (operation.kind === "fields") {
    return Object.entries(operation.fields)
      .map(([key, val]) => {
        const previous = currentFieldValue(entity, key, sourceFields);
        if (!sourceFields.has(key))
          return `${key}: ${String(previous ?? "(empty)")} → ${String(val)}`;
        const fieldSchema = registry.getEffectiveFrontmatterSchema(
          entity.entityType,
        )?.shape[key];
        const valid =
          fieldSchema !== undefined &&
          z.safeParse(fieldSchema, previous).success;
        const before =
          previous === undefined
            ? "(absent)"
            : `${JSON.stringify(previous)}${valid ? "" : " (invalid existing value)"}`;
        const after = val === null ? "(removed)" : JSON.stringify(val);
        return `${key}: ${before} → ${after}`;
      })
      .join("\n");
  }

  const oldLines = entity.content.split("\n");
  const newLines = operation.content.split("\n");
  // Align unchanged lines so insertions do not make the entire suffix look
  // rewritten. Bound diff work for large, completely different documents.
  const changes = diffArrays(oldLines, newLines, {
    maxEditLength: MAX_PREVIEW_DIFF_EDITS,
  });
  if (!changes) {
    return `Full content replacement (line diff omitted: more than ${MAX_PREVIEW_DIFF_EDITS} changed lines).`;
  }
  return changes
    .filter((change) => change.added || change.removed)
    .flatMap((change) =>
      change.value.map((line) => `${change.added ? "+" : "-"} ${line}`),
    )
    .join("\n");
}

/** The first reason this operation cannot be applied to the entity, if any. */
export function validateUpdateOperation(
  entity: BaseEntity,
  operation: UpdateOperation,
  entityRegistry: SystemServices["entityRegistry"],
  entityService: SystemServices["entityService"],
  form: EntityContentForm,
): UpdateError | undefined {
  return (
    validateFieldUpdatePersistence(
      entity,
      operation,
      entityRegistry,
      entityService,
      form,
    ) ??
    validateContentReplacement(entity.entityType, operation, entityRegistry) ??
    validateCoverImageFieldUpdate(entity.entityType, operation, entityRegistry)
  );
}

/** Whether the operation changes anything of the entity besides its status. */
function changesBesideStatusOf(
  entity: BaseEntity,
  operation: UpdateOperation,
  form: EntityContentForm,
): boolean {
  if (operation.kind === "fields") {
    return Object.entries(operation.fields).some(
      ([field, value]) =>
        field !== "status" && !isDeepStrictEqual(entity.metadata[field], value),
    );
  }
  // A replacement that states no header keeps the stored one, and a stored
  // document without a header states its fields as its metadata.
  const storedHeader =
    form === "document"
      ? FRONTMATTER_BLOCK.exec(entity.content)?.[0]
      : undefined;
  const stored =
    storedHeader === undefined
      ? generateMarkdown(entity.metadata, entity.content)
      : entity.content;
  const replacement =
    operation.form === "document"
      ? operation.content
      : `${FRONTMATTER_BLOCK.exec(stored)?.[0] ?? ""}${operation.content}`;
  return changesBesideStatus(
    { content: stored, metadata: {} },
    { content: replacement, metadata: {} },
  );
}

/**
 * What the operation needs permission for: an update, or, where it publishes
 * the entity or writes it while published, a publish, and an update as well
 * when it changes anything besides the status. Permission to publish is not
 * permission to edit.
 */
export function requiredUpdateActionsOf(
  entity: BaseEntity,
  operation: UpdateOperation,
  entityRegistry: SystemServices["entityRegistry"],
  form: EntityContentForm,
  /** Whether it makes the entity public, which is a publish and an update. */
  toPublic: boolean,
): EntityWriteAction[] {
  const boundary = getPublishBoundaryState(
    entity.entityType,
    entity.metadata["status"],
    getUpdatedStatus(entity, operation, entityRegistry),
    entityRegistry,
  );
  return updateActionsAt(
    boundary,
    () => changesBesideStatusOf(entity, operation, form),
    toPublic,
  );
}

/** The entity as it will be stored once the operation is applied. */
export function applyUpdateOperation(
  entity: BaseEntity,
  operation: UpdateOperation,
  entityRegistry: SystemServices["entityRegistry"],
  form: EntityContentForm,
): BaseEntity {
  return operation.kind === "content"
    ? applyContentUpdate(entity, operation, entityRegistry, form)
    : applyFieldUpdates(entity, operation.fields, entityRegistry, form);
}

const storedLinesShown = 5;
const storedLineLength = 160;

function clipStoredLine(line: string): string {
  return line.length > storedLineLength
    ? `${line.slice(0, storedLineLength)}…`
    : line;
}

function formatStoredValue(value: unknown): string {
  if (value === undefined) return "(removed)";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function nonBlank(line: string): boolean {
  return line.trim().length > 0;
}

/** Lines under a heading, quoted: the first few, then how many more. */
function quoteStored(heading: string, lines: string[]): string | undefined {
  if (lines.length === 0) return undefined;
  const hidden = lines.length - storedLinesShown;
  return [
    heading,
    ...lines
      .slice(0, storedLinesShown)
      .map((line) => `> ${clipStoredLine(line)}`),
    ...(hidden > 0 ? [`… and ${hidden} more changed lines`] : []),
  ].join("\n");
}

/** The metadata fields that moved, as storage now holds them. */
function changedFieldLines(before: BaseEntity, stored: BaseEntity): string[] {
  return [
    ...new Set([
      ...Object.keys(before.metadata),
      ...Object.keys(stored.metadata),
    ]),
  ]
    .filter(
      (key) => !isDeepStrictEqual(before.metadata[key], stored.metadata[key]),
    )
    .map((key) => `${key}: ${formatStoredValue(stored.metadata[key])}`);
}

/**
 * What storage holds after an update, read back once it was written: the
 * changed lines of the stored Markdown, the lines an edit removed, or
 * the changed fields when only metadata moved. Undefined when the read-back
 * shows no change.
 */
export function describeStoredChange(
  before: BaseEntity,
  stored: BaseEntity,
): string | undefined {
  if (stored.content === before.content)
    return quoteStored("Stored now:", changedFieldLines(before, stored));
  const parts = diffArrays(
    before.content.split("\n"),
    stored.content.split("\n"),
  );
  const added = parts
    .filter((part) => part.added)
    .flatMap((part) => part.value)
    .filter(nonBlank);
  if (added.length > 0) return quoteStored("Stored now:", added);
  return quoteStored(
    "No longer stored:",
    parts
      .filter((part) => part.removed)
      .flatMap((part) => part.value)
      .filter(nonBlank),
  );
}
