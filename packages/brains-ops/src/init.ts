import { chmod, lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import packageJson from "../package.json";
import {
  installKamal,
  isGeneratedCopy,
  predeployBackupSkipCondition,
  predeployBackupSkipInput,
  renderDockerfile,
  renderKamalDeploy,
  REQUIRED_DEPLOY_MOUNTS,
  renderPreDeployHook,
  serverState,
  throughDeployLog,
} from "@brains/deploy-support";
import { isErrnoException, isNotFoundError } from "@brains/utils/predicates";
import { writeUsersTable } from "./render-users-table";
import { fileExists } from "./fs-paths";
import { z } from "@brains/utils/zod";

const starterFilePaths = [
  "pilot.yaml",
  "package.json",
  ".env.schema",
  ".gitignore",
  "cohorts/cohort-1.yaml",
  "users/alice.yaml",
  ".github/actions/varlock-env/action.yml",
  ".github/workflows/build.yml",
  ".github/workflows/deploy.yml",
  ".github/workflows/directory-sync-stress.yml",
  ".github/workflows/health-watchdog-smoke.yml",
  ".github/workflows/offboard.yml",
  ".github/workflows/offboard-backups.yml",
  ".github/workflows/provision.yml",
  ".github/workflows/reconcile.yml",
  ".github/workflows/upgrade.yml",
  "deploy/Dockerfile",
  "deploy/kamal/deploy.yml",
  "deploy/scripts/helpers.ts",
  "deploy/scripts/create-predeploy-backup.ts",
  "deploy/scripts/predeploy-backup-capture.ts",
  "deploy/scripts/predeploy-backup-remote-steps.ts",
  "deploy/scripts/predeploy-backup-report.ts",
  "deploy/scripts/prepare-brain-volume.ts",
  "deploy/scripts/move-brain-volume.ts",
  "deploy/scripts/place-restored-brain.ts",
  "deploy/scripts/cloudflare-api.ts",
  "deploy/scripts/deploy-log.ts",
  "deploy/scripts/hetzner-api.ts",
  "deploy/scripts/install-health-watchdog.ts",
  "deploy/scripts/install-nightly-backup.ts",
  "deploy/scripts/keep-brain-config.ts",
  "deploy/scripts/origin-firewall.ts",
  "deploy/scripts/provision-server.ts",
  "deploy/scripts/verify-host.ts",
  "deploy/scripts/verify-origin.ts",
  "deploy/scripts/pull-local-models.ts",
  "deploy/scripts/reload-homeserver.ts",
  "deploy/scripts/restore-homeserver.ts",
  "deploy/scripts/update-dns.ts",
  "deploy/scripts/write-ssh-key.ts",
  "deploy/scripts/decrypt-user-secrets.ts",
  "deploy/scripts/validate-secrets.ts",
  "deploy/scripts/write-kamal-secrets.ts",
  "deploy/scripts/resolve-user-config.ts",
  "deploy/scripts/resolve-missing-images.ts",
  "deploy/scripts/verify-runtime-image.ts",
  "deploy/scripts/resolve-deploy-handles.ts",
  "deploy/scripts/sync-content-repo.ts",
  ".kamal/hooks/pre-deploy",
  "docs/onboarding-checklist.md",
  "docs/canonical-crossover-record.md",
  "docs/operator-playbook.md",
  "docs/user-onboarding.md",
  "README.md",
] as const;

const executableStarterFilePaths = new Set<string>([".kamal/hooks/pre-deploy"]);

/**
 * Example/one-time content scaffolded for a brand-new repo only. An operator
 * who deletes these keeps them deleted — reruns (including `upgrade`) must
 * not resurrect them the way missing infrastructure files are restored.
 */
const firstRunOnlyStarterFilePaths = new Set<(typeof starterFilePaths)[number]>(
  [
    "cohorts/cohort-1.yaml",
    "users/alice.yaml",
    "docs/canonical-crossover-record.md",
  ],
);
/**
 * Files the operator is expected to change. A rerun never reports them as
 * kept: they are the repo's own configuration, not scaffold that drifted.
 * `package.json` is compared by its `packageManager` field instead.
 */
const operatorOwnedStarterFilePaths = new Set<
  (typeof starterFilePaths)[number]
>(["pilot.yaml", "package.json", ...firstRunOnlyStarterFilePaths]);

const templateRootDir = fileURLToPath(
  new URL("../templates/rover-pilot/", import.meta.url),
);

type StarterFilePath = (typeof starterFilePaths)[number];

/** The files a rerun upgrades, when they are a copy an earlier version generated. */
export const upgradedStarterFilePaths: readonly string[] =
  starterFilePaths.filter((path) => !operatorOwnedStarterFilePaths.has(path));

// The stock workflow has no mandatory snapshot receipt gate. A workflow
// consuming that output owns its backup contract, even if it also contains
// our old generated fingerprints. Protect the related scripts as a unit:
// checking inside writeStarterFileIfMissing would race the other writes.
export async function assertRefreshableScaffold(
  rootDir: string,
): Promise<void> {
  for (const name of ["deploy.yml", "deploy.yaml"]) {
    const workflow = join(rootDir, ".github/workflows", name);
    const entry = await lstat(workflow).catch((error: unknown) => {
      if (isNotFoundError(error)) return undefined;
      throw error;
    });
    if (!entry) continue;
    if (!entry.isFile())
      throw new Error(`Expected a regular file: ${workflow}`);
    if ((await readFile(workflow, "utf8")).includes("snapshot_id")) {
      throw new Error(
        "Deploy references an operator-owned snapshot receipt. Refusing in-place scaffold refresh. Generate a separate starter and review changes without removing the backup gate.",
      );
    }
  }
}

/** What a rerun left as the operator had it. */
export interface InitPilotRepoResult {
  /**
   * Scaffold files that differ from this version's and are not a known
   * earlier generated copy, so they may hold operator edits and were not
   * rewritten. Sorted repo-relative paths.
   */
  keptFiles: string[];
  /** Set when package.json's `packageManager` differs from the scaffold's. */
  packageManager?: { current: string | undefined; scaffold: string };
}

type StarterWriteOutcome = "written" | "current" | "kept";

export async function initPilotRepo(
  rootDir: string,
): Promise<InitPilotRepoResult> {
  await assertRefreshableScaffold(rootDir);
  await mkdir(rootDir, { recursive: true });

  const usersTablePath = join(rootDir, "views", "users.md");
  const usersTableExists = await fileExists(usersTablePath);
  const isExistingRepo = await fileExists(join(rootDir, "pilot.yaml"));

  // Skipped example files must not skip their directories: the users table
  // and cohort loading expect these to exist even on an example-free repo.
  await mkdir(join(rootDir, "users"), { recursive: true });
  await mkdir(join(rootDir, "cohorts"), { recursive: true });

  const templateWrites = starterFilePaths
    .filter(
      (relativePath) =>
        !(isExistingRepo && firstRunOnlyStarterFilePaths.has(relativePath)),
    )
    .map(async (relativePath) => {
      const targetPath = join(rootDir, relativePath);
      await mkdir(dirname(targetPath), { recursive: true });
      const outcome = await writeStarterFileIfMissing(relativePath, targetPath);
      return { relativePath, outcome };
    });

  const writes = await Promise.all(templateWrites);

  if (!usersTableExists) {
    await writeUsersTable(rootDir);
  }

  const keptFiles = writes
    .filter(
      ({ relativePath, outcome }) =>
        outcome === "kept" && !operatorOwnedStarterFilePaths.has(relativePath),
    )
    .map(({ relativePath }) => relativePath)
    .sort();
  const packageManager = await packageManagerDrift(rootDir);
  return { keptFiles, ...(packageManager ? { packageManager } : {}) };
}

const packageManagerSchema = z.looseObject({
  packageManager: z.string().optional(),
});

/** The repo's pinned package manager, when it is not what init writes. */
async function packageManagerDrift(
  rootDir: string,
): Promise<InitPilotRepoResult["packageManager"]> {
  const scaffoldManifest = packageManagerSchema.parse(
    JSON.parse(await renderStarterFile("package.json")),
  );
  const repoManifest = packageManagerSchema.parse(
    JSON.parse(await readFile(join(rootDir, "package.json"), "utf8")),
  );
  const scaffold = scaffoldManifest.packageManager;
  const current = repoManifest.packageManager;
  if (scaffold === undefined || current === scaffold) return undefined;
  return { current, scaffold };
}

async function writeStarterFileIfMissing(
  relativePath: StarterFilePath,
  targetPath: string,
): Promise<StarterWriteOutcome> {
  const content = await renderStarterFile(relativePath);
  try {
    await writeFile(targetPath, content, { flag: "wx" });
    if (executableStarterFilePaths.has(relativePath)) {
      await chmod(targetPath, 0o755);
    }
    return "written";
  } catch (err: unknown) {
    if (!(isErrnoException(err) && err.code === "EEXIST")) {
      throw err;
    }
  }

  const current = await readFile(targetPath, "utf8");
  if (current === content) {
    if (executableStarterFilePaths.has(relativePath)) {
      await chmod(targetPath, 0o755);
    }
    return "current";
  }

  if (!isGeneratedCopy(relativePath, current)) {
    // Operators tune rollout timings, accessories and secrets. Upgrade only
    // the generated header, never replace a customized SSH section.
    if (
      relativePath === "deploy/kamal/deploy.yml" &&
      !/^ssh:/m.test(current) &&
      REQUIRED_DEPLOY_MOUNTS.every((mount) => current.includes(mount))
    ) {
      const header = content.split("\nssh:\n")[0];
      const pinned = content.split("\nservers:\n")[0];
      if (header && pinned && current.startsWith(`${header}\nservers:\n`)) {
        await writeFile(targetPath, pinned + current.slice(header.length));
      }
    }
    return "kept";
  }

  await writeFile(targetPath, content);
  if (executableStarterFilePaths.has(relativePath)) {
    await chmod(targetPath, 0o755);
  }
  return "written";
}

async function renderStarterFile(relativePath: string): Promise<string> {
  if (relativePath === ".gitignore") {
    return "node_modules/\n.brains-ops/\nusers/*.secrets.yaml\n";
  }
  if (relativePath === "deploy/Dockerfile") {
    return renderDockerfile();
  }
  if (relativePath === "deploy/kamal/deploy.yml") {
    return renderKamalDeploy({ serviceName: "rover" });
  }
  if (relativePath === ".kamal/hooks/pre-deploy") {
    return renderPreDeployHook({
      deployConfigPath: "deploy/kamal/deploy.yml",
      brainYamlPath: "${BRAIN_YAML_PATH:-brain.yaml}",
    });
  }

  const templatePath = join(templateRootDir, relativePath);
  const templateContent = await readFile(templatePath, "utf8");
  return renderTemplate(templateContent);
}

function renderTemplate(templateContent: string): string {
  return (
    templateContent
      .replaceAll("__BRAINS_OPS_VERSION__", packageJson.version)
      // @rizom/brain is released with this package, always at the same version
      // (the `fixed` group in .changeset/config.json).
      .replaceAll("__BRAIN_VERSION__", packageJson.version)
      .replaceAll("__BUN_VERSION__", Bun.version)
      .replaceAll("__INSTALL_KAMAL__", installKamal)
      .replaceAll("__THROUGH_DEPLOY_LOG__", throughDeployLog)
      .replaceAll("__SERVER_STATE__", serverState)
      .replaceAll("__PREDEPLOY_BACKUP_SKIP_INPUT__", predeployBackupSkipInput)
      .replaceAll(
        "__PREDEPLOY_BACKUP_SKIP_CONDITION__",
        predeployBackupSkipCondition,
      )
  );
}

/**
 * Tell the operator what a rerun left alone. A kept file never takes this
 * version's changes, so without the list an edited workflow or script stays
 * on its old vintage silently, upgrade after upgrade.
 */
export function describeKeptScaffold(result: InitPilotRepoResult): string[] {
  const { keptFiles, packageManager } = result;
  if (keptFiles.length === 0 && !packageManager) return [];
  return [
    ...(keptFiles.length > 0
      ? [
          `Kept ${keptFiles.length} scaffold file(s) as they are: each differs from this version's copy and is not one an earlier version generated, so it may hold your edits:`,
          ...keptFiles.map((path) => `  ${path}`),
        ]
      : []),
    ...(packageManager
      ? [
          `Kept package.json packageManager ${packageManager.current ?? "(unset)"}; this version scaffolds ${packageManager.scaffold}.`,
        ]
      : []),
    "To see this version's copies, run `bun x brains-ops init <empty-dir>` and diff each file above against the one in <empty-dir>.",
  ];
}
