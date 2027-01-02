import { documentOrigin } from "@brains/document";
import { detectImageFormatFromBytes, imageMediaType } from "@brains/image";
import {
  contentOfYamlFile,
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  yamlFileOf,
} from "@brains/sdk/internal/entity-runtime";
import type { ServiceEntityMirrorClient } from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { createHash } from "node:crypto";
import { basename, dirname, extname } from "path";
import { resolveInSyncPath, toSyncRelativePath } from "./path-utils";
import {
  getMimeTypeForExtension,
  IMAGE_EXTENSIONS,
  isImageFile,
} from "./image-file-utils";
import {
  DOCUMENT_SIDECAR_SUFFIX,
  getDocumentMimeTypeForExtension,
  getDocumentSidecarPath,
  isDocumentFile,
  isDocumentSidecarFile,
  DOCUMENT_EXTENSIONS,
} from "./document-file-utils";
import {
  buildEntityFilePath,
  containmentOf,
  getEntityFileExtension,
  parseEntityPath,
  resolveEntityPlacement,
  type Containment,
} from "./entity-paths";
import { EntityPlacementError } from "./entity-placement-error";
import {
  mkdir,
  open,
  readFile,
  rename,
  rmdir,
  unlink,
  stat,
  utimes,
} from "fs/promises";
import {
  atomicWriteTempPath,
  moveFileWithoutReplacing,
  writeFileAtomic,
} from "./atomic-write";
import { z } from "@brains/utils/zod";
import { computeContentHash } from "@brains/utils/hash";
import {
  assetRefSchema,
  computeAssetDigest,
  getAssetDigest,
  readAssetBytes,
  type AssetRef,
} from "@brains/sdk/internal/service-runtime";
import type { RawEntity, DirectorySyncStatus } from "../types";
import {
  ensureDirectoryStructure as ensureSyncDirectoryStructure,
  findLinks,
  gatherFileStatus as gatherSyncFileStatus,
  getAllMarkdownFiles as findMarkdownFiles,
  getAllSyncFiles as findSyncFiles,
} from "./file-discovery";
import { fileDigest, pathExists } from "./fs-utils";
import { isPresent, linkOnPath, refuseLinks } from "./content-links";
import { isErrnoException } from "@brains/utils/predicates";
import { OversizedFileError } from "./oversized-file-error";
import { readTextFile } from "./text-file";
import type { PendingDeleteTarget } from "./pending-delete-registry";
import { documentOf, unkeptOf } from "./unkept-file-text";

/**
 * A file an export wrote or removed: the SHA-256 of the bytes it left, or
 * null where it left none.
 */
export interface OwnWrite {
  path: string;
  digest: string | null;
}

// Legacy: also reads a YAML type's record from its .md file; removed with stored-form-yaml-type-markdown-files (docs/legacy-code-inventory.json).

export { IMAGE_EXTENSIONS, isImageFile } from "./image-file-utils";
export { isDocumentFile } from "./document-file-utils";
export { DOCUMENT_EXTENSIONS, fileDigest };

export type FileOperationsEntityService = Pick<
  ServiceEntityMirrorClient,
  | "serializeEntity"
  | "hasEntityType"
  | "getEntityTypes"
  | "getEntityTypeConfig"
  | "fileExtension"
  | "openAsset"
  | "deserializeEntity"
  | "unkeptFrontmatterKeys"
  | "unkeptText"
>;

const sidecarMetadataSchema = z.record(z.string(), z.unknown());

/**
 * Handles file I/O operations for directory sync
 */
export class FileOperations {
  private readonly syncPath: string;
  private readonly entityService: FileOperationsEntityService;
  private ownWriteListener: ((write: OwnWrite) => void) | undefined;

  constructor(syncPath: string, entityService: FileOperationsEntityService) {
    this.syncPath = syncPath;
    this.entityService = entityService;
  }

  parseEntityFromPath(filePath: string): { entityType: string; id: string } {
    return parseEntityPath(this.syncPath, filePath, this.containment());
  }

  /**
   * Where a file belongs when it reads as an entity stored elsewhere:
   * `book-section/zara/x.md` is the section that lives at `book/zara/x.md`,
   * and `note/x.md` the note that lives at `x.md`. Undefined for a file
   * already in place, any other type, or a placement refused for its ID, as
   * for a note in a folder under `note/`.
   */
  getMisplacedPath(filePath: string): string | undefined {
    const containment = this.containment();
    const { entityType, id } = this.parseEntityFromPath(filePath);
    if (entityType !== "note" && !containment.has(entityType)) return undefined;
    const placement = resolveEntityPlacement(
      entityType,
      id,
      extname(filePath),
      containment,
    );
    return placement.writable &&
      placement.relativePath !== toSyncRelativePath(this.syncPath, filePath)
      ? placement.relativePath
      : undefined;
  }

  /**
   * Move a file to the path it belongs at, then drop the folders it leaves
   * empty. False, with nothing moved, when that path already holds a file.
   */
  async moveEntityFile(filePath: string, targetPath: string): Promise<boolean> {
    await refuseLinks(this.syncPath, filePath, targetPath);
    const source = resolveInSyncPath(this.syncPath, filePath);
    const moved = await moveFileWithoutReplacing(
      source,
      resolveInSyncPath(this.syncPath, targetPath),
    );
    if (moved) await this.removeEmptyFolders(dirname(source));
    return moved;
  }

  /** Remove a folder inside the sync path and each parent it leaves empty. */
  private async removeEmptyFolders(folder: string): Promise<void> {
    const relativeFolder = toSyncRelativePath(this.syncPath, folder);
    if (relativeFolder === "" || relativeFolder.startsWith("..")) return;
    const removed = await rmdir(folder).then(
      () => true,
      () => false,
    );
    if (removed) await this.removeEmptyFolders(dirname(folder));
  }

  /** Where contained types live, as the registry holds it now. */
  private containment(): Containment {
    return containmentOf(this.entityService);
  }

  getPendingDeleteTarget(filePath: string): PendingDeleteTarget | undefined {
    const relativePath = toSyncRelativePath(this.syncPath, filePath);
    const entityPath = isDocumentSidecarFile(relativePath)
      ? relativePath.slice(0, -DOCUMENT_SIDECAR_SUFFIX.length)
      : relativePath;
    const { entityType, id } = this.parseEntityFromPath(entityPath);
    if (!this.entityService.hasEntityType(entityType)) return undefined;

    const isSyncFile =
      entityPath.endsWith(".md") ||
      (entityPath.endsWith(".yaml") && this.isYamlType(entityType)) ||
      (entityType === "image" && isImageFile(entityPath)) ||
      (entityType === "document" && isDocumentFile(entityPath));
    if (!isSyncFile) return undefined;

    return {
      entityType,
      entityId: id,
      filePath: resolveInSyncPath(this.syncPath, entityPath),
    };
  }

  /** An entity file's identity, size and timestamps, without reading it. */
  async statEntityFile(
    filePath: string,
    maxBytes?: number,
  ): Promise<EntityFileStat> {
    const fullPath = resolveInSyncPath(this.syncPath, filePath);

    await refuseLinks(this.syncPath, filePath);
    const stats = await stat(fullPath);
    if (maxBytes !== undefined && stats.size > maxBytes) {
      throw new OversizedFileError(filePath, stats.size, maxBytes);
    }

    const { entityType, id } = this.parseEntityFromPath(filePath);
    return {
      fullPath,
      entityType,
      id,
      sizeBytes: stats.size,
      // Fallback to mtime if birthtime is invalid (zero epoch)
      created: stats.birthtime.getTime() > 0 ? stats.birthtime : stats.mtime,
      updated: stats.mtime,
    };
  }

  /**
   * The .md file a YAML type's record was stored in before its .yaml, once
   * the .yaml is written (docs/external-plugin-authoring.md, The stored format):
   * gone when it reads as the record written, kept when it reads as
   * anything else, an edit the next import reads.
   */
  private async removeOldCopy(
    entity: BaseEntity,
    serialized: string,
  ): Promise<void> {
    const oldPath = this.getFilePath(entity.id, entity.entityType, ".md");
    if (await linkOnPath(this.syncPath, oldPath)) return;
    if (!(await pathExists(oldPath))) return;
    const old = await readFile(oldPath, "utf-8");
    const read = this.entityService.deserializeEntity(old, entity.entityType);
    const groups = extractGroupsFromMarkdown(old);
    const asWritten = this.entityService.serializeEntity({
      ...entity,
      ...read,
      ...(groups && { groups }),
      fromBrains: extractFromBrainsFromMarkdown(old),
      content: read.content ?? old,
    });
    if (computeContentHash(asWritten) !== computeContentHash(serialized))
      return;
    // What it says that the record does not hold is its author's.
    if (unkeptOf(this.entityService, old, serialized, entity.entityType).length)
      return;
    await this.removeOwnFile(oldPath);
  }

  /** Whether a type stores its records as YAML files in the next form. */
  isYamlType(entityType: string): boolean {
    // From the type's config alone: placement never consults the registry.
    return (
      this.entityService.getEntityTypeConfig(entityType).storage === "yaml"
    );
  }

  /**
   * Whether a file is an entity's: a markdown file, a YAML file under a
   * YAML type's folder, or an image or document under its own. A YAML file
   * under a markdown type's folder is not one and is left alone.
   */
  isEntityFile(filePath: string): boolean {
    if (filePath.endsWith(".md")) return true;
    const { entityType } = this.parseEntityFromPath(filePath);
    if (filePath.endsWith(".yaml")) return this.isYamlType(entityType);
    return (
      (entityType === "image" && isImageFile(filePath)) ||
      (entityType === "document" && isDocumentFile(filePath))
    );
  }

  /**
   * A text entity's file as its stored document: a YAML file is the header
   * of the document it holds (docs/external-plugin-authoring.md, The stored format).
   */
  async readStoredText(filePath: string): Promise<string> {
    await refuseLinks(this.syncPath, filePath);
    const text = await readTextFile(this.syncPath, filePath);
    return filePath.endsWith(".yaml") ? contentOfYamlFile(text) : text;
  }

  /**
   * An asset-backed type's markdown file: export streams the entity's bytes
   * into it, so they come back as a data URL. A file that already holds a
   * data URL as text (an image's markdown form) is kept as written.
   */
  private async readAssetFile(fullPath: string): Promise<string> {
    const buffer = await readFile(fullPath);
    const text = buffer.toString("utf-8");
    if (text.startsWith("data:")) return text;
    // An SVG, such as a traced drawing, is text with no magic bytes.
    const format =
      detectImageFormatFromBytes(buffer) ??
      (/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/.test(text) ? "svg" : null);
    const mediaType = format
      ? imageMediaType(format)
      : "application/octet-stream";
    return `data:${mediaType};base64,${buffer.toString("base64")}`;
  }

  async readEntity(filePath: string, maxBytes?: number): Promise<RawEntity> {
    const { fullPath, entityType, id, created, updated } =
      await this.statEntityFile(filePath, maxBytes);

    let content: string;
    let metadata: Record<string, unknown> | undefined;
    if (isImageFile(filePath) || isDocumentFile(filePath)) {
      const buffer = await readFile(fullPath);
      const base64 = buffer.toString("base64");
      const ext = extname(filePath);
      const mimeType = isDocumentFile(filePath)
        ? getDocumentMimeTypeForExtension(ext)
        : getMimeTypeForExtension(ext);
      content = `data:${mimeType};base64,${base64}`;
      if (isDocumentFile(filePath)) {
        metadata = await this.readDocumentSidecar(fullPath, filePath);
      }
    } else if (
      this.entityService.getEntityTypeConfig(entityType).binaryStorage ===
      "asset"
    ) {
      content = await this.readAssetFile(fullPath);
    } else {
      content = await this.readStoredText(fullPath);
    }

    const result: RawEntity = {
      entityType,
      id,
      content,
      created,
      updated,
    };
    if (metadata) {
      result.metadata = metadata;
    }
    return result;
  }

  /**
   * Read the sidecar JSON for a document file. Returns metadata enriched with
   * a `filename` derived from the file path (acts as a default for documents
   * dropped in by hand without a sidecar) so the document schema's required
   * filename always has a value.
   */
  async readDocumentSidecar(
    fullPdfPath: string,
    relativePath: string,
  ): Promise<Record<string, unknown>> {
    const defaults: Record<string, unknown> = {
      mimeType: getDocumentMimeTypeForExtension(extname(relativePath)),
      filename: basename(relativePath),
    };
    const sidecarPath = getDocumentSidecarPath(fullPdfPath);
    await refuseLinks(this.syncPath, sidecarPath);

    // A file in the folder with no source entry is one a person put there;
    // a sidecar written before origins were declared reads as its fields imply.
    const described = (
      metadata: Record<string, unknown>,
    ): Record<string, unknown> => ({
      ...metadata,
      origin: documentOrigin(metadata),
    });
    if (!(await pathExists(sidecarPath))) {
      return described(defaults);
    }

    // An existing sidecar can carry non-public visibility. Do not treat an
    // unreadable one like a new file dropped into the folder without one.
    const raw = await readFile(sidecarPath, "utf-8");
    return described({
      ...defaults,
      ...sidecarMetadataSchema.parse(JSON.parse(raw)),
    });
  }

  /**
   * Take a document's sidecar along to the name its file now has. False where
   * the old name left none, the new one has its own, or a link is either.
   */
  async moveDocumentSidecar(from: string, to: string): Promise<boolean> {
    const source = getDocumentSidecarPath(
      resolveInSyncPath(this.syncPath, from),
    );
    const target = getDocumentSidecarPath(resolveInSyncPath(this.syncPath, to));
    if (await linkOnPath(this.syncPath, source)) return false;
    return (
      (await pathExists(source)) &&
      !(await this.fileExists(target)) &&
      moveFileWithoutReplacing(source, target)
    );
  }

  /** Shared pure admission for automatic/manual exports and orphan cleanup. */
  assertEntityPlacement(entity: BaseEntity): void {
    this.assertPlacement(
      entity.entityType,
      entity.id,
      this.entityFileExtension(entity),
    );
  }

  private assertPlacement(
    entityType: string,
    entityId: string,
    extension: string,
  ): void {
    const placement = resolveEntityPlacement(
      entityType,
      entityId,
      extension,
      this.containment(),
    );
    if (!placement.writable) {
      throw new EntityPlacementError(
        entityType,
        entityId,
        placement.relativePath,
        placement.owner,
        placement.nameTooLong,
      );
    }
  }

  /**
   * Write entity to file
   * Skips write if serialized content matches current file content
   */
  /**
   * Hear of every file an export writes or removes, as it does: only a write
   * that happened is reported, with the bytes it left.
   */
  onOwnWrite(listener: (write: OwnWrite) => void): void {
    this.ownWriteListener = listener;
  }

  private reportOwnWrite(path: string, digest: string | null): void {
    this.ownWriteListener?.({ path, digest });
  }

  /** Replace a file with an export's bytes, and report them. */
  private async writeOwnFile(
    filePath: string,
    data: string | Uint8Array,
  ): Promise<void> {
    await refuseLinks(this.syncPath, filePath);
    await writeFileAtomic(filePath, data);
    this.reportOwnWrite(
      filePath,
      createHash("sha256").update(data).digest("hex"),
    );
  }

  /**
   * Remove a file an export no longer keeps; one already gone is no removal,
   * and neither is one whose name no disk takes, which was never there. A link
   * is no file of the brain's, and stays with what is behind it.
   */
  private async removeOwnFile(filePath: string): Promise<void> {
    if (await linkOnPath(this.syncPath, filePath)) return;
    try {
      await unlink(filePath);
    } catch (error) {
      if (
        isErrnoException(error) &&
        (error.code === "ENOENT" || error.code === "ENAMETOOLONG")
      )
        return;
      throw error;
    }
    this.reportOwnWrite(filePath, null);
  }

  /** A pending or failed binary has no bytes to mirror yet, so no file. */
  hasNoFileToWrite(entity: BaseEntity): boolean {
    return (
      (entity.entityType === "image" || entity.entityType === "document") &&
      entity.content === ""
    );
  }

  async writeEntity(entity: BaseEntity): Promise<void> {
    this.assertEntityPlacement(entity);
    // A YAML type's record is written in the extension the store writes,
    // whichever file it was read from.
    const filePath = this.isYamlType(entity.entityType)
      ? this.getEntityFilePath(entity)
      : await this.resolveEntityFilePath(entity);
    const isImage = entity.entityType === "image";
    const isDocument = entity.entityType === "document";

    // Its current file, if any, stays until the bytes it is waiting for
    // replace it.
    if (this.hasNoFileToWrite(entity)) return;
    await refuseLinks(this.syncPath, filePath);

    // The durable outbox keeps only the latest mutation per (type, id).
    // Image extensions are content-derived, so converge that stable namespace
    // by removing every obsolete representation before writing the latest one.
    if (isImage) {
      await Promise.all(
        this.getEntityDeletePaths(entity.entityType, entity.id)
          .filter((candidate) => candidate !== filePath)
          .map((candidate) => this.removeOwnFile(candidate)),
      );
      // A markdown file keeps the data URL as text, whatever its format.
      if (filePath.endsWith(".md")) {
        await this.writeImageMarkdown(entity, filePath);
        return;
      }
    }

    // A fresh mirror must see the policy before it can see non-public bytes.
    const protectedDocument =
      isDocument &&
      (entity.visibility !== "public" || Boolean(entity.fromBrains?.length));
    if (protectedDocument) await this.writeDocumentSidecar(entity, filePath);
    const assetRef = assetRefSchema.safeParse(entity.content);
    if (assetRef.success) {
      // Stored assets stream to the file; an identical file is left alone,
      // though a document's metadata beside it may still have changed.
      if (
        (await pathExists(filePath)) &&
        (await fileDigest(filePath)) === getAssetDigest(assetRef.data)
      ) {
        if (isDocument && !protectedDocument)
          await this.writeDocumentSidecar(entity, filePath);
        return;
      }
      await this.ensureEntityDirectory(filePath);
      const chunks = await this.entityService.openAsset(assetRef.data);
      await refuseLinks(this.syncPath, filePath);
      await writeChunks(filePath, chunks);
      this.reportOwnWrite(filePath, getAssetDigest(assetRef.data));
      if (isDocument && !protectedDocument) {
        await this.writeDocumentSidecar(entity, filePath);
      }
    } else if (isImage || isDocument) {
      // Text-form files leave a trailing newline, and payloads may wrap.
      const dataUrlPattern = isImage
        ? /^data:image\/[a-z0-9.+-]+;base64,([\s\S]+)$/i
        : /^data:application\/pdf;base64,([\s\S]+)$/i;
      const payload = dataUrlPattern.exec(entity.content.trim())?.[1];
      // Never decode anything else as base64: that silently drops the
      // non-base64 characters and writes garbage the next import keeps.
      if (!payload) {
        throw new Error(
          `Refusing to export ${entity.entityType}:${entity.id}: content is not a base64 data URL`,
        );
      }
      const contentToWrite = Buffer.from(payload.replace(/\s/g, ""), "base64");

      let binaryUnchanged = false;
      if (await pathExists(filePath)) {
        const currentContent = await readFile(filePath);
        const currentHash = computeContentHash(
          currentContent.toString("base64"),
        );
        const newHash = computeContentHash(contentToWrite.toString("base64"));

        if (currentHash === newHash) {
          binaryUnchanged = true;
        }
      }

      if (!binaryUnchanged) {
        await this.ensureEntityDirectory(filePath);
        await this.writeOwnFile(filePath, contentToWrite);
      }

      if (isDocument && !protectedDocument) {
        await this.writeDocumentSidecar(entity, filePath);
      }

      if (binaryUnchanged) {
        return;
      }
    } else {
      const serialized = documentOf(this.entityService, entity);
      // A YAML type's file is its document's header.
      const contentToWrite = filePath.endsWith(".yaml")
        ? yamlFileOf(serialized)
        : serialized;

      if (await pathExists(filePath)) {
        const currentContent = await readTextFile(this.syncPath, filePath);
        const currentHash = computeContentHash(currentContent);
        const newHash = computeContentHash(contentToWrite);

        if (currentHash === newHash) {
          return;
        }
      }

      await this.ensureEntityDirectory(filePath);
      await this.writeOwnFile(filePath, contentToWrite);
      if (filePath.endsWith(".yaml"))
        await this.removeOldCopy(entity, serialized);
    }

    // Preserve entity timestamps on the file to prevent unnecessary re-syncs
    const updatedTime = new Date(entity.updated);
    await utimes(filePath, updatedTime, updatedTime);
  }

  /** Replace a markdown entity's file with its own text, edited. */
  async writeEntityText(entity: BaseEntity, text: string): Promise<void> {
    const filePath = await this.resolveEntityFilePath(entity);
    await this.writeOwnFile(filePath, text);
    const updatedTime = new Date(entity.updated);
    await utimes(filePath, updatedTime, updatedTime);
  }

  /** Write an image's data URL as the text of its markdown file. */
  /** A stored asset as the data URL a markdown image file holds. */
  private async assetDataUrl(
    entity: BaseEntity,
    ref: AssetRef,
  ): Promise<string> {
    const bytes = await readAssetBytes(this.entityService, ref);
    const recorded = entity.metadata["mediaType"];
    const format = entity.metadata["format"];
    const subtype = typeof format === "string" ? format : "png";
    const mediaType =
      typeof recorded === "string"
        ? recorded
        : `image/${subtype === "jpg" ? "jpeg" : subtype}`;
    return `data:${mediaType};base64,${bytes.toString("base64")}`;
  }

  private async writeImageMarkdown(
    entity: BaseEntity,
    filePath: string,
  ): Promise<void> {
    const assetRef = assetRefSchema.safeParse(entity.content);
    const current = (await pathExists(filePath))
      ? await readFile(filePath, "utf-8")
      : undefined;
    if (assetRef.success) {
      // The file is its bytes: one that decodes to the stored asset is left
      // byte for byte, however its data URL is wrapped.
      if (
        current !== undefined &&
        dataUrlDigest(current) === getAssetDigest(assetRef.data)
      ) {
        return;
      }
    } else if (current === entity.content) {
      return;
    }
    const text = assetRef.success
      ? await this.assetDataUrl(entity, assetRef.data)
      : entity.content;
    await this.ensureEntityDirectory(filePath);
    await this.writeOwnFile(filePath, text);
    const updatedTime = new Date(entity.updated);
    await utimes(filePath, updatedTime, updatedTime);
  }

  private async ensureEntityDirectory(filePath: string): Promise<void> {
    await refuseLinks(this.syncPath, filePath);
    await mkdir(dirname(filePath), { recursive: true });
  }

  /**
   * Persist document metadata that does not survive in the PDF bytes
   * (filename, page count, dedup key, source provenance) in a sidecar JSON
   * file. `mimeType` and `sizeBytes` are omitted: the extension implies
   * the one and the file's bytes are the other.
   */
  private async writeDocumentSidecar(
    entity: BaseEntity,
    pdfPath: string,
  ): Promise<void> {
    const metadata = entity.metadata;
    const persistable: Record<string, unknown> = {};
    // Like Markdown frontmatter, who may read the record travels with it.
    if (entity.visibility !== "public") {
      persistable["visibility"] = entity.visibility;
      if (entity.groups?.length) persistable["groups"] = entity.groups;
    }
    if (entity.fromBrains?.length)
      persistable["fromBrains"] = entity.fromBrains;
    for (const [key, value] of Object.entries(metadata)) {
      if (
        key === "fromBrains" ||
        key === "mimeType" ||
        key === "sizeBytes" ||
        key === "visibility" ||
        key === "groups"
      )
        continue;
      if (value === undefined) continue;
      persistable[key] = value;
    }

    const sidecarPath = getDocumentSidecarPath(pdfPath);
    await refuseLinks(this.syncPath, sidecarPath);
    const serialized = `${JSON.stringify(persistable, null, 2)}\n`;

    if (await pathExists(sidecarPath)) {
      const existing = await readFile(sidecarPath, "utf-8");
      if (existing === serialized) {
        return;
      }
    }

    await this.ensureEntityDirectory(sidecarPath);
    await this.writeOwnFile(sidecarPath, serialized);
  }

  getFilePath(
    entityId: string,
    entityType: string,
    extension: string = ".md",
  ): string {
    return buildEntityFilePath(
      this.syncPath,
      entityId,
      entityType,
      extension,
      this.containment(),
    );
  }

  getEntityFilePath(entity: BaseEntity): string {
    return this.getFilePath(
      entity.id,
      entity.entityType,
      this.entityFileExtension(entity),
    );
  }

  /** The extension an entity's file takes in the form the store writes. */
  private entityFileExtension(entity: BaseEntity): string {
    return getEntityFileExtension(
      entity,
      this.entityService.fileExtension(entity.entityType),
    );
  }

  /**
   * The paths an entity's file may have, the one its content names first.
   * An image may also be a markdown file holding its data URL, whatever the
   * format its bytes say.
   */
  getEntityFileCandidates(entity: BaseEntity): string[] {
    const filePath = this.getEntityFilePath(entity);
    // A YAML type's file may still be in the other form's extension.
    if (this.isYamlType(entity.entityType)) {
      const other = filePath.endsWith(".yaml") ? ".md" : ".yaml";
      return [filePath, this.getFilePath(entity.id, entity.entityType, other)];
    }
    if (entity.entityType !== "image") return [filePath];
    const markdownPath = this.getFilePath(entity.id, entity.entityType, ".md");
    return filePath === markdownPath ? [filePath] : [filePath, markdownPath];
  }

  /** The entity's file: the first candidate on disk, else the one its content names. */
  async resolveEntityFilePath(entity: BaseEntity): Promise<string> {
    const candidates = this.getEntityFileCandidates(entity);
    const present = await Promise.all(
      candidates.map((path) => this.fileExists(path)),
    );
    return (
      candidates.find((_, index) => present[index]) ??
      this.getEntityFilePath(entity)
    );
  }

  getEntityWritePaths(entity: BaseEntity): string[] {
    const filePath = this.getEntityFilePath(entity);
    return entity.entityType === "document"
      ? [filePath, getDocumentSidecarPath(filePath)]
      : [filePath];
  }

  getEntityDeletePaths(entityType: string, entityId: string): string[] {
    if (entityType === "document") {
      // A document's file is in one format; either may be on disk.
      return DOCUMENT_EXTENSIONS.flatMap((extension) => {
        const filePath = this.getFilePath(entityId, entityType, extension);
        return [filePath, getDocumentSidecarPath(filePath)];
      });
    }
    const extensions =
      entityType === "image"
        ? [...IMAGE_EXTENSIONS, ".md"]
        : this.isYamlType(entityType)
          ? [".md", ".yaml"]
          : [".md"];
    return extensions.map((extension) =>
      this.getFilePath(entityId, entityType, extension),
    );
  }

  async deleteEntityFiles(entityType: string, entityId: string): Promise<void> {
    this.assertPlacement(
      entityType,
      entityId,
      entityType === "document"
        ? ".pdf"
        : entityType === "image"
          ? (IMAGE_EXTENSIONS[0] ?? ".md")
          : ".md",
    );
    await Promise.all(
      this.getEntityDeletePaths(entityType, entityId).map((filePath) =>
        this.removeOwnFile(filePath),
      ),
    );
  }

  async getAllMarkdownFiles(): Promise<string[]> {
    return findMarkdownFiles(this.syncPath, this.entityService);
  }

  /**
   * Get all syncable files in sync directory (markdown + binary media files)
   */
  async getAllSyncFiles(): Promise<string[]> {
    return findSyncFiles(this.syncPath, this.entityService);
  }

  /**
   * What an import of everything looks at: every syncable file, and the links
   * that stand where one could be, for the import to refuse by name.
   */
  async getImportPaths(): Promise<string[]> {
    return [
      ...(await this.getAllSyncFiles()),
      ...(await findLinks(this.syncPath, this.entityService)),
    ];
  }

  /** Whether a path is a type's whole folder: listed only where it is a link. */
  isTypeFolder(filePath: string): boolean {
    return this.entityService.hasEntityType(
      toSyncRelativePath(this.syncPath, filePath),
    );
  }

  /**
   * Ensure directory structure exists
   */
  async ensureDirectoryStructure(entityTypes: string[]): Promise<void> {
    // A contained type lives in its container's folder, not one of its own.
    const containment = this.containment();
    await ensureSyncDirectoryStructure(
      this.syncPath,
      entityTypes.filter((type) => !containment.has(type)),
    );
  }

  /**
   * Check if entity should be updated based on content hash
   * Uses stored contentHash from existing entity for efficiency
   */
  shouldUpdateEntity(existing: BaseEntity, newEntity: RawEntity): boolean {
    // An image is its bytes: a file whose data URL decodes to the bytes the
    // row stores, as an asset or inline, is unchanged however it is wrapped.
    const assetBacked =
      this.entityService.getEntityTypeConfig(existing.entityType)
        .binaryStorage === "asset";
    const stored = assetBacked
      ? storedBytesDigest(existing.content)
      : undefined;
    if (stored !== undefined) {
      const file = dataUrlDigest(newEntity.content);
      return file === undefined || file !== stored;
    }
    const newHash = computeContentHash(newEntity.content);
    return existing.contentHash !== newHash;
  }

  /**
   * Gather file status information for directory sync status
   */
  async gatherFileStatus(): Promise<{
    files: DirectorySyncStatus["files"];
    stats: DirectorySyncStatus["stats"];
  }> {
    return gatherSyncFileStatus(
      this.syncPath,
      this.entityService,
      this.containment(),
    );
  }

  async syncDirectoryExists(): Promise<boolean> {
    return pathExists(this.syncPath);
  }

  /** Whether a file is at a path; a link there, or on the way, counts as one. */
  async fileExists(filePath: string): Promise<boolean> {
    return isPresent(this.syncPath, filePath);
  }

  /** Stop where a link is at a path or on the way to it. */
  async refuseLinks(filePath: string): Promise<void> {
    await refuseLinks(this.syncPath, filePath);
  }
}

/** An entity file's identity, size and timestamps. */
export interface EntityFileStat {
  fullPath: string;
  entityType: string;
  id: string;
  sizeBytes: number;
  created: Date;
  updated: Date;
}

const DATA_URL_PAYLOAD = /^data:[^;,]+;base64,([\s\S]*)$/;

/**
 * The SHA-256 of the bytes a base64 data URL holds, however its payload is
 * wrapped; undefined for anything else.
 */
function dataUrlDigest(content: string): string | undefined {
  const payload = DATA_URL_PAYLOAD.exec(content.trim())?.[1]?.replace(
    /\s/g,
    "",
  );
  return payload
    ? computeAssetDigest(Buffer.from(payload, "base64"))
    : undefined;
}

/** The digest of the bytes a row stores: its asset's, or its inline data URL's. */
export function storedBytesDigest(content: string): string | undefined {
  const ref = assetRefSchema.safeParse(content);
  return ref.success ? getAssetDigest(ref.data) : dataUrlDigest(content);
}

/**
 * Stream chunks into a hidden temporary file beside the target, then rename
 * it over the target: a failed stream or a crash never leaves a truncated
 * file for the next import to take as new bytes. The temporary file is the
 * one `writeFileAtomic` uses, so sync and the Git exclude both skip it.
 */
async function writeChunks(
  filePath: string,
  chunks: AsyncIterable<Uint8Array>,
): Promise<void> {
  const temporary = atomicWriteTempPath(filePath);
  try {
    const handle = await open(temporary, "w");
    try {
      for await (const chunk of chunks) await handle.write(chunk);
    } finally {
      await handle.close();
    }
    await rename(temporary, filePath);
  } catch (error) {
    // Best-effort cleanup: the write's own failure is the one to report.
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
}
