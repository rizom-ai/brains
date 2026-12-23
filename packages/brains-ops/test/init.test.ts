import { createTempDir } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
import { runProcessOrThrow } from "@brains/utils/run-process";
import {
  mkdir,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse as parseYaml } from "yaml";

import packageJson from "../package.json";
import { describeKeptScaffold, initPilotRepo } from "../src/init";
import { z } from "@brains/utils/zod";

/**
 * The scaffolded Upgrade workflow, as far as this test reads it. `parseYaml`
 * hands back `any`, so parsing is what makes the step list something the test
 * can rely on: a workflow that stops emitting `jobs.upgrade.steps` fails here
 * rather than several assertions later against undefined.
 */
const upgradeManifestSchema = z.looseObject({
  permissions: z.unknown(),
  jobs: z.looseObject({
    upgrade: z.looseObject({
      steps: z.array(
        z.looseObject({
          id: z.string().optional(),
          name: z.string().optional(),
          uses: z.string().optional(),
        }),
      ),
    }),
  }),
});

const opsPackageDir = join(dirname(import.meta.dir));

const firstDeployYml = `service: rover
image: <%= ENV['IMAGE_REPOSITORY'] %>

servers:
  web:
    hosts:
      - <%= ENV['SERVER_IP'] %>

proxy:
  ssl:
    certificate_pem: CERTIFICATE_PEM
    private_key_pem: PRIVATE_KEY_PEM
  hosts:
    - <%= ENV['BRAIN_DOMAIN'] %>
    - <%= ENV['PREVIEW_DOMAIN'] %>
  app_port: 80
  healthcheck:
    path: /health

registry:
  server: ghcr.io
  username: <%= ENV['REGISTRY_USERNAME'] %>
  password:
    - KAMAL_REGISTRY_PASSWORD

builder:
  arch: amd64

env:
  clear:
    NODE_ENV: production
  secret:
    - OPENAI_API_KEY
    - GIT_SYNC_TOKEN
    - DISCORD_BOT_TOKEN

volumes:
  - /opt/brain-data:/app/brain-data
  - /opt/brain.yaml:/app/brain.yaml
`;

const staleDeployYml = `service: rover
image: <%= ENV['IMAGE_REPOSITORY'] %>

servers:
  web:
    hosts:
      - <%= ENV['SERVER_IP'] %>

proxy:
  ssl:
    certificate_pem: CERTIFICATE_PEM
    private_key_pem: PRIVATE_KEY_PEM
  hosts:
    - <%= ENV['BRAIN_DOMAIN'] %>
    - <%= ENV['PREVIEW_DOMAIN'] %>
  app_port: 8080
  healthcheck:
    path: /health

registry:
  server: ghcr.io
  username: <%= ENV['REGISTRY_USERNAME'] %>
  password:
    - KAMAL_REGISTRY_PASSWORD

builder:
  arch: amd64

env:
  clear:
    NODE_ENV: production
  secret:
    - OPENAI_API_KEY
    - GIT_SYNC_TOKEN
    - DISCORD_BOT_TOKEN

volumes:
  - /opt/brain-data:/app/brain-data
  - /opt/brain.yaml:/app/brain.yaml
`;

async function ensureOpsPackageBuilt(): Promise<void> {
  if (existsSync(join(opsPackageDir, "dist", "deploy.js"))) {
    return;
  }

  await runProcessOrThrow(["bun", "run", "build"], { cwd: opsPackageDir });
}

async function linkOpsPackage(repoDir: string): Promise<void> {
  await ensureOpsPackageBuilt();

  const target = join(repoDir, "node_modules", "@rizom", "ops");
  await mkdir(dirname(target), { recursive: true });
  await symlink(opsPackageDir, target, "dir");
}

describe("initPilotRepo", () => {
  it("creates the private rover-pilot repo skeleton", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    expect(existsSync(join(repo, "pilot.yaml"))).toBe(true);
    expect(existsSync(join(repo, "cohorts"))).toBe(true);
    expect(existsSync(join(repo, "users"))).toBe(true);
    expect(existsSync(join(repo, "views", "users.md"))).toBe(true);
    expect(existsSync(join(repo, "docs", "onboarding-checklist.md"))).toBe(
      true,
    );
    expect(
      existsSync(join(repo, "docs", "canonical-crossover-record.md")),
    ).toBe(true);
    expect(existsSync(join(repo, "docs", "operator-playbook.md"))).toBe(true);
    expect(existsSync(join(repo, "docs", "user-onboarding.md"))).toBe(true);
    expect(existsSync(join(repo, "package.json"))).toBe(true);
    expect(existsSync(join(repo, ".github", "workflows", "build.yml"))).toBe(
      true,
    );
    expect(existsSync(join(repo, ".github", "workflows", "deploy.yml"))).toBe(
      true,
    );
    expect(
      existsSync(
        join(repo, ".github", "workflows", "directory-sync-stress.yml"),
      ),
    ).toBe(true);
    expect(
      existsSync(
        join(repo, ".github", "workflows", "health-watchdog-smoke.yml"),
      ),
    ).toBe(true);
    expect(
      existsSync(join(repo, ".github", "actions", "varlock-env", "action.yml")),
    ).toBe(true);
    expect(existsSync(join(repo, ".github", "workflows", "offboard.yml"))).toBe(
      true,
    );
    expect(
      existsSync(join(repo, ".github", "workflows", "offboard-backups.yml")),
    ).toBe(true);
    expect(
      existsSync(join(repo, ".github", "workflows", "reconcile.yml")),
    ).toBe(true);
    expect(existsSync(join(repo, "deploy", "kamal", "deploy.yml"))).toBe(true);
    expect(existsSync(join(repo, "deploy", "Dockerfile"))).toBe(true);
    expect(existsSync(join(repo, ".kamal", "hooks", "pre-deploy"))).toBe(true);
    expect(existsSync(join(repo, ".env.schema"))).toBe(true);
    expect(existsSync(join(repo, ".gitignore"))).toBe(true);
    expect(existsSync(join(repo, "README.md"))).toBe(true);

    expect(existsSync(join(repo, "deploy", "scripts", "helpers.ts"))).toBe(
      true,
    );
    for (const script of [
      "create-predeploy-backup.ts",
      "predeploy-backup-capture.ts",
      "predeploy-backup-remote-steps.ts",
      "predeploy-backup-report.ts",
    ]) {
      expect(existsSync(join(repo, "deploy", "scripts", script))).toBe(true);
    }
    expect(
      existsSync(join(repo, "deploy", "scripts", "install-health-watchdog.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "provision-server.ts")),
    ).toBe(true);
    expect(existsSync(join(repo, "deploy", "scripts", "update-dns.ts"))).toBe(
      true,
    );
    expect(
      existsSync(join(repo, "deploy", "scripts", "write-ssh-key.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "write-kamal-secrets.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "validate-secrets.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "resolve-user-config.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "reload-homeserver.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "restore-homeserver.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "resolve-deploy-handles.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "sync-content-repo.ts")),
    ).toBe(true);
    expect(
      existsSync(join(repo, "deploy", "scripts", "decrypt-user-secrets.ts")),
    ).toBe(true);

    const pilotYaml = await readFile(join(repo, "pilot.yaml"), "utf8");
    expect(pilotYaml).not.toContain("schemaVersion:");
    expect(pilotYaml).toContain("bundles:\n  - core");
    expect(pilotYaml).not.toContain("imageContract:");
    expect(pilotYaml).toContain("githubOrg: <github-org>");
    expect(pilotYaml).toContain("contentRepoPrefix: rover-");
    expect(pilotYaml).toContain("openaiApiKey: OPENAI_API_KEY");
    expect(pilotYaml).toContain("gitSyncToken: GIT_SYNC_TOKEN");
    expect(pilotYaml).toContain(
      "contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN",
    );
    expect(pilotYaml).toContain(
      "agePublicKey: age1replace-with-your-public-key",
    );

    const envSchema = await readFile(join(repo, ".env.schema"), "utf8");
    expect(envSchema).toContain("# Rover pilot instance env schema");
    expect(envSchema).toContain("single source of truth");
    expect(envSchema).toContain("OPENAI_API_KEY=");
    expect(envSchema).toContain("DISCORD_PUBLIC_KEY=");
    expect(envSchema).toContain("DISCORD_APPLICATION_ID=");
    expect(envSchema).toContain("ATPROTO_APP_PASSWORD=");
    expect(envSchema).not.toContain("ATPROTO_IDENTIFIER=");
    expect(envSchema).toContain("RESEND_API_KEY=");
    expect(envSchema).toContain("MAIL_API_KEY=");
    expect(envSchema).toContain("MAIL_FROM=");
    expect(envSchema).toContain("HCLOUD_TOKEN=");
    expect(envSchema).toContain("PRIVATE_KEY_PEM=");

    const gitignore = await readFile(join(repo, ".gitignore"), "utf8");
    expect(gitignore).toContain("node_modules/");
    expect(gitignore).toContain(".brains-ops/");
    expect(gitignore).toContain("users/*.secrets.yaml");

    const usersTable = await readFile(join(repo, "views", "users.md"), "utf8");
    expect(usersTable).toContain(
      "<!-- generated by brains-ops; do not edit -->",
    );
    expect(usersTable).toContain(
      "| alice | cohort-1 | core,media,web,chat |  |  |",
    );
    expect(usersTable).toContain(
      "| handle | cohort | bundles | add | remove |",
    );

    const repoPackageJson = await readFile(join(repo, "package.json"), "utf8");
    expect(repoPackageJson).toContain(`"@rizom/ops": "${packageJson.version}"`);
    expect(repoPackageJson).toContain('"private": true');
    // The scaffold installs from npm: nothing it names may resolve only
    // inside this monorepo.
    expect(repoPackageJson).not.toContain("workspace:");
    expect(repoPackageJson).not.toContain("@brains/");

    const buildWorkflow = await readFile(
      join(repo, ".github", "workflows", "build.yml"),
      "utf8",
    );
    expect(buildWorkflow).toContain("docker/build-push-action@v7");
    expect(buildWorkflow).toContain("target: fleet");
    // The image set is a pure function of the declared fleet state: a config
    // push resolves the registry and matrix-builds only the missing images.
    expect(buildWorkflow).toContain("brain_version:");
    expect(buildWorkflow).toContain("users/*.yaml");
    expect(buildWorkflow).toContain("cohorts/**");
    expect(buildWorkflow).toContain("pilot.yaml");
    expect(buildWorkflow).toContain("${{ inputs.brain_version || '' }}");
    expect(buildWorkflow).not.toContain("image_contract");
    expect(buildWorkflow).not.toContain("IMAGE_CONTRACT_INPUT");
    expect(buildWorkflow).toContain(
      "bun deploy/scripts/resolve-missing-images.ts",
    );
    expect(buildWorkflow).toContain(
      "image: ${{ fromJson(needs.resolve.outputs.images_json) }}",
    );
    expect(buildWorkflow).toContain(
      "RUNTIME_IMAGE_TAG=${{ matrix.image.tag }}",
    );
    expect(buildWorkflow).toContain("bun-version: 1.5.0");
    expect(buildWorkflow).toContain(
      "bun install --frozen-lockfile --ignore-scripts",
    );
    expect(buildWorkflow).not.toContain("full fleet package union");
    expect(buildWorkflow).toContain("ghcr.io/${{ github.repository }}");
    expect(buildWorkflow).toContain("type=raw,value=${{ matrix.image.tag }}");
    expect(buildWorkflow).not.toContain("resolve-build-config");
    expect(buildWorkflow).not.toContain("TODO:");

    const stressWorkflow = await readFile(
      join(repo, ".github", "workflows", "directory-sync-stress.yml"),
      "utf8",
    );
    expect(stressWorkflow).toContain("workflow_dispatch:");
    expect(stressWorkflow).toContain("schedule:");
    expect(stressWorkflow).toContain('cron: "23 4 * * 1"');
    expect(stressWorkflow).toContain("type: choice");
    expect(stressWorkflow).toContain("stress:directory-sync");
    expect(stressWorkflow).toContain("stress:directory-sync:verify-access");
    expect(stressWorkflow).toContain("stress:directory-sync:cleanup");
    expect(stressWorkflow).toContain("verify_only:");
    expect(stressWorkflow).toContain("type: boolean");
    expect(stressWorkflow).toContain("BWS_ACCESS_TOKEN");
    expect(stressWorkflow).toContain("needs: stress");
    expect(stressWorkflow).toContain(
      "if: ${{ always() && (github.event_name == 'schedule' || !inputs.verify_only) }}",
    );
    expect(stressWorkflow).toContain("actions/upload-artifact@v4");
    expect(stressWorkflow).not.toContain("push:");
    const stressRunBlocks =
      stressWorkflow.match(/run: \|\n(?: {10}.*\n)*/g) ?? [];
    expect(stressRunBlocks.join("\n")).not.toMatch(
      /\$\{\{ inputs\.(?:handle|confirm) \}\}/,
    );
    expect(stressWorkflow).toContain("HANDLE_INPUT: ${{");
    expect(stressWorkflow).toContain(
      "github.event_name == 'schedule' && 'smoke' || inputs.handle",
    );
    expect(stressWorkflow).toContain(
      "github.event_name == 'schedule' && 'regression' || inputs.profile",
    );
    expect(stressWorkflow).toContain(
      "github.event_name == 'schedule' && 'stress:smoke' || inputs.confirm",
    );
    expect(stressWorkflow).toContain("PROFILE_INPUT: ${{");

    const watchdogWorkflow = await readFile(
      join(repo, ".github", "workflows", "health-watchdog-smoke.yml"),
      "utf8",
    );
    expect(watchdogWorkflow).toContain("workflow_dispatch:");
    expect(watchdogWorkflow).toContain("group: deploy-${{ inputs.handle }}");
    expect(watchdogWorkflow).toContain("BWS_ACCESS_TOKEN");
    expect(watchdogWorkflow).toContain("smoke:health-watchdog");
    expect(watchdogWorkflow).toContain("smoke:health-watchdog:cleanup");
    expect(watchdogWorkflow).toContain("needs: smoke");
    expect(watchdogWorkflow).toContain("if: always()");
    expect(watchdogWorkflow).toContain("actions/upload-artifact@v4");
    expect(watchdogWorkflow).not.toContain("schedule:");
    expect(watchdogWorkflow).not.toContain("push:");
    const watchdogRunBlocks =
      watchdogWorkflow.match(/run: \|\n(?: {10}.*\n)*/g) ?? [];
    expect(watchdogRunBlocks.join("\n")).not.toMatch(
      /\$\{\{ inputs\.(?:handle|confirm) \}\}/,
    );
    expect(watchdogWorkflow).toContain("HANDLE_INPUT: ${{ inputs.handle }}");
    expect(watchdogWorkflow).toContain("CONFIRM_INPUT: ${{ inputs.confirm }}");

    const varlockAction = await readFile(
      join(repo, ".github", "actions", "varlock-env", "action.yml"),
      "utf8",
    );
    expect(varlockAction).toContain("using: composite");
    expect(varlockAction).toContain("bunx varlock@1.1.0 load");
    expect(varlockAction).toContain("rmSync");
    for (const workflowFile of await readdir(
      join(repo, ".github", "workflows"),
    )) {
      const workflow = await readFile(
        join(repo, ".github", "workflows", workflowFile),
        "utf8",
      );
      expect(workflow).not.toContain("varlock-env.json");
    }

    const deployWorkflow = await readFile(
      join(repo, ".github", "workflows", "deploy.yml"),
      "utf8",
    );
    // A hung SSH or registry wait must not hold a job for GitHub's six hours.
    for (const job of Object.values(
      z
        .object({
          jobs: z.record(
            z.string(),
            z.object({ "timeout-minutes": z.number() }),
          ),
        })
        .parse(Bun.YAML.parse(deployWorkflow)).jobs,
    )) {
      expect(job["timeout-minutes"]).toBeGreaterThan(0);
    }
    expect(deployWorkflow).toContain("workflow_dispatch:");
    expect(deployWorkflow).toContain("push:");
    expect(deployWorkflow).toContain("workflow_run:");
    expect(deployWorkflow).toContain("workflows: [Reconcile]");
    expect(deployWorkflow).toContain(
      "github.event.workflow_run.conclusion == 'success'",
    );
    expect(deployWorkflow).toContain("fetch-depth: 0");
    expect(deployWorkflow).toContain("users/*/brain.yaml");
    expect(deployWorkflow).toContain("users/*/.env");
    expect(deployWorkflow).toContain("users/*/content/**");
    expect(deployWorkflow).toContain("users/*.secrets.yaml.age");
    expect(deployWorkflow).toContain("handle:");
    expect(deployWorkflow).toContain(`release_stale_lock:
        description: Release an operator-confirmed stale Kamal deploy lock before retrying
        required: false
        type: boolean
        default: false`);
    expect(deployWorkflow).toContain("if: ${{ inputs.release_stale_lock }}");
    expect(deployWorkflow).toContain(
      "kamal lock release -c deploy/kamal/deploy.yml",
    );
    expect(deployWorkflow).toContain("strategy:");
    expect(deployWorkflow).toContain("matrix.handle");
    expect(deployWorkflow).toContain(
      "No affected user configs; skipping deploy.",
    );
    expect(deployWorkflow).toContain("Finalize generated config");
    expect(deployWorkflow).toContain("actions/download-artifact@v4");
    expect(deployWorkflow).toContain("pattern: generated-*-config");
    // A new user's generated config is untracked; without intent-to-add
    // every `git diff` below is blind to it and the finalize step silently
    // drops the directory, so later deploys skip the user forever.
    expect(deployWorkflow).toContain("git add --intent-to-add -- users");
    // views/users.md is generated: a concurrent deploy rewrites it, so a
    // patch of it against this run's base conflicts on every retry. Only
    // users/ is carried across the reset; the view renders on fresh main.
    expect(deployWorkflow).toContain(
      'git diff --binary -- users > "$patch_file"',
    );
    expect(deployWorkflow).not.toContain("git diff --binary -- users views");
    const finalizeReset = deployWorkflow.indexOf(
      'git reset --hard "origin/${{ github.ref_name }}"',
    );
    expect(finalizeReset).toBeGreaterThan(
      deployWorkflow.indexOf("- name: Commit generated config"),
    );
    expect(
      deployWorkflow.indexOf('bunx brains-ops render "$GITHUB_WORKSPACE"'),
    ).toBeGreaterThan(finalizeReset);
    expect(deployWorkflow).not.toContain("- name: Regenerate users table");
    expect(deployWorkflow).toContain("merge-multiple: true");
    expect(deployWorkflow).toContain("bun install");
    const inventoryGate = deployWorkflow.indexOf(
      "bun deploy/scripts/verify-runtime-image.ts",
    );
    expect(inventoryGate).toBeGreaterThan(
      deployWorkflow.indexOf("- name: Wait for image tag"),
    );
    expect(inventoryGate).toBeLessThan(
      deployWorkflow.indexOf("- name: Verify enrolled server"),
    );
    expect(inventoryGate).toBeLessThan(
      deployWorkflow.indexOf("- name: Create verified predeploy backup"),
    );
    expect(inventoryGate).toBeLessThan(
      deployWorkflow.indexOf("- name: Deploy\n"),
    );
    const inventoryScript = await readFile(
      join(repo, "deploy", "scripts", "verify-runtime-image.ts"),
      "utf8",
    );
    expect(inventoryScript).toContain("verifyRuntimeImage");
    expect(inventoryScript).toContain("sitePackagesFor(user.siteOverride)");
    expect(deployWorkflow).toContain(
      "bun deploy/scripts/resolve-deploy-handles.ts",
    );
    expect(deployWorkflow).toContain("Decrypt user secrets");
    // Shared operator env (age key, shared API keys) loads through varlock —
    // per-step secret plumbing is gone with it.
    expect(deployWorkflow).toContain(
      "BWS_ACCESS_TOKEN: ${{ secrets.BWS_ACCESS_TOKEN }}",
    );
    expect(deployWorkflow).toContain("varlock");
    expect(deployWorkflow).toContain(
      'bun deploy/scripts/decrypt-user-secrets.ts "$HANDLE"',
    );
    expect(deployWorkflow).toContain("bunx brains-ops onboard");
    expect(deployWorkflow).toContain(
      "bun deploy/scripts/resolve-user-config.ts",
    );
    expect(deployWorkflow).toContain("bun deploy/scripts/sync-content-repo.ts");
    expect(deployWorkflow).not.toContain("provision-server.ts");
    const provision = await readFile(
      join(repo, ".github/workflows/provision.yml"),
      "utf8",
    );
    expect(provision).toContain('user:provision . "$HANDLE"');
    expect(provision).toContain("allow-fresh-tofu-v1");
    expect(provision).toContain("github.event.repository.private");
    expect(provision).toContain("github.run_attempt == '1'");
    expect(provision).toContain("fetch-depth: 0");
    expect(provision).toContain("persist-credentials: false");
    expect(provision).toContain("PROVISION_REQUIRED_CHECKS");
    expect(provision).toContain('--match-head-commit "$head"');
    expect(provision).toContain("git diff --cached --name-status");
    expect(provision).not.toMatch(
      /provision-server\.ts|--force|--admin|BWS_ACCESS_TOKEN|update-dns|kamal setup/,
    );
    expect(provision).toContain("workflow_dispatch:");
    expect(provision).not.toContain("workflow_run:");
    expect(deployWorkflow).toContain(
      "bun deploy/scripts/verify-host.ts --refresh-firewall",
    );
    expect(deployWorkflow.indexOf("verify-host.ts")).toBeLessThan(
      deployWorkflow.indexOf("update-dns.ts"),
    );
    expect(deployWorkflow).toContain('gem "kamal", "2.12.0"');
    expect(deployWorkflow).toContain('ssh -F "$BRAIN_SSH_CONFIG"');
    expect(deployWorkflow).not.toMatch(
      /StrictHostKeyChecking[= ]no|ssh-keyscan/,
    );
    expect(deployWorkflow).toContain(
      "bun deploy/scripts/install-health-watchdog.ts",
    );
    expect(deployWorkflow).toContain("bun deploy/scripts/update-dns.ts");
    expect(deployWorkflow).toContain(
      "PREVIEW_DOMAIN: ${{ steps.user_config.outputs.preview_domain }}",
    );
    expect(deployWorkflow).toContain(
      "WWW_DOMAIN: ${{ steps.user_config.outputs.www_domain }}",
    );
    expect(deployWorkflow).toContain(
      "CF_ZONE_ID: ${{ steps.user_config.outputs.cloudflare_zone_id }}",
    );
    expect(deployWorkflow).toContain('if [ -n "$WWW_DOMAIN" ]; then');
    expect(deployWorkflow).toContain(
      'BRAIN_DOMAIN="$WWW_DOMAIN" bun deploy/scripts/update-dns.ts',
    );
    expect(deployWorkflow).toContain(
      'BRAIN_DOMAIN="$PREVIEW_DOMAIN" bun deploy/scripts/update-dns.ts',
    );
    expect(deployWorkflow).toContain("https://$PREVIEW_DOMAIN/");
    expect(deployWorkflow).toContain(
      "bun deploy/scripts/write-kamal-secrets.ts",
    );
    expect(deployWorkflow).not.toContain("MCP_AUTH_TOKEN");
    expect(deployWorkflow).toContain("bun deploy/scripts/write-ssh-key.ts");
    expect(deployWorkflow).toContain("bun deploy/scripts/validate-secrets.ts");
    // The Build workflow fires off the same config push, so the deploy waits
    // long enough to cover a full image build.
    expect(deployWorkflow).toContain("Wait for image tag");
    expect(deployWorkflow).toContain("seq 1 60");
    expect(deployWorkflow).toContain(
      "${{ steps.user_config.outputs.image_repository }}:${{ steps.user_config.outputs.image_tag }}",
    );
    expect(deployWorkflow).toContain(
      "VERSION: ${{ steps.user_config.outputs.image_tag }}",
    );
    expect(deployWorkflow).toContain("TARGET_HANDLE: ${{ matrix.handle }}");
    expect(deployWorkflow).toContain(
      "TARGET_VERSION: ${{ steps.user_config.outputs.image_tag }}",
    );
    expect(deployWorkflow).toContain("SERVICE_NAME: rover");
    expect(deployWorkflow).toContain(
      'bunx brains-ops render "$GITHUB_WORKSPACE"',
    );
    expect(deployWorkflow).toContain(
      'git fetch origin "${{ github.ref_name }}"',
    );
    expect(deployWorkflow).toContain(
      'git reset --hard "origin/${{ github.ref_name }}"',
    );
    expect(deployWorkflow).toContain('git apply --3way --index "$patch_file"');
    expect(deployWorkflow).toContain(
      "git push origin HEAD:${{ github.ref_name }}",
    );
    expect(deployWorkflow).toContain(
      "IMAGE_REPOSITORY: ${{ steps.user_config.outputs.image_repository }}",
    );
    expect(deployWorkflow).toContain(
      "REGISTRY_USERNAME: ${{ steps.user_config.outputs.registry_username }}",
    );
    expect(deployWorkflow).toContain(
      "BRAIN_DOMAIN: ${{ steps.user_config.outputs.brain_domain }}",
    );
    expect(deployWorkflow).toContain(
      "BRAIN_YAML_PATH: ${{ steps.user_config.outputs.brain_yaml_path }}",
    );
    expect(deployWorkflow).toContain(
      "LOCAL_MODELS: ${{ steps.user_config.outputs.local_models }}",
    );
    expect(deployWorkflow).toContain(
      "MATRIX_ENABLED: ${{ steps.user_config.outputs.matrix_enabled }}",
    );
    const reloadIndex = deployWorkflow.indexOf(
      "bun deploy/scripts/reload-homeserver.ts",
    );
    expect(reloadIndex).toBeGreaterThan(
      deployWorkflow.indexOf(
        "kamal setup --skip-push -c deploy/kamal/deploy.yml",
      ),
    );
    const pullIndex = deployWorkflow.indexOf(
      "bun deploy/scripts/pull-local-models.ts",
    );
    expect(pullIndex).toBeGreaterThan(-1);
    expect(pullIndex).toBeLessThan(
      deployWorkflow.indexOf(
        "kamal setup --skip-push -c deploy/kamal/deploy.yml",
      ),
    );
    const backupIndex = deployWorkflow.indexOf(
      "bun deploy/scripts/create-predeploy-backup.ts",
    );
    const lockIndex = deployWorkflow.indexOf(
      "kamal lock release -c deploy/kamal/deploy.yml",
    );
    const deployIndex = deployWorkflow.indexOf(
      "kamal setup --skip-push -c deploy/kamal/deploy.yml",
    );
    const watchdogIndex = deployWorkflow.indexOf(
      "bun deploy/scripts/install-health-watchdog.ts",
    );
    const operationalVerifyIndex = deployWorkflow.indexOf(
      'bunx brains-ops verify-user "$GITHUB_WORKSPACE" "$HANDLE"',
    );
    expect(backupIndex).toBeGreaterThan(-1);
    expect(lockIndex).toBeGreaterThan(backupIndex);
    expect(deployIndex).toBeGreaterThan(lockIndex);
    expect(watchdogIndex).toBeGreaterThan(deployIndex);
    expect(operationalVerifyIndex).toBeGreaterThan(watchdogIndex);
    expect(deployWorkflow).not.toContain("repository: rizom-ai/brains");
    expect(deployWorkflow).not.toContain(".brains/packages/brains-ops");
    expect(deployWorkflow).not.toContain(
      'git commit -m "chore(ops): reconcile $HANDLE"',
    );
    expect(deployWorkflow).not.toContain("\n          git push\n");
    expect(deployWorkflow).not.toContain("TODO:");

    const decryptUserSecretsScript = await readFile(
      join(repo, "deploy", "scripts", "decrypt-user-secrets.ts"),
      "utf8",
    );
    // Secrets are emitted through writeSecretGitHubEnv, which masks the value
    // and skips empties. STUDIO_CONTENT_REPO_PAT falls back to the git-sync token.
    // Optional per-user ATProto and custom-domain TLS values override shared
    // deploy env only when they are present in the encrypted user payload.
    expect(decryptUserSecretsScript).toContain(
      'writeSecretGitHubEnv("OPENAI_API_KEY"',
    );
    expect(decryptUserSecretsScript).toContain('"STUDIO_CONTENT_REPO_PAT"');
    expect(decryptUserSecretsScript).toContain("maskGitHubSecret");
    expect(decryptUserSecretsScript).toContain(
      'writeSecretGitHubEnv("ATPROTO_APP_PASSWORD"',
    );
    expect(decryptUserSecretsScript).toContain(
      'writeSecretGitHubEnv("RESEND_API_KEY", secrets["resendApiKey"]);',
    );
    expect(decryptUserSecretsScript).toContain('"CERTIFICATE_PEM"');
    expect(decryptUserSecretsScript).toContain('"PRIVATE_KEY_PEM"');
    expect(decryptUserSecretsScript).toContain("decodeEscapedSecret");
    expect(decryptUserSecretsScript).toContain("Bun.YAML.parse");
    expect(decryptUserSecretsScript).not.toContain(
      'writeGitHubEnv("ATPROTO_IDENTIFIER"',
    );

    // The build's resolve step is a thin caller — the logic (derive the
    // declared image set, probe the registry) lives in @rizom/ops.
    const resolveImagesScript = await readFile(
      join(repo, "deploy", "scripts", "resolve-missing-images.ts"),
      "utf8",
    );
    expect(resolveImagesScript).toContain("runResolveMissingImages");
    expect(resolveImagesScript).toContain('requireEnv("GITHUB_REPOSITORY")');
    expect(resolveImagesScript).toContain("writeGitHubOutput");
    expect(resolveImagesScript).toContain('from "./helpers"');

    const resolveScript = await readFile(
      join(repo, "deploy", "scripts", "resolve-user-config.ts"),
      "utf8",
    );
    expect(resolveScript).toContain("brain_yaml_path");
    expect(resolveScript).toContain("preview_domain");
    expect(resolveScript).toContain("www_domain");
    expect(resolveScript).toContain("cloudflare_zone_id");
    expect(resolveScript).toContain("image_tag");
    // Tag derivation goes through the shared @rizom/ops helpers so the build
    // and the deploy can never disagree about a tag.
    expect(resolveScript).toContain("runtimeImageTag");
    expect(resolveScript).toContain("sitePackagesFor");
    expect(resolveScript).not.toContain("imageContract");
    expect(resolveScript).toContain("derivePilotAliases");
    expect(resolveScript).toContain(
      "sharedDomain: registry.pilot.domainSuffix",
    );
    expect(resolveScript).not.toContain("function resolvePreviewDomain");
    expect(resolveScript).toContain('from "./helpers"');

    const helpersScript = await readFile(
      join(repo, "deploy", "scripts", "helpers.ts"),
      "utf8",
    );
    expect(helpersScript).toContain("readJsonResponse");
    expect(helpersScript).toContain("parseEnvFile");
    expect(helpersScript).toContain("requireEnv");
    expect(helpersScript).toContain("runtimeImageTag");
    expect(helpersScript).toContain("runResolveMissingImages");

    const resolveHandlesScript = await readFile(
      join(repo, "deploy", "scripts", "resolve-deploy-handles.ts"),
      "utf8",
    );
    expect(resolveHandlesScript).toContain(
      'if (eventName !== "push" && eventName !== "workflow_run")',
    );
    expect(resolveHandlesScript).toContain('eventName === "workflow_run"');
    // Deploy handles come from reconcile outputs (brain.yaml/.env/content) and
    // the encrypted secrets file — NOT the raw users/<handle>.yaml registry
    // file, which flows through Build + Reconcile first.
    expect(resolveHandlesScript).toContain(
      "path.match(/^users\\/([^/]+)\\/(?:\\.env|brain\\.yaml|content\\/.*)$/)",
    );
    expect(resolveHandlesScript).toContain(
      "path.match(/^users\\/([^/]+)\\.secrets\\.yaml\\.age$/)",
    );

    const reconcileWorkflow = await readFile(
      join(repo, ".github", "workflows", "reconcile.yml"),
      "utf8",
    );
    expect(reconcileWorkflow).toContain("pilot.yaml");
    expect(reconcileWorkflow).toContain("cohorts/**");
    expect(reconcileWorkflow).toContain("users/*.yaml");
    expect(reconcileWorkflow).toContain("bun install");
    expect(reconcileWorkflow).toContain("bunx brains-ops reconcile-all");
    expect(reconcileWorkflow).not.toContain("repository: rizom-ai/brains");
    expect(reconcileWorkflow).toContain(
      'git fetch origin "${{ github.ref_name }}"',
    );
    // Same untracked-blindness guard as the deploy finalize step: a brand
    // new users/<handle>/ directory must be visible to the diff dance.
    expect(reconcileWorkflow).toContain("git add --intent-to-add -- users");
    expect(reconcileWorkflow).not.toContain(
      "git add --intent-to-add -- views users",
    );
    expect(reconcileWorkflow).not.toContain("-- views users");
    expect(reconcileWorkflow).toContain(
      'git reset --hard "origin/${{ github.ref_name }}"',
    );
    expect(reconcileWorkflow).toContain(
      'git apply --3way --index "$patch_file"',
    );
    expect(reconcileWorkflow).toContain(
      "git push origin HEAD:${{ github.ref_name }}",
    );
    expect(reconcileWorkflow).not.toContain("\n          git push\n");
    expect(reconcileWorkflow).not.toContain("TODO:");

    const dockerfile = await readFile(
      join(repo, "deploy", "Dockerfile"),
      "utf8",
    );
    expect(dockerfile).toContain("AS runtime");
    expect(dockerfile).toContain("AS standalone");
    expect(dockerfile).toContain("AS fleet");
    expect(dockerfile).toContain("ARG RUNTIME_IMAGE_TAG");
    expect(dockerfile).toContain(
      "deploy/runtime/${RUNTIME_IMAGE_TAG}/bun.lock",
    );
    expect(dockerfile).toContain(
      "bun install --production --frozen-lockfile --ignore-scripts",
    );
    expect(dockerfile).not.toContain("bun add");
    expect(dockerfile).toContain("EXPOSE 8080");
    expect(dockerfile).toContain('ENTRYPOINT ["/usr/bin/tini", "--"]');
    expect(dockerfile).toContain("http://127.0.0.1:8080/health/live");
    expect(dockerfile).toContain(
      'CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
    );

    const deployConfig = await readFile(
      join(repo, "deploy", "kamal", "deploy.yml"),
      "utf8",
    );
    expect(deployConfig).toContain("service: rover");
    expect(deployConfig).toContain("servers:");
    expect(deployConfig).toContain("web:");
    expect(deployConfig).not.toContain("primary_role:");
    expect(deployConfig).not.toContain("mcp:");
    expect(deployConfig).toContain("app_port: 8080");
    expect(deployConfig).toContain("path: /health/ready");
    expect(deployConfig).toContain("- <%= ENV['PREVIEW_DOMAIN'] %>");
    expect(deployConfig).toContain("- <%= ENV['WWW_DOMAIN'] %>");
    expect(deployConfig).toContain("/opt/brain-state:/data");
    expect(deployConfig).toContain("/opt/brain-config:/config");
    expect(deployConfig).toContain("/opt/brain-dist:/app/dist");
    expect(deployConfig).toContain("/opt/brain.yaml:/app/brain.yaml");
    expect(deployConfig).toContain("- ATPROTO_APP_PASSWORD");
    expect(deployConfig).not.toContain("- ATPROTO_IDENTIFIER");
    expect(deployConfig).toContain("- RESEND_API_KEY");
    expect(deployConfig).toContain("- MAIL_API_KEY");
    expect(deployConfig).toContain("- MAIL_FROM");
    expect(deployConfig).not.toContain("MCP_AUTH_TOKEN");

    const preDeployHookPath = join(repo, ".kamal", "hooks", "pre-deploy");
    const preDeployHook = await readFile(preDeployHookPath, "utf8");
    expect(preDeployHook).toContain("BRAIN_YAML_PATH");
    expect(preDeployHook).toContain("/opt/brain.yaml");
    const preDeployHookStat = await stat(preDeployHookPath);
    expect(preDeployHookStat.mode & 0o111).toBeGreaterThan(0);

    const operatorPlaybook = await readFile(
      join(repo, "docs", "operator-playbook.md"),
      "utf8",
    );
    expect(operatorPlaybook).toContain(".env.schema");
    expect(operatorPlaybook).toContain("single source of truth");
    expect(operatorPlaybook).toContain("pilot.yaml.brainVersion");
    expect(operatorPlaybook).toContain("users/<handle>/.env");
    expect(operatorPlaybook).toContain("final aggregation step");
    expect(operatorPlaybook).toContain("deploy/scripts/");
    expect(operatorPlaybook).toContain(
      "## Verified pre-deploy rollback snapshots",
    );
    expect(operatorPlaybook).toContain(
      "/opt/brain-state/backups/predeploy-<handle>-<target>-<UTC timestamp>/",
    );
    expect(operatorPlaybook).toContain("default retention is five");
    expect(operatorPlaybook).toContain("no automatic restore");
    expect(operatorPlaybook).toContain("`@rizom/ops` in `package.json`");
    expect(operatorPlaybook).toContain(
      "## Hosted site and theme package contract",
    );
    expect(operatorPlaybook).toContain("default-export `defineSite(...)`");
    expect(operatorPlaybook).toContain("site-mockup-migration.md");
    expect(operatorPlaybook).toContain("version: <exact-site-version>");
    expect(operatorPlaybook).toContain("themeVersion: <exact-theme-version>");
    expect(operatorPlaybook).not.toContain("imageContract");
    // Images are named by Brain version and site pins; promotion reuses the
    // canary image where the pins match.
    expect(operatorPlaybook).toContain("named by Brain version and site pins");
    expect(operatorPlaybook).toContain("reuses that image where their");
    expect(operatorPlaybook).toContain(
      "### Custom-package canary and rollback",
    );

    const userOnboarding = await readFile(
      join(repo, "docs", "user-onboarding.md"),
      "utf8",
    );
    expect(userOnboarding).toContain("Welcome to your brain");
    expect(userOnboarding).toContain("https://<handle>.rizom.ai/chat");
    expect(userOnboarding).toContain("https://<handle>.rizom.ai/");
    expect(userOnboarding).toContain("https://<handle>.rizom.ai/studio");
    expect(userOnboarding).toContain("asked to set a passkey");
    expect(userOnboarding).toContain("## What it is");
    expect(userOnboarding).toContain("## Your first five minutes");
    expect(userOnboarding).toContain("## Chat or Studio?");
    expect(userOnboarding).toContain("## Other interfaces and peer brains");
    expect(userOnboarding).toContain("## Connecting other tools");
    expect(userOnboarding).toContain("## Your access details");

    const readme = await readFile(join(repo, "README.md"), "utf8");
    expect(readme).toContain("brains-ops init");
    expect(readme).toContain("brains-ops render");
    expect(readme).toContain("brains-ops ssh-key:bootstrap");
    expect(readme).toContain("brains-ops cert:bootstrap <repo>");
    expect(readme).toContain("bun install");
    expect(readme).toContain("@rizom/ops");
    expect(readme).toContain(".env.schema");
    expect(readme).toContain("single source of truth");
    expect(readme).toContain("brain-${brainVersion}");
    expect(readme).not.toContain("imageContract");
    expect(readme).toContain("exact version pin");
    expect(readme).toContain("pilot.yaml.brainVersion");
    expect(readme).toContain("single operator-owned repo");
  });

  it("reconciles known stale generated deploy artifacts on rerun, but not a first-version deploy.yml", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);
    await writeFile(
      join(repo, "deploy", "kamal", "deploy.yml"),
      firstDeployYml,
    );
    const dockerfilePath = join(repo, "deploy", "Dockerfile");
    await writeFile(
      dockerfilePath,
      (await readFile(dockerfilePath, "utf8"))
        .replace("curl ca-certificates git tini", "curl ca-certificates git")
        .replace('ENTRYPOINT ["/usr/bin/tini", "--"]\n', "")
        .replace(
          'CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
          'CMD ["./node_modules/.bin/brain", "start"]',
        ),
    );

    await initPilotRepo(repo);

    const deployConfig = await readFile(
      join(repo, "deploy", "kamal", "deploy.yml"),
      "utf8",
    );
    // A deploy.yml from the first pilot version is no longer recognized.
    expect(deployConfig).toBe(firstDeployYml);
    expect(await readFile(dockerfilePath, "utf8")).toContain(
      'ENTRYPOINT ["/usr/bin/tini", "--"]',
    );
  });

  it("reconciles prior generated deploy scripts on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const watchdogPath = join(
      repo,
      "deploy",
      "scripts",
      "install-health-watchdog.ts",
    );
    const syncScriptPath = join(
      repo,
      "deploy",
      "scripts",
      "sync-content-repo.ts",
    );
    const canonicalWatchdog = await readFile(watchdogPath, "utf8");
    const canonicalSyncScript = await readFile(syncScriptPath, "utf8");

    // The pre-alpha.260 installer: no ownership-label constants, generic
    // service-label selection.
    const preLabelWatchdog = canonicalWatchdog
      .replace(/export const BRAIN_WATCHDOG_LABEL[^]*?\n\n/, "")
      .replace(
        "--filter label=${BRAIN_WATCHDOG_LABEL_FILTER}",
        "--filter label=service",
      );
    expect(preLabelWatchdog).toContain("--filter label=service");
    await writeFile(watchdogPath, preLabelWatchdog);
    await writeFile(
      syncScriptPath,
      `${canonicalSyncScript}\n// prior generated vintage\n`,
    );

    await initPilotRepo(repo);

    expect(await readFile(watchdogPath, "utf8")).toBe(canonicalWatchdog);
    expect(await readFile(syncScriptPath, "utf8")).toBe(canonicalSyncScript);
  });

  it("upgrades every stock decrypt script that predates TLS pair validation", async () => {
    const vintages = join(
      import.meta.dir,
      "fixtures",
      "decrypt-user-secrets-vintages",
    );
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const decryptPath = join(
      repo,
      "deploy",
      "scripts",
      "decrypt-user-secrets.ts",
    );
    const canonicalDecrypt = await readFile(decryptPath, "utf8");
    const names = (await readdir(vintages)).sort();
    expect(names).toHaveLength(5);

    for (const name of names) {
      const vintage = await readFile(join(vintages, name), "utf8");
      expect(vintage).toContain("assertPemShape");

      await writeFile(decryptPath, vintage);
      await initPilotRepo(repo);
      expect(await readFile(decryptPath, "utf8")).toBe(canonicalDecrypt);

      // An operator's edit to a prior vintage stays theirs.
      const customized = `${vintage}\n// operator-owned mapping\n`;
      await writeFile(decryptPath, customized);
      await initPilotRepo(repo);
      expect(await readFile(decryptPath, "utf8")).toBe(customized);
    }
  });

  it("reconciles the single-AI-key vintage of its generated files on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const decryptPath = join(
      repo,
      "deploy",
      "scripts",
      "decrypt-user-secrets.ts",
    );
    const envSchemaPath = join(repo, ".env.schema");
    const canonicalDecrypt = await readFile(decryptPath, "utf8");
    const canonicalEnvSchema = await readFile(envSchemaPath, "utf8");

    await writeFile(
      decryptPath,
      canonicalDecrypt
        .replace(
          'writeSecretGitHubEnv("OPENAI_API_KEY", secrets["openaiApiKey"]);',
          'writeSecretGitHubEnv("AI_API_KEY", secrets["aiApiKey"]);',
        )
        .replace(
          '"shared_openai_api_key_secret_name",\n  requireFlatValue(pilot, "openaiApiKey", "pilot.yaml"),',
          '"shared_ai_api_key_secret_name",\n  requireFlatValue(pilot, "aiApiKey", "pilot.yaml"),',
        ),
    );
    await writeFile(
      envSchemaPath,
      [
        "# Rover pilot instance env schema",
        "# This file is the single source of truth for required and sensitive deploy vars.",
        "# @defaultRequired=false @defaultSensitive=false",
        "# ----------",
        "",
        "# AI provider",
        "# Shared GitHub secret by default; a per-user override may come from the decrypted",
        "# users/<handle>.secrets.yaml.age file at deploy time.",
        "# @required @sensitive",
        "AI_API_KEY=",
        canonicalEnvSchema.slice(canonicalEnvSchema.indexOf("\n# Git sync\n")),
      ].join("\n"),
    );

    await initPilotRepo(repo);

    expect(await readFile(decryptPath, "utf8")).toBe(canonicalDecrypt);
    expect(await readFile(envSchemaPath, "utf8")).toBe(canonicalEnvSchema);
  });

  it("keeps operator-owned deploy script content on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const watchdogPath = join(
      repo,
      "deploy",
      "scripts",
      "install-health-watchdog.ts",
    );
    const operatorOwned = '#!/usr/bin/env bun\nconsole.log("custom");\n';
    await writeFile(watchdogPath, operatorOwned);

    await initPilotRepo(repo);

    expect(await readFile(watchdogPath, "utf8")).toBe(operatorOwned);
  });

  it("reconciles prior generated tooling workflows on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const workflowsDir = join(repo, ".github", "workflows");
    const toolingWorkflows = [
      "build.yml",
      "deploy.yml",
      "reconcile.yml",
      "upgrade.yml",
    ];
    const canonical = new Map<string, string>();
    for (const name of toolingWorkflows) {
      const path = join(workflowsDir, name);
      const content = await readFile(path, "utf8");
      canonical.set(name, content);
      await writeFile(path, `${content}\n# prior generated vintage\n`);
    }
    // The stress workflow is operator-tunable; a diverged copy stays theirs.
    const stressPath = join(workflowsDir, "directory-sync-stress.yml");
    const divergedStress = `${await readFile(stressPath, "utf8")}\n# operator tuning\n`;
    await writeFile(stressPath, divergedStress);
    const offboardPath = join(workflowsDir, "offboard.yml");
    const offboard = await readFile(offboardPath, "utf8");
    expect(offboard).toContain("HCLOUD_PROJECT: ${{ vars.HCLOUD_PROJECT }}");
    expect(offboard).toContain("actions: read");
    expect(offboard).toContain("GH_TOKEN: ${{ github.token }}");
    expect(offboard).not.toContain("git pull --rebase");
    const guard = "    if: github.ref == 'refs/heads/main'";
    expect(offboard).toContain(guard);
    const disabled = offboard.replace(guard, "    if: ${{ false }}");
    await writeFile(offboardPath, disabled);
    const provisionPath = join(workflowsDir, "provision.yml");
    const held = (await readFile(provisionPath, "utf8")).replace(
      /^ {4}if: github\.ref.*$/m,
      "    if: ${{ false }}",
    );
    expect(held).toContain("if: ${{ false }}");
    await writeFile(provisionPath, held);

    await initPilotRepo(repo);
    expect(await readFile(offboardPath, "utf8")).toBe(disabled);
    expect(await readFile(provisionPath, "utf8")).toBe(held);
    await writeFile(offboardPath, offboard.replace(`${guard}\n`, ""));
    await initPilotRepo(repo);
    expect(await readFile(offboardPath, "utf8")).toBe(offboard);

    for (const name of toolingWorkflows) {
      expect(await readFile(join(workflowsDir, name), "utf8")).toBe(
        canonical.get(name) ?? "",
      );
    }
    expect(await readFile(stressPath, "utf8")).toBe(divergedStress);
  });

  it("gives Deploy an operator-confirmed skip of the predeploy backup, which a rerun keeps", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const deployPath = join(repo, ".github", "workflows", "deploy.yml");
    const canonical = await readFile(deployPath, "utf8");
    const workflow = z
      .object({
        on: z.object({
          workflow_dispatch: z.object({
            inputs: z.record(z.string(), z.unknown()),
          }),
        }),
        jobs: z.object({
          deploy: z.object({
            steps: z.array(
              z.looseObject({
                name: z.string().optional(),
                if: z.string().optional(),
              }),
            ),
          }),
        }),
      })
      .parse(parseYaml(canonical));

    // Off by default and only on a dispatched run: push and workflow_run
    // deploys carry no inputs, so their backup always runs.
    expect(
      workflow.on.workflow_dispatch.inputs["skip_predeploy_backup"],
    ).toEqual({
      description:
        "Skip the predeploy backup, operator-confirmed, when the running runtime cannot go idle; its last verified backup stands",
      required: false,
      type: "boolean",
      default: false,
    });
    const gated = workflow.jobs.deploy.steps.filter((step) =>
      step.if?.includes("skip_predeploy_backup"),
    );
    expect(gated.map((step) => [step.name, step.if])).toEqual([
      [
        "Create verified predeploy backup",
        "${{ !inputs.skip_predeploy_backup }}",
      ],
    ]);

    const operatorPlaybook = await readFile(
      join(repo, "docs", "operator-playbook.md"),
      "utf8",
    );
    expect(operatorPlaybook).toContain("-f skip_predeploy_backup=true");

    // A prior vintage without the input is refreshed to one that has it.
    const withoutSkip = canonical
      .replace(/\n {6}skip_predeploy_backup:\n(?: {8}.*\n)+/, "\n")
      .replace("        if: ${{ !inputs.skip_predeploy_backup }}\n", "");
    expect(withoutSkip).not.toContain("skip_predeploy_backup");
    await writeFile(deployPath, withoutSkip);

    await initPilotRepo(repo);

    expect(await readFile(deployPath, "utf8")).toBe(canonical);
  });

  it("keeps first-run example content deleted by the operator on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const firstRunOnly = [
      join(repo, "users", "alice.yaml"),
      join(repo, "cohorts", "cohort-1.yaml"),
      join(repo, "docs", "canonical-crossover-record.md"),
    ];
    for (const path of firstRunOnly) {
      expect(existsSync(path)).toBeTrue();
      await rm(path);
    }
    const workflowPath = join(repo, ".github", "workflows", "deploy.yml");
    await rm(workflowPath);

    await initPilotRepo(repo);

    for (const path of firstRunOnly) {
      expect(existsSync(path)).toBeFalse();
    }
    // Infrastructure files are still restored when missing.
    expect(existsSync(workflowPath)).toBeTrue();
  });

  it("reports nothing kept when a rerun finds the scaffold as generated", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    expect(await initPilotRepo(repo)).toEqual({ keptFiles: [] });
    expect(await initPilotRepo(repo)).toEqual({ keptFiles: [] });
    expect(describeKeptScaffold({ keptFiles: [] })).toEqual([]);
  });

  it("names each edited scaffold file a rerun keeps, and packageManager drift", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    await initPilotRepo(repo);

    // Files with no known earlier vintage: once edited, a rerun keeps them.
    const edited = [
      ".github/actions/varlock-env/action.yml",
      ".github/workflows/offboard-backups.yml",
      "deploy/scripts/verify-runtime-image.ts",
      "docs/operator-playbook.md",
    ];
    const edits = await Promise.all(
      edited.map(async (path) => {
        const content = `${await readFile(join(repo, path), "utf8")}\n# operator edit\n`;
        await writeFile(join(repo, path), content);
        return [path, content] as const;
      }),
    );
    // The operator's own configuration is expected to differ.
    await writeFile(
      join(repo, "pilot.yaml"),
      `${await readFile(join(repo, "pilot.yaml"), "utf8")}# tuned\n`,
    );
    const manifestPath = join(repo, "package.json");
    const manifest = await readFile(manifestPath, "utf8");
    const scaffoldPackageManager = `bun@${Bun.version}`;
    await writeFile(
      manifestPath,
      manifest.replace(scaffoldPackageManager, "bun@1.4.0"),
    );

    const result = await initPilotRepo(repo);

    expect(result).toEqual({
      keptFiles: edited,
      packageManager: {
        current: "bun@1.4.0",
        scaffold: scaffoldPackageManager,
      },
    });
    for (const [path, content] of edits) {
      expect(await readFile(join(repo, path), "utf8")).toBe(content);
    }
    expect(await readFile(manifestPath, "utf8")).toContain('"bun@1.4.0"');

    const report = describeKeptScaffold(result);
    for (const path of edited) expect(report).toContain(`  ${path}`);
    expect(report.join("\n")).toContain(
      `packageManager bun@1.4.0; this version scaffolds ${scaffoldPackageManager}`,
    );
    expect(report.join("\n")).toContain("bun x brains-ops init <empty-dir>");
    expect(report.join("\n")).not.toContain("pilot.yaml");
  });

  it("scaffolds an Upgrade workflow that stages tooling bumps as PRs", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const upgradeWorkflow = await readFile(
      join(repo, ".github", "workflows", "upgrade.yml"),
      "utf8",
    );
    expect(upgradeWorkflow).toContain("workflow_dispatch:");
    expect(upgradeWorkflow).toContain("schedule:");
    expect(upgradeWorkflow).toContain("bunx brains-ops upgrade .");
    // The job's own Actions token stays read-only; write access arrives only
    // through the App token. Asserted structurally so reindenting the template
    // cannot quietly turn this check into a no-op.
    const upgradeManifest = upgradeManifestSchema.parse(
      parseYaml(upgradeWorkflow),
    );
    expect(upgradeManifest.permissions).toEqual({ contents: "read" });

    expect(upgradeWorkflow).toContain("actions/create-github-app-token@v2");
    expect(upgradeWorkflow).toContain("persist-credentials: false");
    expect(upgradeWorkflow).toContain("app-id: ${{ vars.OPS_UPGRADE_APP_ID }}");
    expect(upgradeWorkflow).toContain(
      "private-key: ${{ secrets.OPS_UPGRADE_APP_PRIVATE_KEY }}",
    );
    expect(upgradeWorkflow).toContain("permission-contents: write");
    expect(upgradeWorkflow).toContain("permission-pull-requests: write");
    expect(upgradeWorkflow).toContain("permission-workflows: write");
    // An unconfigured pilot must fail with a pointer to the playbook, not with
    // an opaque token-minting error on every scheduled run.
    expect(upgradeWorkflow).toContain("APP_ID: ${{ vars.OPS_UPGRADE_APP_ID }}");
    // A missing repository secret must fail before checkout, not after the
    // freshly installed package has already refreshed the scaffold.
    expect(upgradeWorkflow).toContain(
      "HAS_PRIVATE_KEY: ${{ secrets.OPS_UPGRADE_APP_PRIVATE_KEY != '' }}",
    );
    expect(upgradeWorkflow).toContain("docs/operator-playbook.md");
    expect(upgradeWorkflow).toContain(
      "GH_TOKEN: ${{ steps.upgrade-token.outputs.token }}",
    );
    expect(upgradeWorkflow).not.toContain("GH_TOKEN: ${{ github.token }}");
    const upgradeSteps = upgradeManifest.jobs.upgrade.steps;
    expect(
      upgradeSteps.findIndex((step) => step.id === "upgrade-token"),
    ).toBeGreaterThan(
      upgradeSteps.findIndex(
        (step) => step.name === "Upgrade operator tooling",
      ),
    );
    const guardIndex = upgradeSteps.findIndex(
      (step) => step.name === "Require upgrade App configuration",
    );
    expect(guardIndex).toBeGreaterThanOrEqual(0);
    expect(guardIndex).toBeLessThan(
      upgradeSteps.findIndex((step) =>
        step.uses?.startsWith("actions/checkout"),
      ),
    );
    // The upgrade step executes freshly published @rizom/ops code, so no
    // credential may be persisted into .git/config by checkout and the App
    // token must not exist until that code has finished.
    expect(upgradeWorkflow).not.toContain(
      "token: ${{ steps.upgrade-token.outputs.token }}",
    );
    expect(upgradeWorkflow).toContain(
      '"https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"',
    );
    // An existing PR is detected explicitly; `|| echo` would also swallow a
    // permissions or rate-limit failure and still report success.
    expect(upgradeWorkflow).toContain("gh pr list --head");
    expect(upgradeWorkflow).not.toContain("|| echo");
    expect(upgradeWorkflow).toContain("gh pr create");
    // Untracked files count as changes too — porcelain, not diff.
    expect(upgradeWorkflow).toContain("git status --porcelain");
  });

  it("upgrades the prior fleet SSH paths without rewriting operator enrollment", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    await initPilotRepo(repo);
    const pin = join(repo, "deploy/hosts/test.json");
    await mkdir(dirname(pin), { recursive: true });
    await writeFile(pin, "operator-owned");
    const paths = [
      ".github/workflows/deploy.yml",
      ".kamal/hooks/pre-deploy",
      "deploy/kamal/deploy.yml",
      "deploy/scripts/create-predeploy-backup.ts",
    ];
    for (const path of paths) {
      const file = join(repo, path);
      const current = await readFile(file, "utf8");
      const old = current
        .replace(/\nssh:\n {2}config: .*\n {2}forward_agent: false\n/, "")
        .replace("\nservers:\n", "\nservers:\n  # custom rollout\n")
        .replace(
          /scp -F "[^"\n]+" /,
          "scp -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null ",
        )
        .replaceAll("BRAIN_SSH_CONFIG", "OLD_SSH_CONFIG");
      expect(old).not.toEqual(current);
      await writeFile(file, old);
    }
    await initPilotRepo(repo);
    for (const path of paths) {
      const source = await readFile(join(repo, path), "utf8");
      expect(source).toContain("BRAIN_SSH_CONFIG");
      expect(source).not.toMatch(
        /StrictHostKeyChecking[= ]no|ssh-keyscan|KnownHostsFile[= ]\/dev\/null/,
      );
    }
    expect(
      await readFile(join(repo, "deploy/kamal/deploy.yml"), "utf8"),
    ).toContain("# custom rollout");
    expect(await readFile(pin, "utf8")).toBe("operator-owned");
  });

  it("reconciles generated ATProto deploy env artifacts on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const envSchemaPath = join(repo, ".env.schema");
    const deployConfigPath = join(repo, "deploy", "kamal", "deploy.yml");
    const decryptScriptPath = join(
      repo,
      "deploy",
      "scripts",
      "decrypt-user-secrets.ts",
    );

    await writeFile(
      envSchemaPath,
      (await readFile(envSchemaPath, "utf8")).replace(
        "\n# AT Protocol publishing/discovery (optional, per-user)\n# Comes from the decrypted users/<handle>.secrets.yaml.age file when configured.\n# @sensitive\nATPROTO_APP_PASSWORD=\n",
        "\n",
      ),
    );
    await writeFile(
      deployConfigPath,
      (await readFile(deployConfigPath, "utf8")).replace(
        "    - ATPROTO_APP_PASSWORD\n",
        "",
      ),
    );
    await writeFile(
      decryptScriptPath,
      (await readFile(decryptScriptPath, "utf8")).replace(
        'writeSecretGitHubEnv("ATPROTO_APP_PASSWORD", secrets["atprotoAppPassword"]);\n',
        "",
      ),
    );

    await initPilotRepo(repo);

    expect(await readFile(envSchemaPath, "utf8")).toContain(
      "ATPROTO_APP_PASSWORD=",
    );
    expect(await readFile(deployConfigPath, "utf8")).toContain(
      "- ATPROTO_APP_PASSWORD",
    );
    expect(await readFile(decryptScriptPath, "utf8")).toContain(
      'writeSecretGitHubEnv("ATPROTO_APP_PASSWORD"',
    );
  });

  it("adds the per-user Resend key to a fleet generated before it existed", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const envSchemaPath = join(repo, ".env.schema");
    const deployConfigPath = join(repo, "deploy", "kamal", "deploy.yml");
    const decryptScriptPath = join(
      repo,
      "deploy",
      "scripts",
      "decrypt-user-secrets.ts",
    );
    const withoutResend = async (
      path: string,
      snippet: string,
    ): Promise<void> => {
      const current = await readFile(path, "utf8");
      expect(current).toContain(snippet);
      await writeFile(path, current.replace(snippet, ""));
    };

    await withoutResend(
      envSchemaPath,
      "\n# Resend newsletter delivery (optional, per-user)\n# Comes from the decrypted users/<handle>.secrets.yaml.age file when configured.\n# @sensitive\nRESEND_API_KEY=\n",
    );
    await withoutResend(deployConfigPath, "    - RESEND_API_KEY\n");
    await withoutResend(
      decryptScriptPath,
      '// Per-user Resend key for the newsletter (optional; from the user\'s encrypted\n// secrets file). It grants its whole Resend account, so it is never shared.\nwriteSecretGitHubEnv("RESEND_API_KEY", secrets["resendApiKey"]);\n',
    );

    await initPilotRepo(repo);

    expect(await readFile(envSchemaPath, "utf8")).toContain("RESEND_API_KEY=");
    expect(await readFile(deployConfigPath, "utf8")).toContain(
      "- RESEND_API_KEY",
    );
    expect(await readFile(decryptScriptPath, "utf8")).toContain(
      'writeSecretGitHubEnv("RESEND_API_KEY", secrets["resendApiKey"]);',
    );
  });

  it("drops the LinkedIn app's secret from a fleet generated while it was a deploy secret", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    await initPilotRepo(repo);

    const added: Array<[string, string, string]> = [
      [
        join(repo, ".env.schema"),
        "\nRESEND_API_KEY=\n",
        "\n# LinkedIn publishing app (optional, per-user)\n# Comes from the decrypted users/<handle>.secrets.yaml.age file when configured.\n# @sensitive\nLINKEDIN_PUBLISHING_CLIENT_SECRET=\n",
      ],
      [
        join(repo, "deploy", "kamal", "deploy.yml"),
        "    - RESEND_API_KEY\n",
        "    - LINKEDIN_PUBLISHING_CLIENT_SECRET\n",
      ],
      [
        join(repo, "deploy", "scripts", "decrypt-user-secrets.ts"),
        'writeSecretGitHubEnv("RESEND_API_KEY", secrets["resendApiKey"]);\n',
        '// Secret of the LinkedIn app the user\'s brain publishes with (optional; from\n// the user\'s encrypted secrets file).\nwriteSecretGitHubEnv(\n  "LINKEDIN_PUBLISHING_CLIENT_SECRET",\n  secrets["linkedinPublishingClientSecret"],\n);\n',
      ],
    ];
    const canonical = await Promise.all(
      added.map(([path]) => readFile(path, "utf8")),
    );
    for (const [path, after, snippet] of added) {
      const current = await readFile(path, "utf8");
      expect(current).toContain(after);
      await writeFile(
        path,
        current.replace(after, () => after + snippet),
      );
    }

    await initPilotRepo(repo);

    expect(
      await Promise.all(added.map(([path]) => readFile(path, "utf8"))),
    ).toEqual(canonical);
  });

  it("adds each brain's encryption key to a fleet generated before it existed", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);

    const envSchemaPath = join(repo, ".env.schema");
    const deployConfigPath = join(repo, "deploy", "kamal", "deploy.yml");
    const decryptScriptPath = join(
      repo,
      "deploy",
      "scripts",
      "decrypt-user-secrets.ts",
    );
    const reconcilePath = join(repo, ".github", "workflows", "reconcile.yml");
    const without = async (path: string, snippet: string): Promise<void> => {
      const current = await readFile(path, "utf8");
      expect(current).toContain(snippet);
      await writeFile(path, current.replace(snippet, ""));
    };

    await without(
      envSchemaPath,
      "\n# The brain's own encryption key, for account settings and the Matrix keys it holds\n# brains-ops secrets:ensure-keys keeps it in users/<handle>.secrets.yaml.age.\n# @sensitive\nBRAIN_ENCRYPTION_KEY=\n",
    );
    await without(deployConfigPath, "    - BRAIN_ENCRYPTION_KEY\n");
    await without(
      decryptScriptPath,
      '// The brain\'s own encryption key, which secrets:ensure-keys generates.\nwriteSecretGitHubEnv("BRAIN_ENCRYPTION_KEY", secrets["brainEncryptionKey"]);\n',
    );

    await initPilotRepo(repo);

    expect(await readFile(envSchemaPath, "utf8")).toContain(
      "BRAIN_ENCRYPTION_KEY=",
    );
    expect(await readFile(deployConfigPath, "utf8")).toContain(
      "- BRAIN_ENCRYPTION_KEY",
    );
    expect(await readFile(decryptScriptPath, "utf8")).toContain(
      'secrets["brainEncryptionKey"]',
    );
    const reconcile = await readFile(reconcilePath, "utf8");
    expect(reconcile).toContain("brains-ops secrets:ensure-keys");
    expect(reconcile).toContain(
      "AGE_SECRET_KEY: ${{ secrets.AGE_SECRET_KEY }}",
    );
  });

  it("reconciles stale deploy volume mounts on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);
    await writeFile(
      join(repo, "deploy", "kamal", "deploy.yml"),
      staleDeployYml,
    );

    await initPilotRepo(repo);

    const deployConfig = await readFile(
      join(repo, "deploy", "kamal", "deploy.yml"),
      "utf8",
    );
    expect(deployConfig).toContain("/opt/brain-state:/data");
    expect(deployConfig).toContain("/opt/brain-config:/config");
    expect(deployConfig).toContain("/opt/brain-dist:/app/dist");
    expect(deployConfig).toContain("/opt/brain-data:/app/brain-data");
    expect(deployConfig).toContain("/opt/brain.yaml:/app/brain.yaml");
  });

  it("preserves custom deploy artifacts on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await initPilotRepo(repo);
    await writeFile(
      join(repo, "deploy", "kamal", "deploy.yml"),
      "service: custom\nimage: custom/image\n",
    );
    await writeFile(join(repo, "deploy", "Dockerfile"), "FROM scratch\n");

    await initPilotRepo(repo);

    expect(
      await readFile(join(repo, "deploy", "kamal", "deploy.yml"), "utf8"),
    ).toBe("service: custom\nimage: custom/image\n");
    expect(await readFile(join(repo, "deploy", "Dockerfile"), "utf8")).toBe(
      "FROM scratch\n",
    );
  });

  it("preserves existing human-edited files on rerun", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");

    await mkdir(repo, { recursive: true });
    await writeFile(
      join(repo, "pilot.yaml"),
      "brainVersion: 0.1.1-alpha.99\nbundleContract: capability-bundles-v1\ngithubOrg: custom-org\ncontentRepoPrefix: rover-\ndomainSuffix: .rizom.ai\nbundles:\n  - core\nopenaiApiKey: CUSTOM_AI_API_KEY\ngitSyncToken: CUSTOM_GIT_SYNC_TOKEN\ncontentRepoAdminToken: CUSTOM_CONTENT_REPO_ADMIN_TOKEN\nagePublicKey: age1custompublickey\n",
    );

    await initPilotRepo(repo);

    const pilotYaml = await readFile(join(repo, "pilot.yaml"), "utf8");
    expect(pilotYaml).toContain("githubOrg: custom-org");
    expect(pilotYaml).toContain("openaiApiKey: CUSTOM_AI_API_KEY");
    expect(pilotYaml).not.toContain("<github-org>");
    expect(existsSync(join(repo, "views", "users.md"))).toBe(true);
  });

  it("resolve-deploy-handles returns the dispatched handle", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await writeFile(outputPath, "");

    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "workflow_dispatch",
          HANDLE_INPUT: "alice",
          GITHUB_OUTPUT: outputPath,
        },
      },
    );

    const output = await readFile(outputPath, "utf8");
    expect(output).toContain('handles_json=["alice"]');
  });

  it("resolve-deploy-handles returns changed user handles for push events", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await initializeGitRepo(repo);
    const beforeSha = await commitAll(repo, "initial");

    await mkdir(join(repo, "users", "alice"), { recursive: true });
    await writeFile(
      join(repo, "users", "alice", ".env"),
      "BRAIN_VERSION=0.1.1-alpha.14\n",
    );
    const currentSha = await commitAll(repo, "add alice env");
    await writeFile(outputPath, "");

    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          BEFORE_SHA: beforeSha,
          GITHUB_SHA: currentSha,
          GITHUB_OUTPUT: outputPath,
        },
      },
    );

    const output = await readFile(outputPath, "utf8");
    expect(output).toContain('handles_json=["alice"]');
  });

  it("resolve-deploy-handles ignores generated-file deletions for retired users", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await mkdir(join(repo, "users", "alice"), { recursive: true });
    await writeFile(join(repo, "users", "alice", ".env"), "generated\n");
    await initializeGitRepo(repo);
    const beforeSha = await commitAll(repo, "deployed alice");

    await rm(join(repo, "users", "alice.yaml"));
    await rm(join(repo, "users", "alice"), { recursive: true });
    const currentSha = await commitAll(repo, "retire alice");
    await writeFile(outputPath, "");

    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          BEFORE_SHA: beforeSha,
          GITHUB_SHA: currentSha,
          GITHUB_OUTPUT: outputPath,
        },
      },
    );

    expect(await readFile(outputPath, "utf8")).toContain("handles_json=[]");
  });

  it("resolve-deploy-handles deploys the reconciled brain.yaml, not the raw registry file", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await initializeGitRepo(repo);
    const beforeSha = await commitAll(repo, "initial");

    // A raw users/<handle>.yaml registry edit does NOT trigger a deploy handle
    // on its own: it flows through Build (image) + Reconcile, and it is the
    // regenerated users/<handle>/brain.yaml that deploys. This ordering keeps a
    // deploy from running against stale config before reconcile catches up.
    await writeFile(
      join(repo, "users", "alice.yaml"),
      `handle: alice\ndiscord:\n  enabled: false\nsiteOverride:\n  package: "@rizom/site-docs"\n  version: 0.2.0-alpha.136\n`,
    );
    const registrySha = await commitAll(repo, "update alice site package");
    await writeFile(outputPath, "");
    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          BEFORE_SHA: beforeSha,
          GITHUB_SHA: registrySha,
          GITHUB_OUTPUT: outputPath,
        },
      },
    );
    expect(await readFile(outputPath, "utf8")).toContain("handles_json=[]");

    // Reconcile's output — users/<handle>/brain.yaml — is what resolves the
    // handle and triggers the deploy.
    await mkdir(join(repo, "users", "alice"), { recursive: true });
    await writeFile(
      join(repo, "users", "alice", "brain.yaml"),
      "version: 0.2.0-alpha.136\n",
    );
    const reconciledSha = await commitAll(repo, "reconcile alice brain.yaml");
    await writeFile(outputPath, "");
    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          BEFORE_SHA: registrySha,
          GITHUB_SHA: reconciledSha,
          GITHUB_OUTPUT: outputPath,
        },
      },
    );
    expect(await readFile(outputPath, "utf8")).toContain(
      'handles_json=["alice"]',
    );
  });

  it("resolve-deploy-handles returns changed user handles for workflow_run events", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await initializeGitRepo(repo);
    const beforeSha = await commitAll(repo, "initial");

    await mkdir(join(repo, "users", "alice"), { recursive: true });
    await writeFile(
      join(repo, "users", "alice", ".env"),
      "BRAIN_VERSION=0.1.1-alpha.14\n",
    );
    await commitAll(repo, "add alice env");
    await writeFile(outputPath, "");

    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "workflow_run",
          BEFORE_SHA: beforeSha,
          GITHUB_OUTPUT: outputPath,
        },
      },
    );

    const output = await readFile(outputPath, "utf8");
    expect(output).toContain('handles_json=["alice"]');
  });

  it("resolve-deploy-handles returns changed user handles for generated content seed updates", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await initializeGitRepo(repo);
    const beforeSha = await commitAll(repo, "initial");

    await mkdir(join(repo, "users", "alice", "content", "anchor-profile"), {
      recursive: true,
    });
    await writeFile(
      join(
        repo,
        "users",
        "alice",
        "content",
        "anchor-profile",
        "anchor-profile.md",
      ),
      "---\nname: Alice Example\nkind: person\n---\n",
    );
    const currentSha = await commitAll(repo, "seed alice anchor profile");
    await writeFile(outputPath, "");

    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          BEFORE_SHA: beforeSha,
          GITHUB_SHA: currentSha,
          GITHUB_OUTPUT: outputPath,
        },
      },
    );

    const output = await readFile(outputPath, "utf8");
    expect(output).toContain('handles_json=["alice"]');
  });

  it("resolve-deploy-handles returns no handles for contract-only push events", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await initializeGitRepo(repo);
    const beforeSha = await commitAll(repo, "initial");

    await writeFile(
      join(repo, "deploy", "kamal", "deploy.yml"),
      "service: rover\nimage: contract-only-change\n",
    );
    const currentSha = await commitAll(repo, "contract-only change");
    await writeFile(outputPath, "");

    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          BEFORE_SHA: beforeSha,
          GITHUB_SHA: currentSha,
          GITHUB_OUTPUT: outputPath,
        },
      },
    );

    const output = await readFile(outputPath, "utf8");
    expect(output).toContain("handles_json=[]");
  });

  it("resolve-deploy-handles handles first-push zero before sha", async () => {
    const root = await createTempDir("brains-ops-init-");
    const repo = join(root, "rover-pilot");
    const outputPath = join(root, "github-output.txt");

    await initPilotRepo(repo);
    await linkOpsPackage(repo);
    await initializeGitRepo(repo);
    await commitAll(repo, "initial");

    await writeFile(outputPath, "");

    await runProcessOrThrow(
      [process.execPath, "deploy/scripts/resolve-deploy-handles.ts"],
      {
        cwd: repo,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: "push",
          BEFORE_SHA: "0000000000000000000000000000000000000000",
          GITHUB_SHA: (
            await runProcessOrThrow(["git", "rev-parse", "HEAD"], { cwd: repo })
          ).trim(),
          GITHUB_OUTPUT: outputPath,
        },
      },
    );

    const output = await readFile(outputPath, "utf8");
    expect(output).toContain("handles_json=[]");
  });
});

async function initializeGitRepo(repo: string): Promise<void> {
  await runProcessOrThrow(["git", "init", "-b", "main"], { cwd: repo });
  await runProcessOrThrow(["git", "config", "user.name", "Test User"], {
    cwd: repo,
  });
  await runProcessOrThrow(["git", "config", "user.email", "test@example.com"], {
    cwd: repo,
  });
}

async function commitAll(repo: string, message: string): Promise<string> {
  await runProcessOrThrow(["git", "add", "."], { cwd: repo });
  await runProcessOrThrow(["git", "commit", "-m", message], { cwd: repo });
  return (
    await runProcessOrThrow(["git", "rev-parse", "HEAD"], { cwd: repo })
  ).trim();
}
