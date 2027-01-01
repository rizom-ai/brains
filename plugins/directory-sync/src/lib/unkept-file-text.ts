import {
  recordConflictRequestSchema,
  type RecordConflictRequest,
} from "@brains/contracts";
import type {
  ContentVisibility,
  ServiceEntityMirrorClient,
} from "@brains/sdk/internal/service-runtime";
import {
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  startingVisibility,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { isRecord } from "@brains/utils/is-record";
import {
  FRONTMATTER_BLOCK,
  readMarkdownFrontmatter,
  updateFrontmatterField,
} from "@brains/utils/markdown-frontmatter";

/**
 * The document a text entity's file holds: in the form its type writes, over
 * the text as it is stored when an earlier release stored some that form has
 * no place for. The header is always the written one, as it says who reads
 * the entity.
 */
export function documentOf(
  entityService: Pick<
    ServiceEntityMirrorClient,
    "serializeEntity" | "unkeptText"
  >,
  entity: BaseEntity,
): string {
  const { content, entityType } = entity;
  const written = entityService.serializeEntity(entity);
  if (entityService.unkeptText(content, written, entityType).length === 0)
    return written;
  const header = FRONTMATTER_BLOCK.exec(written)?.[0] ?? "";
  return `${header}${readMarkdownFrontmatter(content).content}`;
}

/**
 * What a file says that a document does not: the header fields its type does
 * not keep, and a message for each passage of text it has no place for.
 */
export function unkeptOf(
  entityService: Pick<
    ServiceEntityMirrorClient,
    "unkeptFrontmatterKeys" | "unkeptText"
  >,
  text: string,
  document: string,
  entityType: string,
): string[] {
  return [
    ...entityService.unkeptFrontmatterKeys(text, document, entityType),
    ...entityService.unkeptText(text, document, entityType),
  ];
}

function frontmatterRecord(markdown: string): Record<string, unknown> {
  const { data } = readMarkdownFrontmatter(markdown);
  return isRecord(data) ? data : {};
}

/**
 * Whether the stored form drops a frontmatter field the file holds, at the
 * top level or one level inside an object. Visibility, groups and the brains
 * it was written from are policy:
 * a file may declare the ordinary case, while its stored form omits it.
 */
export function dropsFrontmatterFields(file: string, stored: string): boolean {
  const kept = frontmatterRecord(stored);
  return Object.entries(frontmatterRecord(file)).some(([key, value]) => {
    if (["visibility", "groups", "fromBrains"].includes(key)) return false;
    if (!Object.hasOwn(kept, key)) return true;
    const keptValue = kept[key];
    return (
      isRecord(value) &&
      isRecord(keptValue) &&
      Object.keys(value).some((nested) => !Object.hasOwn(keptValue, nested))
    );
  });
}

/** The visibility a text's frontmatter declares, if it declares one. */
export function declaredVisibility(
  text: string,
): RecordConflictRequest["targetVisibility"] | undefined {
  const { data } = readMarkdownFrontmatter(text);
  const declared = recordConflictRequestSchema.shape.targetVisibility.safeParse(
    isRecord(data) ? data["visibility"] : undefined,
  );
  return declared.success ? declared.data : undefined;
}

/** Whether an entry is public where a new one of its type is not: its file says so. */
export function isOpened(
  entityService: Pick<ServiceEntityMirrorClient, "getEntityTypeConfig">,
  { entityType, visibility }: Pick<BaseEntity, "entityType" | "visibility">,
): boolean {
  return (
    visibility === "public" &&
    startingVisibility(entityType, entityService) !== "public"
  );
}

/** A stored document without the line that says who reads its entity. */
export function withoutAudience(document: string): string {
  return updateFrontmatterField(document, "visibility", undefined);
}

/** What a file's text is, read as its entity's. */
export interface FileReading {
  /** The entity's document, had it been written from the file. */
  stored: string | undefined;
  /** What the file says that would not be in it, or why it does not read. */
  unkept: string[];
}

/**
 * A text file as the brain would store it, and what it would not store.
 * A file that does not read as its type is all text the brain does not hold.
 * Who reads the entity is what the file says, never what the entity does: a
 * file without its entity's tier or groups does not say what it says. One
 * that is silent says where its type starts, or what `silent` takes it for.
 */
export function readFileAsStored(
  entityService: Pick<
    ServiceEntityMirrorClient,
    | "deserializeEntity"
    | "serializeEntity"
    | "unkeptFrontmatterKeys"
    | "unkeptText"
    | "getEntityTypeConfig"
  >,
  entity: BaseEntity,
  text: string,
  silent: ContentVisibility = startingVisibility(
    entity.entityType,
    entityService,
  ),
): FileReading {
  const { entityType } = entity;
  const { groups: _groups, ...record } = entity;
  try {
    const groups = extractGroupsFromMarkdown(text);
    const stored = entityService.serializeEntity({
      ...record,
      visibility: silent,
      ...entityService.deserializeEntity(text, entityType),
      id: entity.id,
      entityType,
      ...(groups && { groups }),
      fromBrains: extractFromBrainsFromMarkdown(text),
      content: text,
    });
    return {
      stored,
      unkept: unkeptOf(entityService, text, stored, entityType),
    };
  } catch (error) {
    return {
      stored: undefined,
      unkept: [getErrorMessage(error, "The file does not read as its type")],
    };
  }
}
