import { copyFile, readdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { sharedUploadScope } from "@brains/plugins";
import { RecoveryError } from "./backup-manifest";

/** The volume directories the deploy configuration mounts into the container. */
export const deployedTrees = {
  /** `/data`: every database but auth. */
  state: "brain-state",
  /** `/app/data`: auth, and uploads once there has been one. */
  runtime: "brain-runtime",
  /** `/config`: the browser's own files, nothing of the brain's. */
  config: "brain-config",
  /** `/app/matrix`: created by its mount, and empty without a homeserver. */
  matrix: "brain-matrix",
} as const;

/**
 * Turn a private snapshot of a deployed brain's volume into the standard local
 * layout, which the backup and its restore know. Only renames within the
 * snapshot. The image, not the volume, holds the package files.
 */
export async function adoptDeployedLayout(
  root: string,
  runtime: string,
): Promise<void> {
  const { state, runtime: accounts, config, matrix } = deployedTrees;
  const uploads = sharedUploadScope.namespace;
  await refuseOthers(root, "", [
    ...Object.values(deployedTrees),
    "brain-data",
    "brain.yaml",
  ]);
  await refuseOthers(root, accounts, ["auth", uploads]);
  await refuseOthers(root, matrix, []);
  // Earlier copies of this same brain are no part of a new one.
  await rm(join(root, state, "backups"), { recursive: true, force: true });
  await rename(join(root, state), join(root, "data"));
  await rename(join(root, accounts, "auth"), join(root, "data/auth"));
  // The backup leaves uploads out, and counts them where a local brain has them.
  if ((await readdir(join(root, accounts))).includes(uploads))
    await rename(join(root, accounts, uploads), join(root, "data", uploads));
  await Promise.all(
    [accounts, config, matrix].map((name) =>
      rm(join(root, name), { recursive: true, force: true }),
    ),
  );
  await Promise.all(
    ["package.json", "bun.lock"].map((name) =>
      copyFile(join(runtime, name), join(root, name)),
    ),
  );
}

async function refuseOthers(
  root: string,
  directory: string,
  known: readonly string[],
): Promise<void> {
  const names = await readdir(join(root, directory)).catch(() => []);
  const other = names.find((name) => !known.includes(name));
  if (other !== undefined)
    throw new RecoveryError(`Unsupported storage: ${join(directory, other)}.`);
}
