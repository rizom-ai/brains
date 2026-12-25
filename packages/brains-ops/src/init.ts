import { createHash } from "node:crypto";
import { chmod, lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import packageJson from "../package.json";
import {
  deployScriptNames,
  installKamal,
  isStaleDeployDockerfile,
  isStaleDeployMounts,
  isStaleDeployScript,
  predeployBackupSkipCondition,
  predeployBackupSkipInput,
  renderDockerfile,
  stripDeployVolumes,
  renderKamalDeploy,
  REQUIRED_DEPLOY_MOUNTS,
  withoutDeployModelRuntime,
  renderPreDeployHook,
  isPriorDeployHook,
  type DeployScriptName,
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
  "deploy/scripts/cloudflare-api.ts",
  "deploy/scripts/hetzner-api.ts",
  "deploy/scripts/install-health-watchdog.ts",
  "deploy/scripts/install-nightly-backup.ts",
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
type StalenessCheck = (current: string, template: string) => boolean;

/**
 * Marks a committed ops-owned generated script as a prior vintage when it
 * still contains its fingerprint, mirroring the shared
 * deployScriptFingerprints in @brains/deploy-support.
 */
function hasOpsScriptFingerprint(fingerprint: string): StalenessCheck {
  return (current) => current.includes(fingerprint);
}

function sharedDeployScriptName(
  relativePath: StarterFilePath,
): DeployScriptName | undefined {
  return deployScriptNames.find(
    (script) => relativePath === `deploy/scripts/${script}`,
  );
}

function normalizePilotDeploySecretList(content: string): string {
  return content.replace(
    /\n {2}secret:\n(?: {4}- .*\n)+\nvolumes:\n/,
    "\n  secret:\n    - __DYNAMIC_SECRETS__\n\nvolumes:\n",
  );
}

function isStalePilotDeployYml(current: string): boolean {
  return isStaleDeployMounts(current, "rover", normalizePilotDeploySecretList);
}

function isStalePilotDeploySecrets(current: string): boolean {
  if (
    current.includes("DISCORD_APPLICATION_ID") &&
    current.includes("ATPROTO_APP_PASSWORD") &&
    current.includes("RESEND_API_KEY") &&
    // The vintage that carried it; the LinkedIn app is entered in Studio now.
    !current.includes("LINKEDIN_PUBLISHING_CLIENT_SECRET") &&
    current.includes("BRAIN_ENCRYPTION_KEY")
  ) {
    return false;
  }

  const normalizedCurrent = stripDeployVolumes(
    normalizePilotDeploySecretList(current),
  );
  const normalizedTemplate = stripDeployVolumes(
    normalizePilotDeploySecretList(
      withoutDeployModelRuntime(renderKamalDeploy({ serviceName: "rover" })),
    ),
  );

  return normalizedCurrent === normalizedTemplate;
}

/**
 * A committed copy missing any subset of these optional blocks is a prior
 * vintage: stripping every block from both sides makes stale copies equal
 * to the template without enumerating removal combinations.
 */
const envSchemaOptionalBlocks = [
  /\n# Stored with the per-user Discord credentials and injected at deploy time\.\n# @sensitive\nDISCORD_PUBLIC_KEY=\n\n# @sensitive\nDISCORD_APPLICATION_ID=\n/,
  /\n# AT Protocol publishing\/discovery \(optional, per-user\)\n# Comes from the decrypted users\/<handle>\.secrets\.yaml\.age file when configured\.\n# @sensitive\nATPROTO_APP_PASSWORD=\n/,
  /\n# Resend newsletter delivery \(optional, per-user\)\n# Comes from the decrypted users\/<handle>\.secrets\.yaml\.age file when configured\.\n# @sensitive\nRESEND_API_KEY=\n/,
  // The vintage that carried the LinkedIn app's secret, now entered in Studio.
  /\n# LinkedIn publishing app \(optional, per-user\)\n# Comes from the decrypted users\/<handle>\.secrets\.yaml\.age file when configured\.\n# @sensitive\nLINKEDIN_PUBLISHING_CLIENT_SECRET=\n/,
  /\n# The brain's own encryption key, for account settings and the Matrix keys it holds\n# brains-ops secrets:ensure-keys keeps it in users\/<handle>\.secrets\.yaml\.age\.\n# @sensitive\nBRAIN_ENCRYPTION_KEY=\n/,
  /\n# The brain's own encryption key, for account settings and the Matrix keys it holds\n# brains-ops secrets:ensure-keys keeps it in users\/<handle>\.secrets\.yaml\.age\.\n# @sensitive\nACCOUNT_SETTINGS_ENCRYPTION_KEY=\n/,
];

/**
 * The provider key blocks of the current template and of the single-AI-key
 * vintage, normalized to one placeholder so either compares equal.
 */
const envSchemaProviderKeyBlocks = [
  /# OpenAI, the provider of the canonical chat and embedding models\n[^]*?\nGOOGLE_GENERATIVE_AI_API_KEY=\n/,
  /# AI provider\n[^]*?\nAI_API_KEY=\n/,
];

function isStalePilotEnvSchema(current: string, template: string): boolean {
  // A stripped block leaves its separating blank line behind; collapsing
  // blank-line runs makes a copy that never had the block compare equal.
  const strip = (content: string): string =>
    envSchemaOptionalBlocks
      .reduce(
        (stripped, block) => stripped.replace(block, "\n"),
        envSchemaProviderKeyBlocks.reduce(
          (normalized, block) =>
            normalized.replace(block, "__PROVIDER_KEYS__\n"),
          content,
        ),
      )
      .replace(/\n{3,}/g, "\n\n");
  return strip(current) === strip(template);
}

/** Lines of the single-AI-key vintage, and the lines that replaced them. */
const decryptUserSecretsPriorLines: ReadonlyArray<[string, string]> = [
  [
    'writeSecretGitHubEnv("AI_API_KEY", secrets["aiApiKey"]);',
    'writeSecretGitHubEnv("OPENAI_API_KEY", secrets["openaiApiKey"]);',
  ],
  [
    '"shared_ai_api_key_secret_name",\n  requireFlatValue(pilot, "aiApiKey", "pilot.yaml"),',
    '"shared_openai_api_key_secret_name",\n  requireFlatValue(pilot, "openaiApiKey", "pilot.yaml"),',
  ],
];

const decryptUserSecretsOptionalSnippets = [
  // The vintage that carried the LinkedIn app's secret, now entered in Studio.
  '// Secret of the LinkedIn app the user\'s brain publishes with (optional; from\n// the user\'s encrypted secrets file).\nwriteSecretGitHubEnv(\n  "LINKEDIN_PUBLISHING_CLIENT_SECRET",\n  secrets["linkedinPublishingClientSecret"],\n);\n',
  'writeSecretGitHubEnv("DISCORD_PUBLIC_KEY", secrets["discordPublicKey"]);\nwriteSecretGitHubEnv("DISCORD_APPLICATION_ID", secrets["discordApplicationId"]);\n',
  'writeSecretGitHubEnv("ATPROTO_APP_PASSWORD", secrets["atprotoAppPassword"]);\n',
  '// Per-user Resend key for the newsletter (optional; from the user\'s encrypted\n// secrets file). It grants its whole Resend account, so it is never shared.\nwriteSecretGitHubEnv("RESEND_API_KEY", secrets["resendApiKey"]);\n',
  '// The brain\'s own encryption key, which secrets:ensure-keys generates.\nwriteSecretGitHubEnv("BRAIN_ENCRYPTION_KEY", secrets["brainEncryptionKey"]);\n',
  // The vintage that also read it under its earlier name.
  '// The brain\'s own encryption key, which secrets:ensure-keys generates.\nwriteSecretGitHubEnv(\n  "BRAIN_ENCRYPTION_KEY",\n  // Its earlier name, until secrets:ensure-keys rewrites the file.\n  secrets["brainEncryptionKey"] ?? secrets["accountSettingsEncryptionKey"],\n);\n',
  // The vintage that passed it under its earlier name.
  '// The brain\'s own encryption key, which secrets:ensure-keys generates.\nwriteSecretGitHubEnv(\n  "ACCOUNT_SETTINGS_ENCRYPTION_KEY",\n  secrets["accountSettingsEncryptionKey"],\n);\n',
];

/**
 * Exact stock copies generated before TLS pair validation, from the
 * single-AI-key vintage to the BRAIN_ENCRYPTION_KEY one. A customized secret
 * mapping is not replaced merely because it still has the old PEM shape check.
 */
const decryptUserSecretsPreTlsValidationSha256 = new Set([
  "8b476946dec8f0e6e1af1c93a5e564b3d06c9b12f62fb09882e8ecbb0f52fdff",
  "8b92f8ae72ae7de71344cec810e2c95f46f281e685823d0410b5e91b8126503c",
  "48d388596cbbffcbf3c550d15058aac154d8657b69a7835ca5f395e9f9e81e42",
  "90a43f4312675cdd31450cfd9b49e14c2dd0e62d821af1ffd991a9177153893d",
  "b818859060fabdeea85c300f691fb066cf54fb877870b0dcdc3e2609641ac184",
]);

function isStaleDecryptUserSecretsScript(
  current: string,
  template: string,
): boolean {
  if (
    decryptUserSecretsPreTlsValidationSha256.has(
      createHash("sha256").update(current).digest("hex"),
    )
  )
    return true;
  const strip = (content: string): string =>
    decryptUserSecretsOptionalSnippets.reduce(
      (stripped, snippet) => stripped.replace(snippet, ""),
      decryptUserSecretsPriorLines.reduce(
        (current, [prior, replacement]) => current.replace(prior, replacement),
        content,
      ),
    );
  return strip(current) === strip(template);
}

function isStaleResolveDeployHandlesScript(current: string): boolean {
  return (
    (current.includes('if (eventName !== "push") {') &&
      current.includes('const currentSha = requireEnv("GITHUB_SHA");')) ||
    (current.includes("path.match(/^users\\/([^/]+)\\/") &&
      !current.includes("existsSync(`users/${handle}.yaml`)"))
  );
}

/** Per-file detectors for committed copies of prior generated vintages. */
const stalenessChecks: Partial<Record<StarterFilePath, StalenessCheck>> = {
  ".env.schema": isStalePilotEnvSchema,
  "deploy/Dockerfile": (current) => isStaleDeployDockerfile(current),
  "deploy/kamal/deploy.yml": (current) =>
    isStalePilotDeployYml(current) || isStalePilotDeploySecrets(current),
  "deploy/scripts/decrypt-user-secrets.ts": isStaleDecryptUserSecretsScript,
  "deploy/scripts/resolve-deploy-handles.ts": (current) =>
    isStaleResolveDeployHandlesScript(current),
  "deploy/scripts/helpers.ts": hasOpsScriptFingerprint('"@rizom/ops/deploy"'),
  "deploy/scripts/resolve-user-config.ts":
    hasOpsScriptFingerprint("sitePackagesFor"),
  "deploy/scripts/resolve-missing-images.ts": hasOpsScriptFingerprint(
    "runResolveMissingImages",
  ),
  "deploy/scripts/sync-content-repo.ts":
    hasOpsScriptFingerprint("GIT_SYNC_TOKEN"),
  "deploy/scripts/prepare-brain-volume.ts": hasOpsScriptFingerprint(
    "export async function prepareBrainVolume",
  ),
  "deploy/scripts/move-brain-volume.ts": hasOpsScriptFingerprint(
    "export async function moveBrainVolume",
  ),
  "deploy/scripts/install-nightly-backup.ts": hasOpsScriptFingerprint(
    "/usr/local/sbin/brains-nightly-backup",
  ),
  "deploy/scripts/reload-homeserver.ts": hasOpsScriptFingerprint(
    "export async function reloadHomeserver",
  ),
  "deploy/scripts/restore-homeserver.ts": hasOpsScriptFingerprint(
    "export async function restoreHomeserver",
  ),
  // Tooling workflows must track the template. directory-sync-stress.yml and
  // health-watchdog-smoke.yml are deliberately absent: operators tune them
  // in-repo, and a reconcile must not revert that.
  ".github/workflows/build.yml": hasOpsScriptFingerprint(
    "resolve-missing-images.ts",
  ),
  ".github/workflows/deploy.yml": hasOpsScriptFingerprint(
    "install-health-watchdog.ts",
  ),
  // Upgrade the original ungated workflow, but never erase an operator's
  // job-level interlock (including a disabled retirement workflow).
  ".github/workflows/offboard.yml": (current) =>
    current.includes("user:offboard") &&
    current.includes("\n  offboard:\n    runs-on:") &&
    !/^ {4}if:/m.test(current),
  // Only upgrade the exact original manual template. An operator's disabled
  // or otherwise restricted provisioning job must never be re-enabled by init.
  ".github/workflows/provision.yml": (current) =>
    createHash("sha256").update(current).digest("hex") ===
    "e1b7c25ab5a2804b02cbf58b2ed46dafad6e3a40eeb868e4852f801d4dddd482",
  ".kamal/hooks/pre-deploy": isPriorDeployHook,
  ".github/workflows/reconcile.yml": hasOpsScriptFingerprint(
    "brains-ops reconcile",
  ),
  ".github/workflows/upgrade.yml":
    hasOpsScriptFingerprint("brains-ops upgrade"),
};

/** A stale committed copy of an earlier vintage gets rewritten on rerun. */
function isStaleVintage(
  relativePath: StarterFilePath,
  current: string,
  template: string,
): boolean {
  const sharedScript = sharedDeployScriptName(relativePath);
  if (sharedScript && isStaleDeployScript(sharedScript, current, template)) {
    return true;
  }
  return stalenessChecks[relativePath]?.(current, template) ?? false;
}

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

  if (!isStaleVintage(relativePath, current, content)) {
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
  return templateContent
    .replaceAll("__BRAINS_OPS_VERSION__", packageJson.version)
    .replaceAll("__BUN_VERSION__", Bun.version)
    .replaceAll("__INSTALL_KAMAL__", installKamal)
    .replaceAll("__PREDEPLOY_BACKUP_SKIP_INPUT__", predeployBackupSkipInput)
    .replaceAll(
      "__PREDEPLOY_BACKUP_SKIP_CONDITION__",
      predeployBackupSkipCondition,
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
