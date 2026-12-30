import { existsSync, readFileSync } from "node:fs";
import { rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isJsonObject, parseJsonObject } from "./json";

const BACKUP_FILENAME = "package.json.publish-backup";

export interface PreparePublishManifestOptions {
  /**
   * Directory whose node_modules tree resolves workspace dependency
   * versions. Defaults to the package directory itself; pass the real
   * workspace package dir when preparing a copied package outside the
   * workspace.
   */
  resolveFrom?: string;
}

export interface RestorePublishManifestOptions {
  /** Do nothing when no backup exists. Useful for failure-safe workspace cleanup. */
  ifPresent?: boolean;
}

/** Which of its two shapes a package's package.json is in. */
type ManifestState =
  | { kind: "source"; source: string }
  /** The publishable shape; its source is in the backup. */
  | { kind: "prepared"; source: string };

const backupPathOf = (packageDir: string): string =>
  join(packageDir, BACKUP_FILENAME);

/**
 * Tells a prepared package.json from its source, and from one that changed
 * after a killed publish left its backup behind. The last is refused: neither
 * file is known to be the right one, so neither may replace the other.
 */
function manifestState(
  packageDir: string,
  resolveFrom: string = packageDir,
): ManifestState {
  const manifestPath = join(packageDir, "package.json");
  const backupPath = backupPathOf(packageDir);
  const current = readFileSync(manifestPath, "utf8");
  if (!existsSync(backupPath)) return { kind: "source", source: current };
  const source = readFileSync(backupPath, "utf8");
  if (current === source) return { kind: "source", source };
  if (current === createPublishManifestText(source, resolveFrom))
    return { kind: "prepared", source };
  throw new Error(
    `${backupPath} was left by a publish that was killed, and package.json has changed since. Neither file was touched. To keep package.json as it is, run: rm ${backupPath}. To go back to the backup, run: mv ${backupPath} ${manifestPath}`,
  );
}

/**
 * Rewrite a package manifest into its publishable shape, backing up
 * the original next to it:
 *
 * - `workspace:` dependency ranges become concrete versions (npm
 *   publish does not rewrite the workspace protocol),
 * - `publishPeerDependencies` becomes `peerDependencies` (the in-repo
 *   manifest omits peers that would create workspace cycles),
 * - `publishExports` replaces `exports` (the in-repo exports may add
 *   source conditions that must not ship),
 * - `devDependencies` are dropped.
 */
export async function preparePublishManifest(
  packageDir: string,
  options: PreparePublishManifestOptions = {},
): Promise<void> {
  const resolveFrom = options.resolveFrom ?? packageDir;
  const state = manifestState(packageDir, resolveFrom);
  if (state.kind === "prepared") return;
  const publishText = createPublishManifestText(state.source, resolveFrom);
  await writeFile(backupPathOf(packageDir), state.source);
  await writeFile(join(packageDir, "package.json"), publishText);
}

/**
 * The manifest a publish of this package would carry, computed without
 * touching the package directory.
 */
export async function publishManifestFor(
  packageDir: string,
  options: PreparePublishManifestOptions = {},
): Promise<Record<string, unknown>> {
  const originalText = readFileSync(join(packageDir, "package.json"), "utf8");
  const parsed: unknown = JSON.parse(
    createPublishManifestText(originalText, options.resolveFrom ?? packageDir),
  );
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`Publish manifest for ${packageDir} is not an object`);
  }
  return Object.fromEntries(Object.entries(parsed));
}

/**
 * The manifest a package's source declares: the backup while its publish
 * manifest is prepared, the manifest itself otherwise. Refuses a backup that
 * package.json has moved on from.
 */
export function readSourceManifestText(packageDir: string): string {
  return manifestState(packageDir).source;
}

/**
 * Puts the source manifest back and drops its backup. Refuses to overwrite a
 * package.json that is not the one the backup was prepared into.
 */
export async function restorePublishManifest(
  packageDir: string,
  options: RestorePublishManifestOptions = {},
): Promise<void> {
  const backupPath = backupPathOf(packageDir);
  if (!existsSync(backupPath)) {
    if (options.ifPresent) {
      return;
    }
    throw new Error(
      `No publish manifest backup found at ${backupPath}; nothing to restore`,
    );
  }
  if (manifestState(packageDir).kind === "source") {
    await rm(backupPath);
    return;
  }
  await rename(backupPath, join(packageDir, "package.json"));
}

function createPublishManifestText(
  originalText: string,
  resolveFrom: string,
): string {
  const manifest = parseJsonObject(originalText, "package.json");

  delete manifest["devDependencies"];

  if (manifest["publishPeerDependencies"] !== undefined) {
    manifest["peerDependencies"] = manifest["publishPeerDependencies"];
    delete manifest["publishPeerDependencies"];
  }

  if (manifest["publishExports"] !== undefined) {
    manifest["exports"] = manifest["publishExports"];
    delete manifest["publishExports"];
  }

  for (const field of [
    "dependencies",
    "peerDependencies",
    "optionalDependencies",
  ]) {
    const deps = manifest[field];
    if (!isJsonObject(deps)) {
      continue;
    }
    for (const [name, range] of Object.entries(deps)) {
      if (typeof range !== "string" || !range.startsWith("workspace:")) {
        continue;
      }
      deps[name] = resolveWorkspaceRange(name, range, resolveFrom);
    }
  }

  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function resolveWorkspaceRange(
  name: string,
  range: string,
  resolveFrom: string,
): string {
  const version = resolveFromDirectory(name, resolveFrom, resolveFrom);
  const modifier = range.slice("workspace:".length);
  if (modifier === "^" || modifier === "~") {
    return `${modifier}${version}`;
  }
  if (modifier === "*" || modifier === "") {
    return version;
  }
  return modifier;
}

/** Walks one directory up per step, the way Node resolves `node_modules`. */
function resolveFromDirectory(
  name: string,
  dir: string,
  resolveFrom: string,
): string {
  const candidate = join(dir, "node_modules", name, "package.json");
  if (existsSync(candidate)) {
    const version = parseJsonObject(readFileSync(candidate, "utf8"), candidate)[
      "version"
    ];
    if (typeof version !== "string") {
      throw new Error(`Workspace dependency ${name} has no version`);
    }
    return version;
  }
  const parent = dirname(dir);
  if (parent === dir) {
    throw new Error(
      `Could not resolve workspace dependency version for ${name} from ${resolveFrom}`,
    );
  }
  return resolveFromDirectory(name, parent, resolveFrom);
}
