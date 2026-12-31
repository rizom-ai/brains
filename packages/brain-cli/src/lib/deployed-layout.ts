import { copyFile, readdir, rename, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import { matrixDevicesDir } from "@brains/matrix-server/device-paths";
import { sharedUploadScope } from "@brains/plugins";
import { homeserver, RecoveryError } from "./backup-manifest";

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

/** What a deploy or a restore keeps beside the homeserver's own files. */
const homeserverLeftovers =
  /^(backup|backup-media(\.new)?|db\.replaced-.*|\.started-config\.sha256|tuwunel\.toml\..*\.tmp)$/;

/**
 * Turn a private snapshot of a deployed brain's volume into the standard local
 * layout, which the backup and its restore know. Only renames within the
 * snapshot. The image, not the volume, holds the package files.
 */
export async function adoptDeployedLayout(
  root: string,
  runtime: string,
): Promise<void> {
  const { state, runtime: accounts, config } = deployedTrees;
  const uploads = sharedUploadScope.namespace;
  await refuseOthers(root, "", [
    ...Object.values(deployedTrees),
    "brain-data",
    "brain.yaml",
  ]);
  await refuseOthers(root, accounts, ["auth", uploads]);
  await adoptHomeserver(root);
  await Promise.all(
    [
      // Earlier copies of this same brain are no part of a new one.
      join(root, state, "backups"),
      // The brain's own Matrix devices: an old store gives out its one-time
      // keys a second time, and a device without one makes itself anew.
      matrixDevicesDir(join(root, state)),
    ].map((path) => rm(path, { recursive: true, force: true })),
  );
  await rename(join(root, state), join(root, "data"));
  await rename(join(root, accounts, "auth"), join(root, "data/auth"));
  // The backup leaves uploads out, and counts them where a local brain has them.
  if ((await readdir(join(root, accounts))).includes(uploads))
    await rename(join(root, accounts, uploads), join(root, "data", uploads));
  await Promise.all(
    [accounts, config].map((name) =>
      rm(join(root, name), { recursive: true, force: true }),
    ),
  );
  await Promise.all(
    ["package.json", "bun.lock"].map((name) =>
      copyFile(join(runtime, name), join(root, name)),
    ),
  );
}

/** The homeserver beside the brain, without the earlier copies of it. */
async function adoptHomeserver(root: string): Promise<void> {
  const from = join(root, deployedTrees.matrix);
  const names = await readdir(from).catch(() => []);
  await Promise.all(
    names
      .filter((name) => homeserverLeftovers.test(name))
      .map((name) => rm(join(from, name), { recursive: true })),
  );
  await refuseOthers(
    root,
    deployedTrees.matrix,
    [homeserver.config, homeserver.database].map((path) => basename(path)),
  );
  if (names.length > 0) await rename(from, join(root, homeserver.directory));
  else await rm(from, { recursive: true, force: true });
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
