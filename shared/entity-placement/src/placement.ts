import {
  decodeEntityIdPath,
  encodeEntityIdPath,
  entityIdPathSchema,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import { readString } from "@brains/utils/record-fields";
import { posix } from "path";
import {
  DOCUMENT_EXTENSIONS,
  DOCUMENT_SIDECAR_SUFFIX,
  getExtensionForDocumentMediaType,
  IMAGE_EXTENSIONS,
  getExtensionForFormat,
} from "./extensions";

/**
 * Where a type's files are placed: each contained type with the type it is
 * contained in (book-section → book), whose entities live inside their
 * container's folder; and the translatable types, whose entries' language
 * versions are the files next to them.
 */
export type Containment = ReadonlyMap<string, string> & {
  readonly translatable?: TranslatableTypes;
};

/**
 * The types whose entries can have language versions: those whose schema
 * marks a translatable field. A version of such an entry is the file next
 * to it, its language before the extension: `form/brand-test.zh-TW.yaml`.
 */
export type TranslatableTypes = ReadonlySet<string>;

const NO_TRANSLATABLE_TYPES: TranslatableTypes = new Set();

/** The type every language version is stored as. */
export const TRANSLATION_TYPE = "translation";

/** A BCP 47 language tag as a site declares it: `zh-TW`, `fr`. */
const LANGUAGE_SUFFIX = /^(.+)\.([a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)$/iu;

/** Whether a path names a language version of a translatable type's entry. */
export function isVersionPath(
  relativePath: string,
  translatableType: string,
): boolean {
  return (
    parseEntityPath(
      relativePath,
      Object.assign(new Map<string, string>(), {
        translatable: new Set([translatableType]),
      }),
    ).entityType === TRANSLATION_TYPE
  );
}

/** The placement the registry holds, read off each type's config. */
export function containmentOf(registry: {
  getEntityTypes(): string[];
  getEntityTypeConfig(type: string): {
    containedIn?: string | undefined;
    translatable?: boolean | undefined;
  };
}): Containment {
  const types = registry.getEntityTypes();
  const configs = types.map(
    (type) => [type, registry.getEntityTypeConfig(type)] as const,
  );
  return Object.assign(
    new Map(
      configs.flatMap(([type, { containedIn }]) =>
        containedIn === undefined ? [] : [[type, containedIn] as const],
      ),
    ),
    {
      translatable: new Set(
        configs.flatMap(([type, { translatable }]) =>
          translatable === true ? [type] : [],
        ),
      ),
    },
  );
}

/** The type contained in a container, if any; the registry allows one. */
function containedIn(
  container: string,
  containment: Containment,
): string | undefined {
  return [...containment].find(([, owner]) => owner === container)?.[0];
}

/**
 * The entity a path names. `relativePath` is relative to the content root
 * and uses `/`: `post/first.md`, never an absolute or OS-specific path.
 */
export function parseEntityPath(
  relativePath: string,
  containment: Containment,
): { entityType: string; id: string } {
  const translatable = containment.translatable ?? NO_TRANSLATABLE_TYPES;
  const entry = parseEntryPath(relativePath, containment);
  if (!translatable.has(entry.entityType)) return entry;
  const segments = decodeEntityIdPath(entry.id);
  const [, name, language] = LANGUAGE_SUFFIX.exec(segments.at(-1) ?? "") ?? [];
  return name !== undefined && language !== undefined
    ? {
        entityType: TRANSLATION_TYPE,
        id: encodeEntityIdPath([
          entry.entityType,
          ...segments.slice(0, -1),
          name,
          language,
        ]),
      }
    : entry;
}

function parseEntryPath(
  relativePath: string,
  containment: Containment,
): { entityType: string; id: string } {
  const pathParts = relativePath.split("/");

  // Note entities are in root; subdirectory name is the entity type
  let entityType: string;
  let idPathParts: string[];

  if (pathParts.length === 1) {
    entityType = "note";
    idPathParts = pathParts;
  } else if (pathParts.length > 1 && pathParts[0]) {
    idPathParts = pathParts.slice(1);
    // Inside a container's folder, a nested path is its contained type.
    const contained =
      idPathParts.length > 1
        ? containedIn(pathParts[0], containment)
        : undefined;
    entityType = contained ?? pathParts[0];
  } else {
    entityType = "note";
    idPathParts = pathParts;
  }

  // Reconstruct ID: nested paths become colon-separated
  // e.g., site-content/landing/hero.md -> id: "landing:hero"
  let id: string;
  if (idPathParts.length > 1) {
    const lastPart = idPathParts[idPathParts.length - 1];
    if (lastPart) {
      idPathParts[idPathParts.length - 1] = stripEntityExtension(lastPart);
    }
    id = encodeEntityIdPath([idPathParts[0] ?? "", ...idPathParts.slice(1)]);
  } else {
    id = stripEntityExtension(idPathParts[0] ?? "");
  }

  return { entityType, id };
}

/** The path an entity is stored at, relative to the content root, with `/`. */
export function buildEntityPath(
  entityId: string,
  entityType: string,
  extension: string,
  containment: Containment,
): string {
  const translatable = containment.translatable ?? NO_TRANSLATABLE_TYPES;
  if (entityType === TRANSLATION_TYPE) {
    const [type, first, ...rest] = decodeEntityIdPath(entityId);
    const language = rest.at(-1);
    if (first !== undefined && language !== undefined && translatable.has(type))
      return buildEntryPath(
        encodeEntityIdPath([first, ...rest.slice(0, -1)]),
        type,
        `.${language}${extension}`,
        containment,
      );
  }
  return buildEntryPath(entityId, entityType, extension, containment);
}

function buildEntryPath(
  entityId: string,
  entityType: string,
  extension: string,
  containment: Containment,
): string {
  // A contained entity lives in its container's folder.
  const folder = containment.get(entityType) ?? entityType;
  // Empty components are omitted only for filesystem placement, not identity.
  const cleanParts = decodeEntityIdPath(entityId).filter(
    (part) => part.length > 0,
  );
  const isRootNote = entityType === "note";

  if (cleanParts.length === 1) {
    return isRootNote
      ? posix.join(`${cleanParts[0]}${extension}`)
      : posix.join(folder, `${cleanParts[0]}${extension}`);
  }

  // Every segment is identity, including one equal to the entity type.
  const filename = cleanParts[cleanParts.length - 1];
  const directories = cleanParts.slice(0, -1);

  if (isRootNote) {
    return posix.join(...directories, `${filename}${extension}`);
  }

  return posix.join(folder, ...directories, `${filename}${extension}`);
}

/** The longest name a disk takes for a file or a folder, in bytes of UTF-8. */
export const MAX_FILE_NAME_BYTES = 255;

/** Whether an entity's files, or a folder they are in, need a longer name. */
function needsLongerName(entityType: string, relativePath: string): boolean {
  const longest =
    entityType === "document"
      ? `${relativePath}${DOCUMENT_SIDECAR_SUFFIX}`
      : relativePath;
  return longest
    .split("/")
    .some((name) => Buffer.byteLength(name, "utf8") > MAX_FILE_NAME_BYTES);
}

/** Pure placement admission. Historical paths remain available for diagnostics. */
export function resolveEntityPlacement(
  entityType: string,
  entityId: string,
  extension: string,
  containment: Containment,
): {
  relativePath: string;
  owner: { entityType: string; id: string };
  writable: boolean;
  /** Not writable because no disk takes a name this long. */
  nameTooLong: boolean;
} {
  const relativePath = buildEntityPath(
    entityId,
    entityType,
    extension,
    containment,
  );
  const owner = parseEntityPath(relativePath, containment);
  const segments = decodeEntityIdPath(entityId);
  const nameTooLong = needsLongerName(entityType, relativePath);
  return {
    relativePath,
    owner,
    nameTooLong,
    writable:
      !nameTooLong &&
      entityIdPathSchema.safeParse(segments).success &&
      (entityType !== "note" || segments.length === 1) &&
      owner.entityType === entityType &&
      owner.id === entityId,
  };
}

/**
 * The file extension an entity is stored under. A text type's is the one
 * its store writes: `.md`, or `.yaml` for a YAML type once the store writes
 * the next form (docs/external-plugin-authoring.md, The stored format).
 */
export function getEntityFileExtension(
  entity: Pick<BaseEntity, "entityType" | "metadata" | "content">,
  textExtension: ".md" | ".yaml" = ".md",
): string {
  if (entity.entityType === "document") {
    return getExtensionForDocumentMediaType(
      readString(entity.metadata, "mimeType"),
    );
  }

  if (entity.entityType !== "image") {
    return textExtension;
  }

  const format = readString(entity.metadata, "format");
  if (format) {
    return getExtensionForFormat(format);
  }

  const match = entity.content.match(/^data:image\/([a-z+]+);base64,/i);
  return match?.[1] ? getExtensionForFormat(match[1]) : ".md";
}

function stripEntityExtension(filename: string): string {
  const ext = posix.extname(filename).toLowerCase();
  return ext === ".md" ||
    ext === ".yaml" ||
    IMAGE_EXTENSIONS.includes(ext) ||
    DOCUMENT_EXTENSIONS.includes(ext)
    ? filename.slice(0, -ext.length)
    : filename;
}
