import { compareWithBase, type SyncConflicts } from "./sync-base";
import {
  base64AssetSource,
  type ServiceEntityMirrorClient,
  type ContentVisibility,
  type StagedAsset,
} from "@brains/sdk/internal/service-runtime";
import { withKeptHereConsent } from "@brains/sdk/internal/kept-here-consent";
import {
  type BaseEntity,
  EntityWriteConflictError,
  extractFromBrainsFromMarkdown,
  extractGroupsFromMarkdown,
  sameBrains,
  sameGroups,
  startingVisibility,
} from "@brains/sdk/internal/entity-runtime";
import type { Logger } from "@brains/utils/logger";
import { getErrorMessage } from "@brains/utils/error";
import { computeContentHash } from "@brains/utils/hash";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import { createHash } from "node:crypto";
import {
  base64ImageReader,
  describeImage,
  isLegacyPendingImageBytes,
} from "@brains/image";
import type { ImportResult, RawEntity } from "../types";
import { documentSidecarHash } from "./document-file-utils";
import { refusedFileText } from "./quarantine";
import { resolveInSyncPath } from "./path-utils";
import {
  recordedStatus,
  recordImportIssue,
  recordLegacyPlaceholderSkip,
  recordSkippedImport,
} from "./import-result";
import { isRecord } from "@brains/utils/is-record";

export interface ImportPersistenceDeps {
  entityService: Pick<
    ServiceEntityMirrorClient,
    | "serializeEntity"
    | "unknownFrontmatterKeys"
    | "unkeptFrontmatterKeys"
    | "unkeptText"
    | "upsertEntity"
    | "getEntityTypeConfig"
    | "stageAsset"
    | "discardStagedAsset"
  >;
  maxAssetImportBytes: number;
  logger: Logger;
  /** Bases and conflicts; without them a differing file always wins. */
  conflicts?: SyncConflicts | undefined;
  /** Write an entity's file as export does, where a file must not win. */
  restoreEntityFile?: ((entity: BaseEntity) => Promise<void>) | undefined;
  quarantine: {
    isValidationError(error: unknown): boolean;
    quarantineInvalidFile(
      filePath: string,
      error: unknown,
      result: ImportResult,
      resolveFilePath: (filePath: string) => string,
    ): Promise<void>;
    markAsRecoveredIfNeeded(filePath: string): Promise<void>;
  };
  imageJobQueue: { syncPath: string };
}

interface ResolvedVisibility {
  visibility: ContentVisibility;
  /**
   * Set when the file declared nothing and the entity's stored form would: it
   * is on a non-public tier, or public where a new one of its type is not.
   */
  undeclared?: ContentVisibility;
}

/**
 * A file that declares no visibility carries no opinion about it, so an
 * existing entity keeps its stored tier. Only an explicit frontmatter value
 * moves an entity between tiers; without this, any file exported as public
 * (which omits the key) would silently publish a restricted entity on the
 * next import. An entity not there yet starts where its type does.
 */
function resolveImportVisibility(
  deps: ImportPersistenceDeps,
  entityType: string,
  parsedEntity: Partial<BaseEntity>,
  existing: BaseEntity | null,
): ResolvedVisibility {
  if (parsedEntity.visibility) {
    return { visibility: parsedEntity.visibility };
  }

  const starts = startingVisibility(entityType, deps.entityService);
  const visibility = existing?.visibility ?? starts;
  return visibility === "public" && starts === "public"
    ? { visibility }
    : { visibility, undeclared: visibility };
}

/**
 * A public record belongs to no group, and a file that names one is invalid
 * as an unknown visibility is: read as public, it would open to everyone
 * what was meant for a few.
 */
export function assertNotPublicForGroups(
  groups: readonly string[] | undefined,
  visibility: ContentVisibility,
): void {
  if (visibility !== "public" || !groups?.length) return;
  throw new z.ZodError([
    {
      code: "custom",
      path: ["groups"],
      message:
        "A public record is not kept for groups. Set visibility to restricted, or remove the groups.",
      input: groups,
    },
  ]);
}

/**
 * The people groups a file keeps its record for: what the file says, or the
 * stored ones when it says nothing, so an edit elsewhere never takes a
 * record from its group.
 */
function resolveImportGroups(
  rawEntity: RawEntity,
  parsedEntity: Partial<BaseEntity>,
  existing: BaseEntity | null,
  visibility: ContentVisibility,
): { groups: string[]; retained: boolean } {
  const declared =
    parsedEntity.groups ?? extractGroupsFromMarkdown(rawEntity.content);
  assertNotPublicForGroups(declared, visibility);
  if (declared) return { groups: declared, retained: false };
  const stored = visibility === "public" ? [] : (existing?.groups ?? []);
  return { groups: stored, retained: stored.length > 0 };
}

/**
 * The brains a file says its entry was written from. The file is all there
 * is to say of it: one that no longer names a brain is its owner clearing
 * it, as whoever can write to the content decides what the entry holds. A
 * file with no place to say it, such as an image, keeps the stored ones.
 */
function resolveImportFromBrains(
  deps: ImportPersistenceDeps,
  rawEntity: RawEntity,
  parsedEntity: Partial<BaseEntity>,
  existing: BaseEntity | null,
): string[] {
  if (parsedEntity.fromBrains) return parsedEntity.fromBrains;
  return deps.entityService.getEntityTypeConfig(rawEntity.entityType)
    .binaryStorage === "asset"
    ? (existing?.fromBrains ?? [])
    : extractFromBrainsFromMarkdown(rawEntity.content);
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
function dropsFrontmatterFields(file: string, stored: string): boolean {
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

export async function persistImportEntity(
  deps: ImportPersistenceDeps,
  rawEntity: RawEntity,
  parsedEntity: Partial<BaseEntity>,
  filePath: string,
  result: ImportResult,
  snapshot: Awaited<
    ReturnType<ServiceEntityMirrorClient["getEntityWriteSnapshot"]>
  >,
  /** Bytes already staged from the file; otherwise inline content is staged here. */
  staged?: StagedAsset,
  /**
   * What a binary file is. An image is settled against its base as text is,
   * but one that loses is not kept: the brain's image stands. A document's
   * sidecar is settled before this, and its bytes win; one whose sidecar did
   * not stand is written back.
   */
  binary: { file?: "image" | "document"; writeBack?: boolean } = {},
): Promise<void> {
  const imageFile = binary.file === "image";
  const documentFile = binary.file === "document";
  // Staged bytes no upsert takes are discarded on every other way out.
  let unpublished = staged;
  try {
    const existing = snapshot?.entity ?? null;

    // Spread parsedEntity first so type-specific fields (e.g., title, status
    // for decks) are preserved, then override with canonical BaseEntity fields.
    // rawEntity.metadata wins last because it carries fields the adapter
    // cannot recover from content alone (e.g., document sidecar metadata).
    const sidecarMetadata = rawEntity.metadata ?? {};
    const adapterMetadata = parsedEntity.metadata ?? {};
    const { visibility, undeclared } = resolveImportVisibility(
      deps,
      rawEntity.entityType,
      parsedEntity,
      existing,
    );
    // The file does not say who reads the entity, and it is not simply
    // everyone: the stored tier wins, or the one its type starts at. The
    // import is an ordinary write, so auto-sync rewrites the file with the
    // value; surface it too, rather than letting an edit vanish silently.
    if (undeclared) {
      deps.logger.debug(
        "Imported file declared no visibility; kept the entity's own",
        {
          path: filePath,
          entityType: rawEntity.entityType,
          id: rawEntity.id,
          visibility: undeclared,
        },
      );
    }
    const { groups, retained: retainedGroups } = resolveImportGroups(
      rawEntity,
      parsedEntity,
      existing,
      visibility,
    );
    const inline: BaseEntity = {
      ...parsedEntity,
      id: parsedEntity.id ?? rawEntity.id,
      entityType: parsedEntity.entityType ?? rawEntity.entityType,
      // The file itself, written as the whole document it is (the upsert
      // below says so): a declared type decodes it into its body, and the
      // store keeps the frontmatter the type does not write only from it.
      content: rawEntity.content,
      visibility,
      groups,
      fromBrains: resolveImportFromBrains(
        deps,
        rawEntity,
        parsedEntity,
        existing,
      ),
      metadata: { ...adapterMetadata, ...sidecarMetadata },
      created: existing?.created ?? rawEntity.created.toISOString(),
      updated: rawEntity.updated.toISOString(),
      contentHash: "",
    };
    const staging = staged
      ? { entity: inline, stagedAsset: staged }
      : await stageAssetContent(deps, inline, existing);
    if ("placeholder" in staging) {
      recordLegacyPlaceholderSkip(result, filePath);
      return;
    }
    const { entity, stagedAsset } = staging;
    unpublished = stagedAsset;
    // Store canonical hash so auto-sync writes don't trigger a re-import:
    // after auto-sync writes serializeEntity(entity) to disk, the file hash
    // matches this hash and shouldUpdateEntity returns false.
    const stored = deps.entityService.serializeEntity(entity);
    entity.contentHash = computeContentHash(stored);
    /** The hash its base records of the file itself; see `SyncBaseStore`. */
    const fileHash = (agreed: BaseEntity): string | undefined =>
      documentFile
        ? documentSidecarHash(agreed)
        : staged || stagedAsset
          ? undefined
          : computeContentHash(rawEntity.content);
    // A key the type does not name is kept as written; its author is told.
    const unknownKeys = deps.entityService.unknownFrontmatterKeys(
      rawEntity.content,
      rawEntity.entityType,
    );
    if (unknownKeys.length > 0) {
      deps.logger.warn(
        "Imported file holds frontmatter keys its type does not name; kept as written",
        { path: filePath, keys: unknownKeys },
      );
    }
    // What a person wrote and the brain does not hold stays in their file:
    // it is never written back without it, and its author is told.
    const unkeptKeys = deps.entityService.unkeptFrontmatterKeys(
      rawEntity.content,
      stored,
      rawEntity.entityType,
    );
    if (unkeptKeys.length > 0)
      recordImportIssue(
        result,
        filePath,
        `The brain does not keep what this file says under ${unkeptKeys.join(", ")}. The file is left as written.`,
      );
    // So does text under the header that the type has no place for. What the
    // brain holds is then the document without it, and a file that differs.
    const unkeptText = deps.entityService.unkeptText(
      rawEntity.content,
      stored,
      rawEntity.entityType,
    );
    if (unkeptText.length > 0) {
      entity.content = stored;
      // A comment, or a title above the text, is its author's own and no
      // problem to tell them of. It stays in the file all the same.
      const missed = deps.entityService.unkeptText(
        rawEntity.content,
        stored,
        rawEntity.entityType,
        { withoutAsides: true },
      );
      if (missed.length > 0)
        recordImportIssue(
          result,
          filePath,
          `The brain does not hold all of this file's text. The file is left as written. ${missed.join(" ")}`,
        );
    }
    // The brain keeps none of a field the type has retired or now states
    // elsewhere. Such a file is written back in its stored form, so it stops
    // showing what the brain no longer holds.
    // Write back an undeclared audience or group only when the file can
    // retain all the fields its author supplied.
    const writeBack =
      binary.writeBack === true ||
      (unkeptKeys.length === 0 &&
        unkeptText.length === 0 &&
        (undeclared !== undefined ||
          retainedGroups ||
          dropsFrontmatterFields(rawEntity.content, stored)));

    if (
      entity.entityType !== rawEntity.entityType ||
      entity.id !== rawEntity.id
    )
      throw new Error(
        "Directory import adapter changed the admitted destination",
      );

    // A file that is not in canonical form (a missing final newline, say)
    // hashes differently from the stored row on every sync, yet parses to
    // exactly what is stored. Writing it again would only move `updated`
    // and queue derived work, so leave it. A row a release stored in an
    // earlier form holds the same record under another hash: it is the same
    // record when it serializes now to what the file does, and the quiet
    // rewrite on start brings the row to that form.
    if (
      !writeBack &&
      existing &&
      (existing.contentHash === entity.contentHash ||
        (deps.entityService.getEntityTypeConfig(entity.entityType)
          .binaryStorage === undefined &&
          computeContentHash(deps.entityService.serializeEntity(existing)) ===
            entity.contentHash)) &&
      existing.visibility === entity.visibility &&
      sameGroups(existing.groups, entity.groups) &&
      sameBrains(existing.fromBrains, entity.fromBrains) &&
      Bun.deepEquals(existing.metadata, entity.metadata)
    ) {
      // The two agree: that is their base, whatever was recorded before.
      await deps.conflicts?.base.set(
        entity.entityType,
        entity.id,
        existing.contentHash,
        fileHash(existing),
      );
      recordSkippedImport(result);
      return;
    }
    // A file that differs from its entity is an edit only against the
    // version the two last agreed on. Text and images are settled that
    // way; any other binary file keeps winning.
    if (
      existing &&
      deps.conflicts &&
      (imageFile || (!documentFile && !staged && !stagedAsset))
    ) {
      const settled = await settleAgainstBase(
        deps,
        deps.conflicts,
        {
          rawEntity,
          entity,
          existing,
          filePath,
          imageFile,
          holdsMore: unkeptText.length > 0,
        },
        result,
      );
      if (settled) return;
    }
    const options = {
      persistenceOrigin: writeBack
        ? ("ordinary" as const)
        : ("directory-sync" as const),
      // An offline replacement can look like an edit at the same path. Even
      // a file we must write back is an import, not proof of continuity.
      ...(existing &&
        (existing.contentHash !== entity.contentHash ||
          !Bun.deepEquals(existing.metadata, entity.metadata)) && {
          replaceInstance: true,
        }),
      conditionalWrite: { expectedRevision: snapshot?.revision ?? null },
      // A file is a whole document: its header is the entity's fields.
      contentForm: "document" as const,
      statesFromBrains: true,
      // And the durable record of every field, those its type guards
      // included: a brain restored from its files keeps who carries what.
      guardedFields: "all" as const,
    };
    // The upsert publishes the staged bytes or discards them itself.
    unpublished = undefined;
    const upsertResult = await deps.entityService.upsertEntity({
      entity,
      ...(stagedAsset && { stagedAsset }),
      // Whoever writes the file decides who reads the entry: brains it names
      // take a public one off the site, as leaving them out lets it go again.
      options: withKeptHereConsent(entity, entity.fromBrains ?? [], options),
    });
    result.imported++;
    result.jobIds.push(upsertResult.jobId);
    deps.logger.debug("Imported entity from directory", {
      path: filePath,
      entityType: rawEntity.entityType,
      id: rawEntity.id,
      jobId: upsertResult.jobId,
    });

    // A file written back differs from the one read; export records it.
    await deps.conflicts?.base.set(
      entity.entityType,
      entity.id,
      entity.contentHash,
      writeBack ? undefined : fileHash(entity),
    );
    await deps.quarantine.markAsRecoveredIfNeeded(filePath);
  } catch (error) {
    if (error instanceof EntityWriteConflictError) {
      result.skipped++;
      recordImportIssue(
        result,
        filePath,
        "Skipped stale import: entity changed while reading the file.",
      );
      return;
    }
    if (deps.quarantine.isValidationError(error)) {
      await deps.quarantine.quarantineInvalidFile(
        filePath,
        error,
        result,
        (fp) => resolveInSyncPath(deps.imageJobQueue.syncPath, fp),
      );
      return;
    }

    result.failed++;
    result.errors.push({
      path: filePath,
      error:
        refusedFileText(error) ??
        (error instanceof Error
          ? `Transient error (file not quarantined): ${error.message}`
          : String(error)),
    });
    deps.logger.warn(
      "Failed to import entity (transient error, not quarantined)",
      {
        path: filePath,
        entityType: rawEntity.entityType,
        id: rawEntity.id,
        error: getErrorMessage(error),
      },
    );
  } finally {
    if (unpublished) {
      // Best effort: the startup sweep reclaims an upload this misses.
      await deps.entityService
        .discardStagedAsset(unpublished)
        .catch(() => undefined);
    }
  }
}

/**
 * Decide a differing file against the version it last agreed with its
 * entity on. True when the file must not be imported: it is stale, or both
 * changed and its text is now a conflict. Either way the entity stands, and
 * its file is written back so the two agree again.
 */
async function settleAgainstBase(
  deps: ImportPersistenceDeps,
  conflicts: SyncConflicts,
  edit: {
    rawEntity: RawEntity;
    entity: BaseEntity;
    existing: BaseEntity;
    filePath: string;
    imageFile: boolean;
    /** The file holds text the brain never took from it. */
    holdsMore: boolean;
  },
  result: ImportResult,
): Promise<boolean> {
  const { rawEntity, entity, existing, filePath, imageFile, holdsMore } = edit;
  const base = await conflicts.base.get(existing.entityType, existing.id);
  const compared = compareWithBase({
    base,
    fileHash: entity.contentHash,
    entityHash: existing.contentHash,
  });
  if (compared === "import") return false;
  // A stale file is replaced only when the brain holds all it says.
  const verdict = holdsMore ? "conflict" : compared;

  if (verdict === "conflict" && imageFile) {
    // A losing image is not kept for the Inbox: the brain's newer image
    // stands, and the file takes it.
    await deps.restoreEntityFile?.(existing);
    await conflicts.base.set(
      existing.entityType,
      existing.id,
      existing.contentHash,
    );
    recordSkippedImport(result);
    recordImportIssue(
      result,
      filePath,
      "Not imported: the image changed in the brain too. The file now holds the brain's image.",
    );
    return true;
  }
  if (verdict === "conflict") {
    const held = await conflicts.record({
      entityType: existing.entityType,
      entityId: existing.id,
      origin: "file",
      ...(base ? { base } : {}),
      current: existing.contentHash,
      text: rawEntity.content,
      targetVisibility: existing.visibility,
      ...(entity.visibility !== existing.visibility
        ? { declaredVisibility: entity.visibility }
        : {}),
    });
    if (!held) {
      // The file is the edit's only copy: it stays as it is.
      recordSkippedImport(result);
      recordImportIssue(
        result,
        filePath,
        "Not imported: the entry changed in the brain too, and this file's edit could not be kept as a conflict. The file is left as it is.",
      );
      return true;
    }
  }
  await deps.restoreEntityFile?.(existing);
  await conflicts.base.set(
    existing.entityType,
    existing.id,
    existing.contentHash,
  );
  recordSkippedImport(result);
  // A stale file is the ordinary case of an export that had not run yet,
  // and nothing to report; a conflict is.
  if (verdict === "conflict") {
    recordImportIssue(
      result,
      filePath,
      "Not imported: the entry changed in the brain too. This file's edit is kept as a conflict in the Inbox, and the file now holds the brain's version.",
    );
  }
  return true;
}

const DATA_URL_PAYLOAD = /^data:[^;,]+;base64,([\s\S]*)$/;

/**
 * Asset-backed types store the file's bytes as a staged asset and keep only
 * the reference, with the facts a reader needs without loading bytes. A
 * markdown image file holds its data URL as text: it is decoded and staged
 * the same way. An image that is not a supported raster image stays as it
 * was stored before assets; any other asset-backed type's bytes are staged
 * as they are, up to its own limit when it keeps larger files. The old placeholder of an image awaiting its
 * bytes is never staged.
 */
async function stageAssetContent(
  deps: ImportPersistenceDeps,
  entity: BaseEntity,
  existing: BaseEntity | null,
): Promise<
  { entity: BaseEntity; stagedAsset?: StagedAsset } | { placeholder: true }
> {
  const typeConfig = deps.entityService.getEntityTypeConfig(entity.entityType);
  if (typeConfig.binaryStorage !== "asset") return { entity };
  // Text-form image files may wrap or end their payload with whitespace,
  // and a non-public one may declare its tier above it.
  const body = readMarkdownFrontmatter(entity.content).content.trim();
  const payload = DATA_URL_PAYLOAD.exec(body)?.[1]?.replace(/\s/g, "");
  if (!payload) return { entity };
  const described = await describeImage(base64ImageReader(payload));
  if (!described && entity.entityType === "image") return { entity };
  const status =
    recordedStatus(existing?.metadata) ?? recordedStatus(entity.metadata);
  if (
    status !== undefined &&
    isLegacyPendingImageBytes(payloadDigest(payload), status)
  ) {
    return { placeholder: true };
  }
  const stagedAsset = await deps.entityService.stageAsset(
    base64AssetSource(payload),
    {
      maxBytes: Math.max(
        deps.maxAssetImportBytes,
        typeConfig.assetMaxBytes ?? 0,
      ),
    },
  );
  return {
    stagedAsset,
    entity: {
      ...entity,
      content: stagedAsset.ref,
      metadata: {
        ...entity.metadata,
        ...described,
        sizeBytes: stagedAsset.sizeBytes,
      },
    },
  };
}

/** The SHA-256 of a base64 payload's bytes, decoded a slice at a time. */
function payloadDigest(payload: string): string {
  const hash = createHash("sha256");
  for (const slice of base64AssetSource(payload)) hash.update(slice);
  return hash.digest("hex");
}
