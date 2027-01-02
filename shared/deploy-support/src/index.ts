import { cpSync, mkdirSync } from "fs";
import { join } from "path";
import { fileURLToPath } from "url";
import dockerfileTemplate from "./Dockerfile" with { type: "text" };
import kamalDeployTemplate from "./kamal-deploy.yml" with { type: "text" };
export {
  ghcrImageRepository,
  installKamal,
  predeployBackupSkipCondition,
  predeployBackupSkipInput,
  renderDeployWorkflow,
  renderExtractBrainConfigScript,
  renderPreDeployHook,
  renderProvisionWorkflow,
  renderPublishImageWorkflow,
  serverState,
  throughDeployLog,
} from "./scaffold";
export { boundServerId, prepareDeployHost } from "./host-identity";
export {
  hardenedSshOptions,
  sshConfigLines,
  sshOptionArgs,
  type SshOption,
} from "./ssh-options";
export {
  originFirewallRules,
  sameFirewallRules,
} from "./deploy-scripts/origin-firewall";
export {
  cloudflareRequest,
  type CloudflareCall,
  type CloudflareConnection,
} from "./deploy-scripts/cloudflare-api";
export {
  hetznerRequest,
  waitForHetzner,
  type HetznerCall,
  type HetznerConnection,
  type HetznerWait,
} from "./deploy-scripts/hetzner-api";

export {
  generatedFileHistory,
  hashGeneratedFile,
  isGeneratedCopy,
  isGeneratedWorkflow,
  type GeneratedFileHistory,
} from "./generated-files";

export type {
  DeployWorkflowTemplateOptions,
  PreDeployHookTemplateOptions,
} from "./scaffold";
export {
  readJsonResponse,
  parseEnvFile,
  parseEnvSchema,
  parseEnvSchemaFile,
  requireEnv,
  writeGitHubOutput,
  writeGitHubEnv,
  type EnvSchemaEntry,
} from "./ci";
export {
  readLocalEnvValues,
  resolveLocalEnvValue,
  resolveLocalPath,
} from "./local-env";

export interface KamalDeployTemplateOptions {
  serviceName: string;
}

// Section header reserved for future bootstrap-credential sections.
// secrets-push uses this marker to skip backend-bootstrap secrets so a
// CI token never gets pushed back into the backend it unlocks.
export const BOOTSTRAP_SECTION_HEADER = "# ---- secret backend bootstrap ----";

export const deployProvisionEnvSchema = `# ---- deploy/provision vars (written by brain init --deploy) ----

# @required @sensitive
HCLOUD_TOKEN=

# @required
HCLOUD_SSH_KEY_NAME=

# @required
HCLOUD_SERVER_TYPE=

# @required
HCLOUD_LOCATION=

# @required @sensitive
KAMAL_SSH_PRIVATE_KEY=

# @required @sensitive
KAMAL_REGISTRY_PASSWORD=

# @required @sensitive
CF_API_TOKEN=

# @required
CF_ZONE_ID=
`;

export const tlsCertEnvSchema = `# ---- TLS cert vars (written by brain cert:bootstrap, consumed by kamal-proxy) ----

# @required @sensitive
CERTIFICATE_PEM=

# @required @sensitive
PRIVATE_KEY_PEM=
`;

export const nightlyBackupEnvSchema = `# ---- nightly backups off the server (optional; used by the deploy job, not the brain) ----

# 32 random bytes as unpadded base64url; keep a copy outside GitHub
# @sensitive
BRAIN_BACKUP_KEY=

BRAIN_BACKUP_S3_ENDPOINT=

BRAIN_BACKUP_S3_BUCKET=

# @sensitive
BRAIN_BACKUP_S3_ACCESS_KEY_ID=

# @sensitive
BRAIN_BACKUP_S3_SECRET_ACCESS_KEY=

# Only for a bucket that needs a region; R2 does not
BRAIN_BACKUP_S3_REGION=
`;

export function backendBootstrapEnvSchema(backend: string): string {
  if (backend === "none") {
    return "";
  }

  return `${BOOTSTRAP_SECTION_HEADER}

# Configure the bootstrap credential(s) for the selected backend.
`;
}

/**
 * Canonical deploy scripts live in src/deploy-scripts/. They are copied
 * verbatim into scaffolded user projects (where workspace imports cannot
 * resolve), so they must stay self-contained apart from "./helpers".
 *
 * brain-cli (templates/deploy/scripts) and brains-ops
 * (templates/rover-pilot/deploy/scripts) commit generated copies that their
 * scripts/build.ts regenerate via copyDeployScripts. Never edit those copies
 * by hand — edit src/deploy-scripts/ here; each package's
 * package-metadata.test.ts fails on drift.
 */
export const deployScriptNames = [
  "cloudflare-api.ts",
  "create-predeploy-backup.ts",
  "deploy-log.ts",
  "hetzner-api.ts",
  "install-health-watchdog.ts",
  "install-nightly-backup.ts",
  "keep-brain-config.ts",
  "move-brain-volume.ts",
  "origin-firewall.ts",
  "place-restored-brain.ts",
  "predeploy-backup-capture.ts",
  "predeploy-backup-remote-steps.ts",
  "predeploy-backup-report.ts",
  "prepare-brain-volume.ts",
  "verify-host.ts",
  "verify-origin.ts",
  "provision-server.ts",
  "pull-local-models.ts",
  "reload-homeserver.ts",
  "restore-homeserver.ts",
  "update-dns.ts",
  "validate-secrets.ts",
  "write-kamal-secrets.ts",
  "write-ssh-key.ts",
] as const;

export type DeployScriptName = (typeof deployScriptNames)[number];

export function resolveDeployScriptPath(scriptName: DeployScriptName): string {
  return fileURLToPath(import.meta.resolve(`./deploy-scripts/${scriptName}`));
}

export function copyDeployScripts(
  targetDir: string,
  scriptNames: readonly DeployScriptName[] = deployScriptNames,
): void {
  mkdirSync(targetDir, { recursive: true });
  for (const script of scriptNames) {
    cpSync(resolveDeployScriptPath(script), join(targetDir, script));
  }
}

export function renderDockerfile(): string {
  return dockerfileTemplate;
}

/**
 * The build context rules for `deploy/Dockerfile`'s `COPY . .`. The image
 * needs package.json, bun.lock, seed-content/, src/ and tsconfig.json; the
 * deploy mounts brain.yaml and the data directories. Credentials, Git
 * history and local state stay out of an image pushed to a registry.
 */
export function renderDockerignore(): string {
  return `# Build context of deploy/Dockerfile, written by brain init --deploy.
# Keeps credentials, Git history and local state out of the published image.
.git
.github
.kamal
.env
.env.*
!.env.example
!.env.schema
node_modules
data
brain-data
cache
dist
brain.log
origin.pem
origin.key
origin.csr
`;
}

export function renderKamalDeploy(options: KamalDeployTemplateOptions): string {
  return kamalDeployTemplate.replaceAll(
    "__SERVICE_NAME__",
    options.serviceName,
  );
}

export const REQUIRED_DEPLOY_MOUNTS = [
  "/opt/brain-runtime:/app/data",
  "/opt/brain-state:/data",
  "/opt/brain-config:/config",
  "/opt/brain-dist:/app/dist",
] as const;
