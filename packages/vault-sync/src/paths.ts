/** The image file types the brain stores, in its `image` folder. */
export const IMAGE_EXTENSIONS: readonly string[] = [
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
];

/** The text file types the brain stores. */
const TEXT_EXTENSIONS: readonly string[] = [".md", ".yaml"];

/** Where the engine puts a version that lost; never synced. */
export const CONFLICTS_FOLDER = "Conflicts";

/** The folder of image entities. */
export const IMAGE_FOLDER = "image";

/** The folder of document entities: the brain's PDFs and EPUBs. */
export const DOCUMENT_FOLDER = "document";
/** The document file types the brain stores, in its `document` folder. */
export const DOCUMENT_EXTENSIONS: readonly string[] = [".pdf", ".epub"];
const DOCUMENT_PLACE = "The brain keeps PDFs and EPUBs in the document folder.";

/**
 * The type of a thread of comments, as the brain's change feed names it. It
 * is read and written through the brain's comment calls, never as a file.
 */
export const COMMENT_TYPE = "comment";

/**
 * Entity types the brain lists that a vault does not hold: conflicts are the
 * brain's own record of edits that lost, and an older brain lists threads
 * of comments.
 */
const UNSYNCED_TYPES: ReadonlySet<string> = new Set(["conflict", COMMENT_TYPE]);

/** What a folder of another brain's entries starts with: the `@` of their addresses. */
export const OTHER_BRAIN_MARK = "@";

/**
 * Whether a vault path is another brain's entry, at its address
 * (`@brain/type/id.md`). The vault holds it as the brain does and never
 * sends it back: an edit, a delete or a new file there is undone or kept
 * in the vault alone.
 */
export function isReadOnlyPath(path: string): boolean {
  return path.startsWith(OTHER_BRAIN_MARK);
}

/** Whether the drive's folder of an entity type is one the vault mirrors. */
export function isSyncedType(type: string): boolean {
  return !type.startsWith(".") && !UNSYNCED_TYPES.has(type);
}

/**
 * How a synced file is handled: text is compared and shown as text, an image
 * is a file of bytes notes embed, and any other file is its bytes.
 */
export type FileFlavor = "text" | "image" | "file";

export type Placement =
  /** A file the vault and the brain keep in step. */
  | { kind: "synced"; flavor: FileFlavor }
  /** The vault's own or the engine's own: never synced, never listed. */
  | { kind: "ignored" }
  /** A file the brain has no place for, and why. */
  | { kind: "local"; reason: string };

export function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot).toLowerCase();
}

/**
 * Where a vault path sits in the brain. The brain's structure leads: notes
 * are the files at the vault's root, and every other entry is in the folder
 * of its type, as the drive lists it.
 */
export function placementOf(
  path: string,
  typeFolders: ReadonlySet<string>,
  /** Folders at the top of the vault an editor keeps its own files in. */
  ownFolders: readonly string[] = [],
): Placement {
  const segments = path.split("/");
  const [first] = segments;
  // A hidden name is the vault's own; a backslash is a folder on Windows,
  // so a name holding one could reach outside the vault there.
  if (
    first === undefined ||
    segments.some((name) => name.startsWith(".") || /[\\\0]/.test(name))
  ) {
    return { kind: "ignored" };
  }
  // The engine's own copies of versions that lost, and the editor's own
  // files for the brain's types.
  if (first === CONFLICTS_FOLDER || ownFolders.includes(first)) {
    return { kind: "ignored" };
  }
  const extension = extensionOf(path);
  if (segments.length === 1) {
    if (extension === ".md") return { kind: "synced", flavor: "text" };
    return {
      kind: "local",
      reason: DOCUMENT_EXTENSIONS.includes(extension)
        ? DOCUMENT_PLACE
        : "The brain keeps notes (.md files) at the top of the vault; other files there stay in the vault.",
    };
  }
  // Another brain's entries: held as the brain holds them, even once the
  // brain holds none of that brain's, so the last of them goes too.
  if (isReadOnlyPath(first)) {
    return extension === ".md"
      ? { kind: "synced", flavor: "text" }
      : {
          kind: "local",
          reason: "Another brain's entries are notes (.md files).",
        };
  }
  if (!typeFolders.has(first) || !isSyncedType(first)) {
    return {
      kind: "local",
      reason: `The brain has no "${first}" folder. Notes go at the top of the vault; other entries go in the folder of their type.`,
    };
  }
  if (first === DOCUMENT_FOLDER) {
    return DOCUMENT_EXTENSIONS.includes(extension)
      ? { kind: "synced", flavor: "file" }
      : { kind: "local", reason: "The document folder holds PDFs and EPUBs." };
  }
  if (DOCUMENT_EXTENSIONS.includes(extension))
    return { kind: "local", reason: DOCUMENT_PLACE };
  if (first === IMAGE_FOLDER) {
    return IMAGE_EXTENSIONS.includes(extension)
      ? { kind: "synced", flavor: "image" }
      : {
          kind: "local",
          reason: "The image folder holds PNG, JPEG, GIF and WebP images.",
        };
  }
  return TEXT_EXTENSIONS.includes(extension)
    ? { kind: "synced", flavor: "text" }
    : {
        kind: "local",
        reason: "The brain does not store this type of file here.",
      };
}

/** The name a copy of a version that lost gets in the Conflicts folder. */
export function conflictCopyPath(path: string, at: Date): string {
  const extension = extensionOf(path);
  const stem = path
    .slice(0, path.length - extension.length)
    .split("/")
    .join(" - ");
  return `${CONFLICTS_FOLDER}/${stem} ${stampOf(at)}${extension}`;
}

/** A moment as a file name may hold it, in local time: `2026-11-28 09.30.15`. */
export function stampOf(at: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return (
    `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ` +
    `${pad(at.getHours())}.${pad(at.getMinutes())}.${pad(at.getSeconds())}`
  );
}
