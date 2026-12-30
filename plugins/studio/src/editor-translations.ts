import {
  canWriteVisibility,
  decodeEntityIdPath,
  encodeEntityIdPath,
  generateMarkdownWithFrontmatter,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { isRecord } from "@brains/utils/is-record";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import { hasTranslatableFields } from "@brains/utils/translatable";
import {
  textAt,
  withText,
  type TranslationPath,
} from "@brains/utils/translation-path";
import { z } from "@brains/utils/zod";
import {
  isRawEntityType,
  TRANSLATION_TYPE,
  zodFieldToStudioWidget,
} from "./config";
import {
  recordStudioMutationAudit,
  requireEntityAction,
  studioMutationOptions,
} from "./editor-access";
import { splitEntityContent } from "./editor-content";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import { editorValidationResponse } from "./editor-validation";
import type { StudioContext } from "./studio-context";
import { containsTranslatable, translatableTexts } from "./translation-texts";

/** One language version of an entry, as the editor opens it. */
export interface StudioEntryVersion {
  language: string;
  /** The translated texts, in the entry's shape. */
  texts: Record<string, unknown>;
  contentHash: string;
}

/** A type's fields as Studio presents them: its header's and its body's. */
function presentedSchema(
  context: StudioContext,
  entityType: string,
): z.ZodObject | undefined {
  const schema = context.entities.getEffectiveFrontmatterSchema(entityType);
  if (!schema || isRawEntityType(entityType, context.entities))
    return undefined;
  const bodyShape = context.shapes.bodyFields(entityType)?.schema.shape ?? {};
  return z.object({ ...bodyShape, ...schema.shape });
}

/**
 * The schema a type's language versions follow, when its entries can have
 * them: it marks a translatable text, and the brain keeps versions.
 */
export function translatableSchema(
  context: StudioContext,
  entityType: string,
): z.ZodObject | undefined {
  if (!context.entityService.getEntityTypes().includes(TRANSLATION_TYPE))
    return undefined;
  const schema = presentedSchema(context, entityType);
  return schema && hasTranslatableFields(schema) ? schema : undefined;
}

/** An entry's values as the editor shows them: its header's and its body's. */
function presentedValues(
  context: StudioContext,
  entity: BaseEntity,
): Record<string, unknown> {
  const { frontmatter } = splitEntityContent(
    entity.entityType,
    entity.content,
    context,
  );
  return {
    ...frontmatter,
    ...context.shapes.bodyFields(entity.entityType)?.read(entity.content),
  };
}

/** A version's texts: the header of its stored document. */
function versionTexts(version: BaseEntity): Record<string, unknown> {
  try {
    return parseMarkdown(version.content, { cache: false }).frontmatter;
  } catch {
    // A version that is not a readable document has no texts to edit; a
    // save writes it whole again.
    return {};
  }
}

function versionPrefix(entityType: string, id: string): [string, ...string[]] {
  return [entityType, ...decodeEntityIdPath(id)];
}

/**
 * The language versions of an entry the caller may read; none for an entry
 * whose type has nothing to translate.
 */
export async function entryVersions(
  context: StudioContext,
  entity: BaseEntity,
  access: StudioRequestAccess,
): Promise<StudioEntryVersion[] | undefined> {
  if (!translatableSchema(context, entity.entityType)) return undefined;
  const page = await context.entityService.queryEntityHierarchy({
    entityType: TRANSLATION_TYPE,
    prefix: versionPrefix(entity.entityType, entity.id),
    visibilityScope: access.visibilityScope,
    limit: 100,
    source: true,
  });
  return page.entities
    .map(({ entity: version, path }) => ({
      language: path.at(-1) ?? "",
      texts: versionTexts(version),
      contentHash: version.contentHash,
    }))
    .sort((left, right) => left.language.localeCompare(right.language));
}

const versionPayloadSchema = z.object({
  entityType: z.string().min(1),
  id: z.string().min(1),
  language: z.string().min(1),
  texts: z.record(z.string(), z.unknown()),
  /** The version the entry was opened with; null when it had none yet. */
  baseContentHash: z.string().nullable().default(null),
});

/** A language tag as written canonically ("zh-tw" is "zh-TW"). */
function canonicalTag(tag: string): string | undefined {
  try {
    return Intl.getCanonicalLocales(tag)[0];
  } catch {
    // Intl refuses a text that is not a tag: it names no language.
    return undefined;
  }
}

/** The value a version holds at a path, whatever it is. */
function valueAt(version: unknown, path: TranslationPath): unknown {
  return path.reduce<unknown>((node, segment) => {
    if (typeof segment === "string")
      return isRecord(node) ? node[segment] : undefined;
    return Array.isArray(node)
      ? node.find(
          (item) => isRecord(item) && item[segment.key] === segment.value,
        )
      : undefined;
  }, version);
}

/** A value with its fields in a reference's order, then its own; nested
 * fields too. */
function orderedLike(
  value: unknown,
  reference: unknown,
): Record<string, unknown> {
  if (!isRecord(value)) return {};
  const order = isRecord(reference) ? Object.keys(reference) : [];
  const names = [
    ...order.filter((name) => name in value),
    ...Object.keys(value).filter((name) => !order.includes(name)),
  ];
  return Object.fromEntries(
    names.map((name) => {
      const field = value[name];
      return [
        name,
        isRecord(field)
          ? orderedLike(
              field,
              isRecord(reference) ? reference[name] : undefined,
            )
          : field,
      ];
    }),
  );
}

/** A path as an issue names it: each list item by its key. */
function issuePath(path: TranslationPath): string[] {
  return path.map((segment) =>
    typeof segment === "string" ? segment : segment.value,
  );
}

/**
 * Write one language version of an entry: created, updated, or deleted when
 * it holds no text. The caller must be able to read the entry and edit it;
 * the version takes the entry's visibility. Texts for anything the entry no
 * longer has are dropped.
 */
export async function handleSaveVersion(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"],
): Promise<Response> {
  let payload: z.infer<typeof versionPayloadSchema>;
  try {
    payload = versionPayloadSchema.parse(await request.json());
  } catch {
    return jsonResponse({ error: "Invalid translation payload" }, 400);
  }
  const { entityType, id } = payload;
  const language = canonicalTag(payload.language);
  if (!language)
    return jsonResponse(
      {
        error: `"${payload.language}" is not a language tag`,
        issues: [{ path: ["language"], message: "Not a language tag." }],
      },
      400,
    );
  const schema = translatableSchema(context, entityType);
  if (!schema)
    return jsonResponse(
      { error: `Entity type ${entityType} has nothing to translate` },
      404,
    );
  const original = await context.entityService.getEntityRaw({
    entityType,
    id,
    visibilityScope: access.visibilityScope,
    source: true,
  });
  if (!original) return jsonResponse({ error: `Entity not found: ${id}` }, 404);

  const versionId = encodeEntityIdPath([
    ...versionPrefix(entityType, id),
    language,
  ]);
  const denied = async (
    reason: string,
    response: Response,
  ): Promise<Response> => {
    await recordStudioMutationAudit(
      recordAuditEvent,
      access,
      "update",
      "denied",
      TRANSLATION_TYPE,
      versionId,
      reason,
    );
    return response;
  };
  const actionDenied = await requireEntityAction(
    context,
    entityType,
    "update",
    access,
  );
  if (actionDenied) return denied("entity-action-policy", actionDenied);
  if (!canWriteVisibility(access.permissionLevel, original.visibility))
    return denied(
      "visibility-policy",
      jsonResponse(
        {
          error: `Cannot write a translation of a ${original.visibility} entry at ${access.permissionLevel} permission.`,
        },
        403,
      ),
    );

  // Each text sits where the entry has a place for it, as the editor shows
  // it: a translatable text, written or left empty. Anything else in its
  // place is refused, and texts for what the entry lacks are dropped.
  const fields = Object.entries(schema.shape).map(([name, field]) =>
    zodFieldToStudioWidget(name, field),
  );
  const texts = translatableTexts(
    fields,
    presentedValues(context, original),
    payload.texts,
  );
  const issues = texts.flatMap(({ path }) => {
    const given = valueAt(payload.texts, path);
    return given === undefined || typeof given === "string"
      ? []
      : [{ path: issuePath(path), message: "A translation is a text." }];
  });
  if (issues.length > 0)
    return jsonResponse({ error: "Invalid translation", issues }, 400);
  // What the version translates outside the texts Studio edits, under a
  // field the type does not mark or does not present, is kept as it is.
  const unedited = Object.fromEntries(
    Object.entries(payload.texts).filter(
      ([name]) =>
        !containsTranslatable(fields.find((field) => field.name === name)),
    ),
  );
  const rebuilt = texts.reduce<Record<string, unknown>>((written, { path }) => {
    const text = textAt(payload.texts, path);
    return text === undefined ? written : withText(written, path, text);
  }, unedited);
  const existing = await context.entityService.getEntityRaw({
    entityType: TRANSLATION_TYPE,
    id: versionId,
    visibilityScope: access.visibilityScope,
    source: true,
  });
  // In the stored version's order, or the editor's for a new one, so a
  // save changes only the lines whose texts changed.
  const version = orderedLike(
    rebuilt,
    existing ? versionTexts(existing) : payload.texts,
  );
  const allowed = async (
    operation: "create" | "update" | "delete",
  ): Promise<void> =>
    recordStudioMutationAudit(
      recordAuditEvent,
      access,
      operation,
      "allowed",
      TRANSLATION_TYPE,
      versionId,
    );

  // A version with no text left goes.
  if (Object.keys(version).length === 0) {
    if (!existing) return jsonResponse({ entityId: versionId, skipped: true });
    // A version changed since it was opened, or written since, is not
    // cleared unseen.
    if (payload.baseContentHash !== existing.contentHash)
      return staleVersion(existing);
    const deleted = await context.entityService.deleteEntity({
      entityType: TRANSLATION_TYPE,
      id: versionId,
      options: {
        ...studioMutationOptions(access),
        expectedContentHash: existing.contentHash,
      },
    });
    if (!deleted) {
      const current = await context.entityService.getEntityRaw({
        entityType: TRANSLATION_TYPE,
        id: versionId,
        visibilityScope: access.visibilityScope,
        source: true,
      });
      if (current) return staleVersion(current);
    }
    if (deleted) await allowed("delete");
    return jsonResponse({ entityId: versionId, deleted });
  }

  // A version is stored as its framed YAML: its texts between the fences.
  const content = generateMarkdownWithFrontmatter("", version).replace(
    /\n+$/u,
    "\n",
  );
  try {
    const parsed = context.entityService.deserializeEntity(
      content,
      TRANSLATION_TYPE,
    );
    if (!existing) {
      const created = await context.entityService.createEntity({
        entity: {
          ...parsed,
          id: versionId,
          entityType: TRANSLATION_TYPE,
          content,
          metadata: parsed.metadata ?? {},
          visibility: original.visibility,
          // It says what the entry says: later changes the store follows.
          ...(original.fromBrains && { fromBrains: original.fromBrains }),
        },
        options: {
          ...studioMutationOptions(access),
          conditionalWrite: { expectedRevision: null },
          contentForm: "document",
        },
      });
      await allowed("create");
      return jsonResponse({ entityId: created.entityId }, 201);
    }
    if (
      content === existing.content &&
      existing.visibility === original.visibility
    )
      return jsonResponse({ entityId: versionId, skipped: true });
    // Nor is one changed, or first written, since then written over.
    if (payload.baseContentHash !== existing.contentHash)
      return staleVersion(existing);
    const result = await context.entityService.updateEntity({
      entity: {
        ...existing,
        ...parsed,
        id: versionId,
        entityType: TRANSLATION_TYPE,
        content,
        metadata: parsed.metadata ?? {},
        visibility: original.visibility,
      },
      options: {
        ...studioMutationOptions(access),
        contentForm: "document",
        expectedContentHash: existing.contentHash,
      },
    });
    if (result.skipReason === "content-conflict") return staleVersion(existing);
    await allowed("update");
    return jsonResponse({ entityId: result.entityId, skipped: result.skipped });
  } catch (error) {
    const invalid = editorValidationResponse(error);
    if (invalid) return invalid;
    // The packed plugin and source runtime can carry separate class copies.
    if (error instanceof Error && error.name === "EntityWriteConflictError")
      return staleVersion(existing);
    throw error;
  }
}

function staleVersion(current: BaseEntity | null): Response {
  return jsonResponse(
    {
      error:
        "This translation changed since it was opened. Reload to review before saving again.",
      ...(current && { currentContentHash: current.contentHash }),
    },
    409,
  );
}
