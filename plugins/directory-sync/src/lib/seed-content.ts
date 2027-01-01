import { readdir, mkdir, copyFile, rename, rm, writeFile } from "fs/promises";
import { basename, dirname, join, resolve } from "path";
import { ATOMIC_WRITE_SUFFIX } from "@brains/utils/atomic-write";
import type { Logger } from "@brains/utils/logger";
import { moveFileWithoutReplacing } from "./atomic-write";
import { refuseLinks } from "./content-links";
import { pathExists } from "./fs-utils";
import type { IGitSync } from "../types";

/**
 * There from before the first seed file is copied until after the last. Named
 * as an in-flight write is, so neither the import nor Git takes it for content.
 */
const SEEDING_MARK = `.seed-content${ATOMIC_WRITE_SUFFIX}`;

/**
 * Check whether a brain-data directory is effectively empty.
 *
 * Returns false (not empty) when:
 * - The directory contains content files (excluding dotfiles / underscore dirs)
 * - The directory has git history already
 *
 * A repo with a configured remote but no commits yet is still considered empty
 * so seed content can bootstrap the first commit.
 */
export async function isBrainDataEmpty(
  brainDataPath: string,
  logger: Logger,
  gitSync?: Pick<IGitSync, "getStatus">,
): Promise<boolean> {
  if (!(await pathExists(brainDataPath))) {
    return true;
  }

  const files = await readdir(brainDataPath);
  const contentFiles = files.filter(
    (f) => !f.startsWith(".") && !f.startsWith("_"),
  );

  if (contentFiles.length > 0) {
    return false;
  }

  // Asked of the checkout owner rather than run here: a Git child in this
  // process against a managed checkout is exactly what the broker removes.
  // Without a configured remote there is no owner and no managed checkout, so
  // there is nothing to protect.
  if (gitSync) {
    const status = await gitSync.getStatus();
    if (status.isRepo && status.lastCommit !== undefined) {
      logger.debug(
        "Git repository with history detected - skipping seed content",
        {
          path: brainDataPath,
        },
      );
      return false;
    }
  }

  return true;
}

/** Copy the files that are not there yet. */
async function copyDirectory(
  src: string,
  dest: string,
  brainDataPath: string = dest,
): Promise<void> {
  const entries = await readdir(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = join(src, entry.name);
    const destPath = join(dest, entry.name);
    await refuseLinks(brainDataPath, destPath);

    if (entry.isDirectory()) {
      if (!(await pathExists(destPath))) {
        await mkdir(destPath, { recursive: true });
      }
      await copyDirectory(srcPath, destPath, brainDataPath);
    } else {
      await copyMissingFile(srcPath, destPath, brainDataPath);
    }
  }
}

/**
 * Copy one file beside its place and move it there whole, unless the place is
 * taken. A copy that stopped is made again under the same name.
 */
async function copyMissingFile(
  src: string,
  dest: string,
  brainDataPath: string,
): Promise<void> {
  const copy = join(
    dirname(dest),
    `.${basename(dest)}.seed${ATOMIC_WRITE_SUFFIX}`,
  );
  await refuseLinks(brainDataPath, copy);
  if (!(await pathExists(dest))) {
    await copyFile(src, copy);
    try {
      await moveFileWithoutReplacing(copy, dest);
    } catch (error) {
      // Some mounted folders have no hard links, which that move takes.
      if (await pathExists(dest)) throw error;
      await rename(copy, dest);
    }
  }
  await rm(copy, { force: true });
}

/**
 * Copy seed content into the brain-data directory if it is empty and
 * a seed-content directory exists. The directory can be a mount or a Git
 * checkout, which nothing can be renamed over, so a mark in it says that the
 * copy is not finished: the next start then copies what is still missing.
 *
 * When seedContentPath is provided (e.g. from a brain model package),
 * it is used directly. Otherwise falls back to `${CWD}/seed-content`.
 */
export async function copySeedContentIfNeeded(
  dataDir: string,
  logger: Logger,
  seedContentPath?: string,
  gitSync?: Pick<IGitSync, "getStatus">,
): Promise<void> {
  const brainDataPath = resolve(process.cwd(), dataDir);
  seedContentPath = seedContentPath
    ? resolve(seedContentPath)
    : resolve(process.cwd(), "seed-content");

  const mark = join(brainDataPath, SEEDING_MARK);
  const toSeed =
    (await pathExists(mark)) ||
    (await isBrainDataEmpty(brainDataPath, logger, gitSync));

  if (toSeed && (await pathExists(seedContentPath))) {
    logger.debug("Copying seed content to brain-data directory");
    await mkdir(brainDataPath, { recursive: true });
    await refuseLinks(brainDataPath, mark);
    await writeFile(mark, "");
    await copyDirectory(seedContentPath, brainDataPath);
    await rm(mark, { force: true });
    logger.debug("Seed content copied successfully");
  } else if (toSeed) {
    logger.debug(
      "No seed content directory found, starting with empty brain-data",
    );
  } else {
    logger.debug("brain-data directory not empty, skipping seed content");
  }
}
