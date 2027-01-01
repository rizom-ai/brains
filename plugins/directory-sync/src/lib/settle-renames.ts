import { basename, extname } from "node:path";
import { CONFLICT_ENTITY_TYPE } from "@brains/contracts";
import { TRANSLATION_TYPE } from "@brains/entity-placement";
import {
  internalFullScope,
  type ServiceEntityMirrorClient,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { computeContentHash } from "@brains/utils/hash";
import type { Logger } from "@brains/utils/logger";
import type { FileRename } from "../types";
import { findOrphans, type CleanupPipelineDeps } from "./cleanup-pipeline";
import {
  getDocumentSidecarPath,
  isDocumentSidecarFile,
} from "./document-file-utils";
import { storedBytesDigest, type FileOperations } from "./file-operations";
import { fileDigest } from "./fs-utils";
import { toSyncRelativePath } from "./path-utils";
import type { SyncBaseStore } from "./sync-base";

export interface SettleRenamesDeps {
  syncPath: string;
  logger: Logger;
  entityService: Pick<
    ServiceEntityMirrorClient,
    "getEntityRaw" | "getEntityTypeConfig" | "renameEntity"
  >;
  fileOperations: Pick<
    FileOperations,
    | "fileExists"
    | "getAllSyncFiles"
    | "getEntityDeletePaths"
    | "getEntityFilePath"
    | "getFilePath"
    | "getPendingDeleteTarget"
    | "moveDocumentSidecar"
    | "moveEntityFile"
    | "readStoredText"
    | "refuseLinks"
  >;
  base: SyncBaseStore;
  /** Whether a type is kept out of the content repo: it has no files to move. */
  keptOutOfRepo(entityType: string): boolean;
}

/**
 * Give the entity of each renamed file its new id, so that everything kept
 * by id moves with it: a deletion and a new entity would drop it. Answers the
 * renames that were made. Any other stays what it is without this, a removed
 * file and a new one: a file that changed type, an id that is taken, or an
 * entity that cannot be renamed.
 *
 * An entry takes its language versions along. One whose own file was renamed
 * too goes first, as the rename it is.
 *
 * Only the id changes here. The file under its new name is imported as any
 * changed file is, against the version it last agreed with the entity on.
 */
export async function settleRenames(
  deps: SettleRenamesDeps,
  renames: readonly FileRename[],
): Promise<FileRename[]> {
  const settled: FileRename[] = [];
  const isVersion = ({ from }: FileRename): boolean =>
    deps.fileOperations.getPendingDeleteTarget(from)?.entityType ===
    TRANSLATION_TYPE;
  for (const rename of [
    ...renames.filter(isVersion),
    ...renames.filter((rename) => !isVersion(rename)),
  ]) {
    if (await settleRename(deps, rename)) settled.push(rename);
  }
  return settled;
}

async function settleRename(
  deps: SettleRenamesDeps,
  { from, to }: FileRename,
): Promise<boolean> {
  const { base, fileOperations, logger } = deps;
  // A document's sidecar goes where its file goes.
  if (isDocumentSidecarFile(from) || isDocumentSidecarFile(to)) return false;
  const old = fileOperations.getPendingDeleteTarget(from);
  const renamed = fileOperations.getPendingDeleteTarget(to);
  if (
    !old ||
    renamed?.entityType !== old.entityType ||
    renamed.entityId === old.entityId
  )
    return false;
  const { entityType, entityId: id } = old;
  const newId = renamed.entityId;
  if (entityType === CONFLICT_ENTITY_TYPE || deps.keptOutOfRepo(entityType))
    return false;
  if (!(await fileOperations.fileExists(renamed.filePath))) return false;
  if (await hasFileLeft(deps, entityType, id)) return false;
  const entity = await readEntity(deps, entityType, id);
  // The brain's own rename, exported and read back.
  if (!entity) return false;
  // Only what the file last held is known to have moved. A change the brain
  // has not exported belongs to the old id, whose file is written back.
  const hash = await base.get(entityType, id);
  if (hash !== entity.contentHash) return false;
  const fileBytes = await base.fileBytes(entityType, id);
  // A file renamed by itself leaves its sidecar behind. It goes first: read
  // without it, the file under its new name would say nothing of who may
  // read the document.
  const broughtSidecar =
    entityType === "document" &&
    (await fileOperations.moveDocumentSidecar(old.filePath, renamed.filePath));
  if (!(await renameEntity(deps, { entityType, id, newId, hash }))) {
    if (broughtSidecar)
      await fileOperations.moveDocumentSidecar(renamed.filePath, old.filePath);
    return false;
  }
  await base.set(entityType, newId, hash, fileBytes);
  await base.delete(entityType, id);
  await moveVersionFiles(deps, { entityType, id, newId });
  logger.info("Renamed an entity with its file", {
    entityType,
    from: id,
    to: newId,
  });
  return true;
}

/**
 * Put the files of an entry's language versions beside its own again: their
 * entities went with it, and a file left behind would be read as a version of
 * an entry that is gone. Where a file is in the way both stay, to be imported.
 */
async function moveVersionFiles(
  { base, entityService, fileOperations }: SettleRenamesDeps,
  { entityType, id, newId }: { entityType: string; id: string; newId: string },
): Promise<void> {
  if (entityService.getEntityTypeConfig(entityType).translatable !== true)
    return;
  const prefix = `${entityType}:${id}:`;
  for (const path of await fileOperations.getAllSyncFiles()) {
    const version = fileOperations.getPendingDeleteTarget(path);
    if (
      version?.entityType !== TRANSLATION_TYPE ||
      !version.entityId.startsWith(prefix)
    )
      continue;
    const language = version.entityId.slice(prefix.length);
    if (language.includes(":")) continue;
    const renamed = `${entityType}:${newId}:${language}`;
    const target = fileOperations.getFilePath(
      renamed,
      TRANSLATION_TYPE,
      extname(path),
    );
    if (await fileOperations.fileExists(target)) continue;
    if (!(await fileOperations.moveEntityFile(path, target))) continue;
    const hash = await base.get(TRANSLATION_TYPE, version.entityId);
    if (hash === undefined) continue;
    const fileBytes = await base.fileBytes(TRANSLATION_TYPE, version.entityId);
    await base.set(TRANSLATION_TYPE, renamed, hash, fileBytes);
    await base.delete(TRANSLATION_TYPE, version.entityId);
  }
}

/** Give an entity its new id, unless that is taken or the entity changed. */
async function renameEntity(
  { entityService, logger }: SettleRenamesDeps,
  {
    entityType,
    id,
    newId,
    hash,
  }: { entityType: string; id: string; newId: string; hash: string },
): Promise<boolean> {
  try {
    const result = await entityService.renameEntity({
      entityType,
      id,
      newId,
      options: {
        // The file holds this version already: there is nothing to export.
        persistenceOrigin: "directory-sync",
        expectedContentHash: hash,
      },
    });
    return result.renamed;
  } catch (error) {
    // The new id is taken, or the entity changed meanwhile. The removal and
    // the new file are then synced each for itself, as before.
    logger.info("A renamed file's entity could not be renamed with it", {
      entityType,
      from: id,
      to: newId,
      error: getErrorMessage(error),
    });
    return false;
  }
}

/**
 * Whether a file still holds the entity, or was set aside as unreadable. A
 * document's sidecar holds none without its file.
 */
async function hasFileLeft(
  deps: SettleRenamesDeps,
  entityType: string,
  id: string,
): Promise<boolean> {
  const paths = deps.fileOperations
    .getEntityDeletePaths(entityType, id)
    .filter((path) => !isDocumentSidecarFile(path));
  const present = await Promise.all(
    paths
      .flatMap((path) => [path, `${path}.invalid`])
      .map((path) => deps.fileOperations.fileExists(path)),
  );
  return present.includes(true);
}

function readEntity(
  deps: SettleRenamesDeps,
  entityType: string,
  id: string,
): Promise<BaseEntity | null> {
  return deps.entityService.getEntityRaw({
    entityType,
    id,
    visibilityScope: internalFullScope("rename an entity with its file"),
    source: true,
  });
}

/**
 * The files among `removed` and `added` that are one file under another
 * name: of the same type, and holding what the removed file last held.
 */
export async function matchRenames(
  deps: SettleRenamesDeps,
  removed: readonly string[],
  added: readonly string[],
): Promise<FileRename[]> {
  if (removed.length === 0 || added.length === 0) return [];
  const gone = await Promise.all(
    removed.map(async (path) => ({ path, held: await lastHeld(deps, path) })),
  );
  const taken = new Set<string>();
  const renames: FileRename[] = [];
  for (const to of added) {
    const holds = await heldNow(deps, to);
    if (holds === undefined) continue;
    const candidates = gone.filter(
      ({ path, held }) => !taken.has(path) && held.includes(holds),
    );
    // Of several files that held the same, the one that kept its name moved.
    const match =
      candidates.find(({ path }) => basename(path) === basename(to)) ??
      candidates[0];
    if (!match) continue;
    taken.add(match.path);
    renames.push({ from: match.path, to });
  }
  return renames;
}

const holding = (entityType: string, digest: string): string =>
  `${entityType}:${digest}`;

const keepsBytes = (deps: SettleRenamesDeps, entityType: string): boolean =>
  deps.entityService.getEntityTypeConfig(entityType).binaryStorage === "asset";

/** What a removed file held when it was last read or written. */
async function lastHeld(
  deps: SettleRenamesDeps,
  path: string,
): Promise<string[]> {
  const target = deps.fileOperations.getPendingDeleteTarget(path);
  if (!target) return [];
  const { entityType, entityId } = target;
  const digests = keepsBytes(deps, entityType)
    ? [
        storedBytesDigest(
          (await readEntity(deps, entityType, entityId))?.content ?? "",
        ),
      ]
    : [
        await deps.base.fileBytes(entityType, entityId),
        await deps.base.get(entityType, entityId),
      ];
  return digests.flatMap((digest) =>
    digest === undefined ? [] : [holding(entityType, digest)],
  );
}

/** What an added file holds; nothing for an empty one, which resembles any other. */
async function heldNow(
  deps: SettleRenamesDeps,
  path: string,
): Promise<string | undefined> {
  if (isDocumentSidecarFile(path)) return undefined;
  const target = deps.fileOperations.getPendingDeleteTarget(path);
  if (!target) return undefined;
  const { entityType, filePath } = target;
  try {
    await deps.fileOperations.refuseLinks(filePath);
    if (keepsBytes(deps, entityType))
      return holding(entityType, await fileDigest(filePath));
    const text = await deps.fileOperations.readStoredText(filePath);
    return text.trim() === ""
      ? undefined
      : holding(entityType, computeContentHash(text));
  } catch (error) {
    // Gone again or unreadable: the import says what it is.
    deps.logger.debug("Could not read an added file to tell a rename", {
      path,
      error: getErrorMessage(error),
    });
    return undefined;
  }
}

/**
 * The files of the directory that were renamed since sync last saw it: new
 * ones that hold what a file now missing last held.
 */
export async function findRenames(
  deps: SettleRenamesDeps,
  cleanup: CleanupPipelineDeps,
): Promise<FileRename[]> {
  const added: { path: string; entityType: string }[] = [];
  for (const path of await deps.fileOperations.getAllSyncFiles()) {
    const target = deps.fileOperations.getPendingDeleteTarget(path);
    if (!target) continue;
    const { entityType, entityId } = target;
    if ((await deps.base.get(entityType, entityId)) !== undefined) continue;
    if (await readEntity(deps, entityType, entityId)) continue;
    added.push({ path, entityType });
  }
  // Entities are only looked through for the types that have a new file.
  const entityTypes = new Set(added.map(({ entityType }) => entityType));
  const removed: string[] = [];
  for (const entityType of entityTypes) {
    if (deps.keptOutOfRepo(entityType)) continue;
    const orphans = await findOrphans(cleanup, entityType);
    removed.push(
      ...orphans.map(({ entity }) =>
        toSyncRelativePath(
          deps.syncPath,
          deps.fileOperations.getEntityFilePath(entity),
        ),
      ),
    );
  }
  return matchRenames(
    deps,
    removed,
    added.map(({ path }) => path),
  );
}

/** The paths of files, each with the sidecar a document has beside it. */
export function withSidecars(paths: readonly string[]): Set<string> {
  return new Set(paths.flatMap((path) => [path, getDocumentSidecarPath(path)]));
}
