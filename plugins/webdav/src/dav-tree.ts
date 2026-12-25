import { posix } from "path";
import {
  COMMENT_ENTITY_TYPE,
  MAX_ENTRY_SEARCH_QUERY,
  SHARED_COPY_ENTITY_TYPE,
} from "@brains/contracts";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { markdownBody } from "@brains/utils/markdown-frontmatter";
import { yamlFileOf } from "@brains/sdk/internal/entity-runtime";
import {
  buildEntityPath,
  containmentOf,
  getEntityFileExtension,
  parseEntityPath,
  resolveEntityPlacement,
  type Containment,
} from "@brains/entity-placement";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  SemanticIndexingDisabledError,
  assetRefSchema,
  type ContentVisibility,
  type ServiceEntityReads,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";

/** The entity reads the drive is made of. */
export type DavReader = Pick<
  ServiceEntityReads,
  | "getEntityTypes"
  | "nearestToEntity"
  | "search"
  | "getEntityTypeConfig"
  | "fileExtension"
  | "getEntityCounts"
  | "queryEntityHierarchy"
  | "getEntityRaw"
  | "statAsset"
  | "openAsset"
>;

/** The records kept for a person's groups, as the runtime reads them. */
export type GroupRecords = ReturnType<ServiceRuntime["groupRecords"]>;
/** Those records, as one request's reads admit them. */
export type KeptTargets = Awaited<ReturnType<GroupRecords["keptTargets"]>>;

/** An entry near another, as the file it is on the drive. */
export interface RelatedEntry {
  /** Its path below the drive's root. */
  path: string;
  title: string;
  entityType: string;
  /** Cosine distance from the entry asked about; nearer is smaller. */
  distance: number;
}

/** An entry a search found, as the file it is on the drive. */
export interface FoundEntry {
  /** Its path below the drive's root. */
  path: string;
  title: string;
  entityType: string;
  /** How well it matches; higher is better. */
  score: number;
  /** Where in its text it matched. */
  excerpt: string;
}

/**
 * The brain's own records, of edits that lost and of what was said about a
 * passage: never found by a search, never related reading.
 */
const OWN_RECORDS: ReadonlySet<string> = new Set([
  "conflict",
  COMMENT_ENTITY_TYPE,
]);

/**
 * Types whose folders are not on the drive: connected brains' records, which
 * nobody edits here, copies of other brains' entries, which are laid out by
 * their addresses instead, under `@brain/type/id`, and threads of comments,
 * which are read and written through `.brain/comments`.
 */
const OFF_DRIVE: ReadonlySet<string> = new Set([
  "agent",
  SHARED_COPY_ENTITY_TYPE,
  COMMENT_ENTITY_TYPE,
]);

/** What a folder of another brain's entries starts with, as an address does. */
export const OTHER_BRAIN_MARK = "@";

/** An entry's title, or its id when it has none. */
function titleOf(entity: BaseEntity): string {
  const title = entity.metadata["title"];
  return typeof title === "string" && title !== "" ? title : entity.id;
}

export interface DavFolder {
  kind: "folder";
  /** Path below the drive's root, one decoded name per segment. */
  segments: string[];
}

export interface DavFile {
  kind: "file";
  segments: string[];
  size: number;
  contentType: string;
  etag: string;
  modified: Date;
  /** The file's bytes, read only when a client asks for them. */
  open(): Promise<BodyInit>;
}

export type DavNode = DavFolder | DavFile;

export const NOTE_TYPE = "note";
const HIERARCHY_PAGE = 100;
const BINARY_TYPES = new Set(["image", "document"]);

/** Whether a type's entities are files of bytes rather than documents. */
export function storesBytes(entityType: string): boolean {
  return BINARY_TYPES.has(entityType);
}
const CONTENT_TYPES: Record<string, string> = {
  ".md": "text/plain; charset=utf-8",
  ".yaml": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".epub": "application/epub+zip",
};

/** What a file on the drive is, by its name's extension. */
export function contentTypeOf(name: string): string {
  return (
    CONTENT_TYPES[posix.extname(name).toLowerCase()] ??
    "application/octet-stream"
  );
}

/**
 * A brain's entities as the folders and files `brain-data/` holds, for one
 * caller's visibility scope. Which entity a path names is whatever
 * `@brains/entity-placement` says, so the drive, the sync directory and the
 * content repository never disagree. Nothing outside the scope is listed or
 * resolved, but what is kept for a group the caller is in: it is
 * indistinguishable from a path that does not exist.
 */
export class DavTree {
  private readonly reader: DavReader;
  /** What every read of the tree admits: the scope, and the groups' records. */
  private readonly admits: {
    visibilityScope: ContentVisibility;
    keptTargets?: KeptTargets;
  };
  private readonly containment: Containment;
  /** Every type's folder exists, empty or not: what a sync client sees. */
  private readonly everyType: boolean;

  constructor(
    reader: DavReader,
    scope: ContentVisibility,
    options: { everyType?: boolean; keptTargets?: KeptTargets } = {},
  ) {
    this.reader = reader;
    const { keptTargets = [] } = options;
    this.admits = {
      visibilityScope: scope,
      ...(keptTargets.length > 0 && { keptTargets }),
    };
    this.containment = containmentOf(reader);
    this.everyType = options.everyType ?? false;
  }

  /** The folder or file at a path, if the caller may see one there. */
  async resolve(segments: string[]): Promise<DavNode | undefined> {
    if (segments.length === 0) return { kind: "folder", segments };
    if (!segments.every(isSafeSegment)) return undefined;

    const located = await this.entityAt(segments);
    if (located) return located.file;
    const [type] = segments;
    if (
      this.everyType &&
      segments.length === 1 &&
      type !== undefined &&
      this.isFolderType(type)
    ) {
      return { kind: "folder", segments };
    }

    // A folder exists while something visible is inside it.
    const children = await this.children(segments);
    return children.length > 0 ? { kind: "folder", segments } : undefined;
  }

  /** A folder's folders, then its files, each by name. */
  async children(segments: string[]): Promise<DavNode[]> {
    const { folders, files } =
      segments.length === 0
        ? await this.rootChildren()
        : isOtherBrainPath(segments)
          ? await this.otherBrainChildren(segments)
          : await this.typeFolderChildren(segments);
    return [
      ...[...new Set(folders)].sort(byName).map((name): DavFolder => ({
        kind: "folder",
        segments: [...segments, name],
      })),
      ...files.sort((left, right) =>
        byName(left.segments.join("/"), right.segments.join("/")),
      ),
    ];
  }

  private async rootChildren(): Promise<{
    folders: string[];
    files: DavFile[];
  }> {
    const counts = new Map(
      (
        await this.reader.getEntityCounts(
          this.admits.visibilityScope,
          this.admits.keptTargets,
        )
      ).map((row) => [row.entityType, row.count]),
    );
    const folders = this.reader
      .getEntityTypes()
      .filter(
        (type) =>
          this.isFolderType(type) &&
          (this.everyType ||
            [type, this.containedIn(type)].some(
              (member) => member !== undefined && (counts.get(member) ?? 0) > 0,
            )),
      );
    const notes = this.reader.getEntityTypes().includes(NOTE_TYPE)
      ? (await this.hierarchy(NOTE_TYPE, [])).entities
      : [];
    const brains = (await this.copies()).flatMap(({ file }) =>
      file.segments.slice(0, 1),
    );
    return {
      folders: [...folders, ...brains],
      files: await this.filesIn([], notes),
    };
  }

  private async typeFolderChildren(segments: string[]): Promise<{
    folders: string[];
    files: DavFile[];
  }> {
    const [type, ...prefix] = segments;
    if (type === undefined || !this.isFolderType(type)) {
      return { folders: [], files: [] };
    }
    // A container's folder holds its own entities and its contained type's.
    const levels = await Promise.all(
      [type, this.containedIn(type)]
        .filter((member) => member !== undefined)
        .map((member) => this.hierarchy(member, prefix)),
    );
    return {
      folders: levels.flatMap((level) => level.folders),
      files: await this.filesIn(
        segments,
        levels.flatMap((level) => level.entities),
      ),
    };
  }

  /**
   * What a folder of another brain's entries holds: the folders and files
   * of the copies whose paths are below it.
   */
  private async otherBrainChildren(segments: string[]): Promise<{
    folders: string[];
    files: DavFile[];
  }> {
    const below = (await this.copies())
      .map(({ file }) => file)
      .filter(
        (file) =>
          file.segments.length > segments.length &&
          segments.every((segment, index) => file.segments[index] === segment),
      );
    return {
      folders: below
        .filter((file) => file.segments.length > segments.length + 1)
        .flatMap((file) =>
          file.segments.slice(segments.length, segments.length + 1),
        ),
      files: below.filter(
        (file) => file.segments.length === segments.length + 1,
      ),
    };
  }

  /**
   * The copies of other brains' entries the caller may see, each as its
   * file: those whose owner still shares them. None on a brain without them.
   */
  private async copies(): Promise<
    Array<{ entity: BaseEntity; file: DavFile }>
  > {
    if (!this.reader.getEntityTypes().includes(SHARED_COPY_ENTITY_TYPE)) {
      return [];
    }
    const { entities } = await this.hierarchy(SHARED_COPY_ENTITY_TYPE, []);
    const files = await Promise.all(
      entities.map(async (entity) => ({
        entity,
        file: await this.fileOf(entity),
      })),
    );
    return files.flatMap(({ entity, file }) =>
      file ? [{ entity, file }] : [],
    );
  }

  /** Every direct child at a prefix, read page by page. */
  private async hierarchy(
    entityType: string,
    prefix: string[],
    offset = 0,
  ): Promise<{ folders: string[]; entities: BaseEntity[] }> {
    const [first, ...rest] = prefix;
    const page = await this.reader.queryEntityHierarchy({
      entityType,
      prefix: first === undefined ? null : [first, ...rest],
      ...this.admits,
      limit: HIERARCHY_PAGE,
      offset,
      source: true,
    });
    const entities = page.entities.map((entry) => entry.entity);
    const read = offset + entities.length;
    const later =
      entities.length > 0 && read < page.totalEntities
        ? (await this.hierarchy(entityType, prefix, read)).entities
        : [];
    return {
      folders: page.folders.map((folder) => folder.name),
      entities: [...entities, ...later],
    };
  }

  /** The files these entities are, keeping only those that live in `folder`. */
  private async filesIn(
    folder: string[],
    entities: BaseEntity[],
  ): Promise<DavFile[]> {
    const files = await Promise.all(
      entities.map((entity) => this.fileOf(entity)),
    );
    return files
      .filter((file) => file !== undefined)
      .filter(
        (file) =>
          file.segments.length === folder.length + 1 &&
          folder.every((segment, index) => file.segments[index] === segment),
      );
  }

  /**
   * The entries nearest the entry at a path, closest first: entries with
   * text, as this caller may see them, each as its file on the drive.
   * Nothing when the path names no entry the caller may see.
   */
  async related(
    segments: string[],
    limit: number,
  ): Promise<RelatedEntry[] | "unindexed" | undefined> {
    const origin = await this.entityAt(segments);
    if (!origin) return undefined;
    const nearest = await this.nearestTo(origin.entity, limit);
    if (nearest === "unindexed") return nearest;
    // Read again as this caller: only what they may see, and only
    // what has a file, is named.
    const entries = await Promise.all(
      nearest.map(async (near): Promise<RelatedEntry | undefined> => {
        const entity = await this.reader.getEntityRaw({
          entityType: near.entityType,
          id: near.entityId,
          ...this.admits,
          source: true,
        });
        const file = entity ? await this.fileOf(entity) : undefined;
        if (!entity || !file) return undefined;
        return {
          path: file.segments.join("/"),
          title: titleOf(entity),
          entityType: entity.entityType,
          distance: near.distance,
        };
      }),
    );
    return entries.filter((entry) => entry !== undefined);
  }

  /**
   * What other brains are asked for what they hold near the entry at a
   * path: its title and the opening of its text, frontmatter left out, no
   * longer than a search may carry. Nothing when the path names no entry
   * the caller may see.
   */
  async relatedQuery(segments: string[]): Promise<string | undefined> {
    const origin = await this.entityAt(segments);
    if (!origin) return undefined;
    const title = titleOf(origin.entity);
    const body = markdownBody(origin.entity.content, { trim: true });
    const whole = body === "" ? title : `${title}\n\n${body}`;
    const cut = whole.slice(0, MAX_ENTRY_SEARCH_QUERY);
    // Never half a character: a cut through a surrogate pair drops its first half.
    const query = (
      /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut
    ).trim();
    return query === "" ? undefined : query;
  }

  /**
   * The entries a search finds, best first: by meaning where the brain keeps
   * an index of it, else by their words. Entries with text only, as this
   * caller may see them, each as its file on the drive.
   */
  async search(query: string, limit: number): Promise<FoundEntry[]> {
    const found = await this.reader.search({
      query,
      options: {
        limit,
        // The types left out, not those kept, so the brain still leaves out
        // the types that opted out of broad search, such as language versions.
        excludeTypes: this.reader
          .getEntityTypes()
          .filter((type) => storesBytes(type) || OWN_RECORDS.has(type)),
        ...this.admits,
      },
    });
    // Read again as this caller: only what they may see, and only
    // what has a file, is named.
    const entries = await Promise.all(
      found.map(async (hit): Promise<FoundEntry | undefined> => {
        const entity = await this.reader.getEntityRaw({
          entityType: hit.entity.entityType,
          id: hit.entity.id,
          ...this.admits,
          source: true,
        });
        const file = entity ? await this.fileOf(entity) : undefined;
        if (!entity || !file) return undefined;
        return {
          path: file.segments.join("/"),
          title: titleOf(entity),
          entityType: entity.entityType,
          score: hit.score,
          excerpt: hit.excerpt,
        };
      }),
    );
    return entries.filter((entry) => entry !== undefined);
  }

  /**
   * What the store holds nearest an entity; `"unindexed"` from a brain
   * that keeps no index of meaning, which has nothing to measure by.
   */
  private async nearestTo(
    entity: BaseEntity,
    limit: number,
  ): Promise<Awaited<ReturnType<DavReader["nearestToEntity"]>> | "unindexed"> {
    try {
      return await this.reader.nearestToEntity({
        origin: { entityType: entity.entityType, entityId: entity.id },
        types: this.reader
          .getEntityTypes()
          .filter((type) => !storesBytes(type) && !OWN_RECORDS.has(type)),
        limit,
        ...this.admits,
      });
    } catch (error) {
      if (error instanceof SemanticIndexingDisabledError) return "unindexed";
      throw error;
    }
  }

  /** The path of the file an entity is, if the caller may see it as one. */
  async pathOf(entityType: string, id: string): Promise<string | undefined> {
    if (!this.reader.getEntityTypes().includes(entityType)) return undefined;
    const entity = await this.reader.getEntityRaw({
      entityType,
      id,
      ...this.admits,
      source: true,
    });
    const file = entity ? await this.fileOf(entity) : undefined;
    return file?.segments.join("/");
  }

  /** The entity whose file is at a path, if the caller may see it. */
  async entityAt(
    segments: string[],
  ): Promise<{ entity: BaseEntity; file: DavFile } | undefined> {
    if (segments.length === 0 || !segments.every(isSafeSegment)) {
      return undefined;
    }
    if (isOtherBrainPath(segments)) {
      const path = segments.join("/");
      return (await this.copies()).find(
        ({ file }) => file.segments.join("/") === path,
      );
    }
    const { entityType, id } = parseEntityPath(
      segments.join("/"),
      this.containment,
    );
    if (!this.reader.getEntityTypes().includes(entityType)) return undefined;

    const entity = await this.reader.getEntityRaw({
      entityType,
      id,
      ...this.admits,
      source: true,
    });
    const file = entity ? await this.fileOf(entity) : undefined;
    // Only the canonical path names the entity: `post/first`, `post/first.txt`
    // and `note/readme.md` parse to an entity too, and are not its file.
    return entity && file?.segments.join("/") === segments.join("/")
      ? { entity, file }
      : undefined;
  }

  /**
   * The entity a new file at a path would be: a registered type and
   * an id whose placement is exactly that path. Anything else cannot be
   * exported to `brain-data/`, so it cannot be created here either.
   */
  /** The extension a text type's files take in the form the store writes. */
  textExtension(entityType: string): ".md" | ".yaml" {
    return this.reader.fileExtension(entityType);
  }

  placementAt(
    segments: string[],
    extension: string,
  ): { entityType: string; id: string } | undefined {
    if (segments.length === 0 || !segments.every(isSafeSegment)) {
      return undefined;
    }
    const path = segments.join("/");
    const { entityType, id } = parseEntityPath(path, this.containment);
    if (
      !this.reader.getEntityTypes().includes(entityType) ||
      OFF_DRIVE.has(entityType)
    )
      return undefined;
    const placement = resolveEntityPlacement(
      entityType,
      id,
      extension,
      this.containment,
    );
    return placement.writable && placement.relativePath === path
      ? { entityType, id }
      : undefined;
  }

  /** The file an entity is, or nothing when it has no place or no bytes yet. */
  private async fileOf(entity: BaseEntity): Promise<DavFile | undefined> {
    if (entity.entityType === SHARED_COPY_ENTITY_TYPE)
      return this.copyFileOf(entity);
    if (OFF_DRIVE.has(entity.entityType)) return undefined;
    const extension = getEntityFileExtension(
      entity,
      this.reader.fileExtension(entity.entityType),
    );
    const placement = resolveEntityPlacement(
      entity.entityType,
      entity.id,
      extension,
      this.containment,
    );
    // directory-sync refuses to export an entity it cannot place; neither
    // does the drive show one.
    if (!placement.writable) return undefined;

    const base = {
      kind: "file" as const,
      segments: buildEntityPath(
        entity.id,
        entity.entityType,
        extension,
        this.containment,
      ).split("/"),
      contentType: contentTypeOf(`file${extension}`),
      etag: `"${entity.contentHash}"`,
      modified: new Date(entity.updated),
    };
    if (!BINARY_TYPES.has(entity.entityType) || extension === ".md") {
      // A YAML type's file is its document's header.
      const text =
        extension === ".yaml" ? yamlFileOf(entity.content) : entity.content;
      return {
        ...base,
        size: Buffer.byteLength(text),
        open: async () => text,
      };
    }

    // A pending or failed binary has no bytes to show yet.
    if (entity.content === "") return undefined;
    const ref = assetRefSchema.safeParse(entity.content);
    if (ref.success) {
      const stat = await this.reader.statAsset(ref.data);
      if (!stat) return undefined;
      return {
        ...base,
        size: stat.sizeBytes,
        open: async () => streamOf(await this.reader.openAsset(ref.data)),
      };
    }
    const payload = /^data:[a-z0-9.+/-]+;base64,([\s\S]+)$/i.exec(
      entity.content.trim(),
    )?.[1];
    if (!payload) return undefined;
    const bytes = Buffer.from(payload.replace(/\s/g, ""), "base64");
    return { ...base, size: bytes.byteLength, open: async () => bytes };
  }

  /**
   * The file a copy of another brain's entry is: at its address,
   * `@brain/type/id.md`, whatever folder this brain keeps its own of that
   * type in, holding the owner's document. Nothing for a copy whose owner
   * stopped sharing it.
   */
  private copyFileOf(entity: BaseEntity): DavFile | undefined {
    const address = parseEntryAddress(String(entity.metadata["address"] ?? ""));
    if (
      address?.brain === undefined ||
      entity.metadata["sourceState"] !== "active"
    ) {
      return undefined;
    }
    // The path is the address, so a link to the entry is a path in a vault.
    const segments = [
      `${OTHER_BRAIN_MARK}${address.brain}`,
      address.type,
      `${address.id}.md`,
    ];
    if (!segments.every(isSafeSegment)) return undefined;
    // The owner's document as they wrote it; how it came here stays in the brain.
    const header = entity.metadata["sourceHeader"];
    const body = markdownBody(entity.content);
    const text =
      typeof header === "string" ? `---\n${header}\n---\n${body}` : body;
    return {
      kind: "file",
      segments,
      contentType: CONTENT_TYPES[".md"] ?? "text/plain; charset=utf-8",
      etag: `"${entity.contentHash}"`,
      modified: new Date(entity.updated),
      size: Buffer.byteLength(text),
      open: async () => text,
    };
  }

  /** Notes live at the root and a contained type in its container's folder. */
  isFolderType(type: string): boolean {
    return (
      type !== NOTE_TYPE &&
      !OFF_DRIVE.has(type) &&
      !this.containment.has(type) &&
      this.reader.getEntityTypes().includes(type)
    );
  }

  /**
   * The type whose folder holds a type's files: its container's, or its own.
   * Copies of other brains' entries are under the folders marked `@`.
   */
  folderTypeOf(type: string): string {
    if (type === SHARED_COPY_ENTITY_TYPE) return OTHER_BRAIN_MARK;
    return this.containment.get(type) ?? type;
  }

  private containedIn(container: string): string | undefined {
    return [...this.containment].find(([, owner]) => owner === container)?.[0];
  }
}

/** Whether a path is below a folder of another brain's entries. */
export function isOtherBrainPath(segments: readonly string[]): boolean {
  return segments[0]?.startsWith(OTHER_BRAIN_MARK) === true;
}

function byName(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isSafeSegment(segment: string): boolean {
  return (
    segment.length > 0 &&
    segment !== "." &&
    segment !== ".." &&
    !/[/\\\0]/.test(segment)
  );
}

function streamOf(
  chunks: AsyncIterable<Uint8Array>,
): ReadableStream<Uint8Array> {
  const iterator = chunks[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    async pull(controller): Promise<void> {
      const next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel(): Promise<void> {
      await iterator.return?.();
    },
  });
}
