export interface DeployWorkflowTemplateOptions {
  secretNames: string[];
  bootstrapSecrets: string[];
}

export interface PreDeployHookTemplateOptions {
  deployConfigPath?: string;
  brainYamlPath?: string;
}

export function renderPreDeployHook(
  options: PreDeployHookTemplateOptions = {},
): string {
  const deployConfigPath = options.deployConfigPath ?? "config/deploy.yml";
  const brainYamlPath = options.brainYamlPath ?? "brain.yaml";

  return `#!/usr/bin/env bash
set -euo pipefail

BRAIN_FILE="${brainYamlPath}"
SSH_USER="$(ruby -e 'require "yaml"; config = YAML.load_file("${deployConfigPath}") || {}; puts(config.dig("ssh", "user") || "root")')"
IFS=',' read -ra HOSTS <<< "$KAMAL_HOSTS"
for host in "\${HOSTS[@]}"; do
  scp -F "\${BRAIN_SSH_CONFIG:?Verify the deployment host first}" "$BRAIN_FILE" "\${SSH_USER}@\${host}:/opt/brain.yaml"
done
`;
}

export function renderExtractBrainConfigScript(): string {
  return `#!/usr/bin/env ruby
require "yaml"

config = YAML.load_file("brain.yaml") || {}
brain_model = config["brain"]
brain_domain = config["domain"]

raise "Missing brain in brain.yaml" if brain_model.nil? || brain_model.to_s.strip.empty?
raise "Missing domain in brain.yaml" if brain_domain.nil? || brain_domain.to_s.strip.empty?

brain_domain = brain_domain.to_s.strip
# The models a local runtime serves: brain.yaml's local: models, unprefixed.
local_models = [config["embeddingModel"], config["model"], config["answerModel"], config["visionModel"]]
  .map(&:to_s)
  .select { |model| model.start_with?("local:") }
  .map { |model| model.delete_prefix("local:") }
  .uniq
  .join(",")
# The brain's own Matrix homeserver runs beside it with the matrix bundle.
matrix_enabled = Array(config["bundles"]).map(&:to_s).include?("matrix")
labels = brain_domain.split(".")
preview_domain = "preview.#{brain_domain}"
www_domain = if labels.length == 2
  "www.#{brain_domain}"
else
  ""
end

github_env = ENV["GITHUB_ENV"]
raise "Missing GITHUB_ENV" if github_env.nil? || github_env.empty?

instance_name = ENV["INSTANCE_NAME"]
if instance_name.nil? || instance_name.empty?
  instance_name = File.basename(Dir.pwd)
end

registry_username = ENV["GITHUB_REPOSITORY_OWNER"]
raise "Missing GITHUB_REPOSITORY_OWNER" if registry_username.nil? || registry_username.empty?

repository = ENV["GITHUB_REPOSITORY"]
raise "Missing GITHUB_REPOSITORY" if repository.nil? || repository.empty?
repository_name = repository.split("/", 2).last
raise "Missing repository name" if repository_name.nil? || repository_name.empty?

# GHCR names are lowercase only; the publish workflow pushes this same name.
image_repository = "ghcr.io/#{registry_username}/#{repository_name}".downcase

File.open(github_env, "a") do |file|
  file.puts("INSTANCE_NAME=#{instance_name}")
  file.puts("BRAIN_MODEL=#{brain_model}")
  file.puts("BRAIN_DOMAIN=#{brain_domain}")
  file.puts("PREVIEW_DOMAIN=#{preview_domain}")
  file.puts("WWW_DOMAIN=#{www_domain}")
  file.puts("IMAGE_REPOSITORY=#{image_repository}")
  file.puts("REGISTRY_USERNAME=#{registry_username}")
  file.puts("LOCAL_MODELS=#{local_models}")
  file.puts("MATRIX_ENABLED=#{matrix_enabled}")
end
`;
}

/**
 * The GHCR image for a GitHub `owner/name` repository. GHCR accepts only
 * lowercase names, and docker/metadata-action lowercases the image it pushes,
 * so every script that pulls or probes the image must lowercase it too.
 */
export function ghcrImageRepository(githubRepository: string): string {
  return `ghcr.io/${githubRepository.toLowerCase()}`;
}

export function renderPublishImageWorkflow(): string {
  return `name: Publish Image

on:
  push:
    branches: ["main"]
  workflow_dispatch:

permissions:
  contents: read
  packages: write

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with:
          ref: \${{ github.sha }}

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v4

      - name: Extract image metadata
        id: meta
        uses: docker/metadata-action@v6
        with:
          images: ghcr.io/\${{ github.repository_owner }}/\${{ github.event.repository.name }}
          tags: |
            type=raw,value=latest
            type=raw,value=\${{ github.sha }}

      - name: Log in to GHCR
        uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}

      - name: Build and push image
        uses: docker/build-push-action@v7
        with:
          context: .
          file: deploy/Dockerfile
          target: standalone
          push: true
          tags: \${{ steps.meta.outputs.tags }}
          labels: |
            \${{ steps.meta.outputs.labels }}
            service=brain
`;
}

/**
 * The operator-confirmed skip of the verified predeploy snapshot, for a
 * runtime whose own startup work keeps its job queue busy and so never
 * passes the idle gate. It is a `workflow_dispatch` input, off by default:
 * a deploy started by a push or another workflow carries no inputs, so its
 * snapshot always runs. Both Deploy workflows (a standalone brain's, which
 * `renderDeployWorkflow` renders, and the rover-pilot template's) use these
 * lines verbatim, the input under `workflow_dispatch.inputs` and the
 * condition on the "Create verified predeploy backup" step.
 */
export const predeployBackupSkipInput = `      skip_predeploy_backup:
        description: Skip the predeploy backup, operator-confirmed, when the running runtime cannot go idle; its last verified backup stands
        required: false
        type: boolean
        default: false`;

export const predeployBackupSkipCondition =
  "        if: ${{ !inputs.skip_predeploy_backup }}";

/** Off by default: a deploy Publish Image started carries no inputs. */
const moveToBackupVolumeInput = `      move_to_backup_volume:
        description: Move the running brain into a volume for live backups; it is down for the last part of the copy
        required: false
        type: boolean
        default: false`;

function secretsEnv(names: string[]): string {
  return names
    .map((name) => `          ${name}: \${{ secrets.${name} }}`)
    .join("\n");
}

export const installKamal = `      - uses: ruby/setup-ruby@v1
        with:
          ruby-version: '3.3'

      - name: Install Kamal
        run: |
          export BUNDLE_GEMFILE="$RUNNER_TEMP/Gemfile"
          echo "BUNDLE_GEMFILE=$BUNDLE_GEMFILE" >> "$GITHUB_ENV"
          cat > "$BUNDLE_GEMFILE" <<'GEMS'
          source "https://rubygems.org"
          gem "kamal", "2.12.0"
          gem "net-ssh", "7.3.10"
          gem "sshkit", "1.25.1"
          GEMS
          bundle install`;

/**
 * What a step adds to a command that prints a server's logs. Kamal prints the
 * whole log of a brain that did not become healthy, and a workflow log can be
 * public. The step needs `shell: bash`: only then does GitHub set `pipefail`,
 * without which the step succeeds when the command failed.
 */
export const throughDeployLog = "2>&1 | bun deploy/scripts/deploy-log.ts";

/** The state of a server after a failed deploy, for both Deploy workflows. */
export const serverState: string = `          ssh -F "$BRAIN_SSH_CONFIG" "$SSH_USER@$SERVER_IP" '
            docker ps --all --format "table {{.Names}}\\t{{.Image}}\\t{{.Status}}"
            echo "--- kamal-proxy messages ---"
            docker logs --since 1h kamal-proxy 2>&1 | grep -v "\\"msg\\":\\"Request\\"" | tail -n 50
          ' ${throughDeployLog}`;

export function renderProvisionWorkflow(
  options: DeployWorkflowTemplateOptions,
): string {
  return `name: Provision new server
on:
  workflow_dispatch:
    inputs:
      confirmation:
        description: Type create:<repository-name> to create a new billable server
        required: true
        type: string
permissions:
  contents: read
concurrency: provision-\${{ github.repository }}
jobs:
  provision:
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    # Server creation waits at most five minutes for the machine to run.
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v5
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile --ignore-scripts
      - name: Create an untrusted server without deploying
        env:
${secretsEnv(options.secretNames)}
          INSTANCE_NAME: \${{ github.event.repository.name }}
          CONFIRM_PROVISION: \${{ inputs.confirmation }}
        run: bunx varlock@1.1.0 run --path .env.schema -- bun deploy/scripts/provision-server.ts
`;
}

export function renderDeployWorkflow(
  options: DeployWorkflowTemplateOptions,
): string {
  const { secretNames, bootstrapSecrets } = options;
  const workflowSecretsEnv = secretsEnv(secretNames);
  const bootstrapSecretsLiteral = JSON.stringify(bootstrapSecrets);
  return `name: Deploy

on:
  workflow_run:
    workflows: ["Publish Image"]
    branches: ["main"]
    types: [completed]
  workflow_dispatch:
    inputs:
      release_stale_lock:
        description: Release an operator-confirmed stale Kamal lock before retrying
        required: false
        type: boolean
        default: false
${moveToBackupVolumeInput}
${predeployBackupSkipInput}

permissions:
  contents: read
  packages: read
jobs:
  deploy:
    if: |
      github.event_name == 'workflow_dispatch' ||
      github.event.workflow_run.conclusion == 'success'
    runs-on: ubuntu-latest
    # A deploy takes about four minutes; the predeploy backup's SSH session
    # stops at twenty, and a first model pull needs the rest.
    timeout-minutes: 40
    # A second push waits for the running deploy instead of failing on its
    # locks, and never cancels it halfway.
    concurrency:
      group: deploy-\${{ github.repository }}
      cancel-in-progress: false
    steps:
      - uses: actions/checkout@v5
        with:
          ref: \${{ github.event.workflow_run.head_sha || github.sha }}

      - name: Set up Bun
        uses: oven-sh/setup-bun@v2

      - run: bun install --frozen-lockfile --ignore-scripts

      - name: Extract config from brain.yaml
        run: ./scripts/extract-brain-config.rb
        env:
          INSTANCE_NAME: \${{ github.event.repository.name }}

      - name: Validate env via varlock
        env:
${workflowSecretsEnv}
        run: bunx varlock@1.1.0 load --path .env.schema

      - name: Load env via varlock
        env:
${workflowSecretsEnv}
        run: |
          for attempt in 1 2 3; do
            if bunx varlock@1.1.0 load --path .env.schema --format json --compact > /tmp/varlock-env.json; then
              break
            fi
            if [ "$attempt" = "3" ]; then
              exit 1
            fi
            sleep 5
          done
          node <<'NODE'
          import { appendFileSync, readFileSync } from "node:fs";
          const env = JSON.parse(readFileSync('/tmp/varlock-env.json', 'utf8'));
          const githubEnvPath = process.env.GITHUB_ENV;

          if (!githubEnvPath) {
            throw new Error('Missing GITHUB_ENV');
          }

          const newline = String.fromCharCode(10);
          const carriageReturn = String.fromCharCode(13);
          const bootstrapSecrets = new Set(${bootstrapSecretsLiteral});

          function normalizeNewlines(value) {
            return String(value).split(carriageReturn + newline).join(newline);
          }

          function escapeWorkflowCommand(value) {
            return value
              .split('%').join('%25')
              .split(carriageReturn).join('%0D')
              .split(newline).join('%0A');
          }

          function envDelimiter(key, value) {
            let delimiter = key + '_EOF';
            while (value.includes(newline + delimiter + newline)) {
              delimiter = delimiter + '_X';
            }
            return delimiter;
          }

          function appendEnv(key, value) {
            const text = normalizeNewlines(value);
            if (text.length > 0) {
              console.log('::add-mask::' + escapeWorkflowCommand(text));
            }

            if (text.includes(newline)) {
              const delimiter = envDelimiter(key, text);
              appendFileSync(
                githubEnvPath,
                key + '<<' + delimiter + newline + text + newline + delimiter + newline,
              );
            } else {
              appendFileSync(githubEnvPath, key + '=' + text + newline);
            }
          }

          for (const [key, value] of Object.entries(env)) {
            if (bootstrapSecrets.has(key) || value === null || value === undefined) {
              continue;
            }
            appendEnv(key, value);
          }
          NODE

      - name: Write Kamal SSH key
        run: |
          node <<'NODE'
          import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
          const env = JSON.parse(readFileSync('/tmp/varlock-env.json', 'utf8'));
          const privateKey = env.KAMAL_SSH_PRIVATE_KEY;
          if (privateKey === null || privateKey === undefined) {
            throw new Error('Missing KAMAL_SSH_PRIVATE_KEY');
          }

          const newline = String.fromCharCode(10);
          const carriageReturn = String.fromCharCode(13);
          let privateKeyText = String(privateKey)
            .split(carriageReturn + newline)
            .join(newline)
            .split('\\n')
            .join(newline);
          if (!privateKeyText.endsWith(newline)) {
            privateKeyText += newline;
          }

          const sshDir = process.env.HOME + '/.ssh';
          mkdirSync(sshDir, { recursive: true });
          writeFileSync(sshDir + '/id_ed25519', privateKeyText, {
            encoding: 'utf8',
            mode: 0o600,
          });
          NODE

      - name: Write .kamal/secrets
        run: bun deploy/scripts/write-kamal-secrets.ts --deploy-config config/deploy.yml

${installKamal}

      - name: Validate SSH key
        run: ssh-keygen -y -f ~/.ssh/id_ed25519 >/dev/null

      - name: Verify enrolled server
        id: provision
        env:
          HCLOUD_PROJECT: \${{ vars.HCLOUD_PROJECT }}
          KAMAL_DEPLOY_FILE: config/deploy.yml
        run: |
          SSH_USER="$(ruby -e 'require "yaml"; config = YAML.load_file("config/deploy.yml") || {}; puts(config.dig("ssh", "user") || "root")')" \\
            bun deploy/scripts/verify-host.ts --refresh-firewall

      # On a new server only, and before anything runs there. Once prepared, it
      # changes nothing.
      - name: Prepare the volume for live backups
        if: vars.BRAIN_VOLUME_DEVICE != ''
        env:
          BRAIN_VOLUME_DEVICE: \${{ vars.BRAIN_VOLUME_DEVICE }}
        run: bun deploy/scripts/prepare-brain-volume.ts

      - name: Update Cloudflare DNS
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
        run: |
          BRAIN_DOMAIN="$BRAIN_DOMAIN" bun deploy/scripts/update-dns.ts
          if [ -n "\${WWW_DOMAIN:-}" ]; then
            BRAIN_DOMAIN="$WWW_DOMAIN" bun deploy/scripts/update-dns.ts
          fi
          BRAIN_DOMAIN="$PREVIEW_DOMAIN" bun deploy/scripts/update-dns.ts

      # Before the backup, which reads it: a deploy whose runner was lost left
      # its own configuration beside the brain that still runs.
      - name: Keep the running brain's configuration
        id: keep_config
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
          SERVICE_NAME: brain
        run: bun deploy/scripts/keep-brain-config.ts

      - name: Create verified predeploy backup
${predeployBackupSkipCondition}
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
          TARGET_HANDLE: \${{ github.event.repository.name }}
          TARGET_VERSION: \${{ github.event.workflow_run.head_sha || github.sha }}
          SERVICE_NAME: brain
        run: bun deploy/scripts/create-predeploy-backup.ts

      - name: Move the brain to a volume for live backups
        if: \${{ inputs.move_to_backup_volume }}
        env:
          BRAIN_VOLUME_SIZE_GB: \${{ vars.BRAIN_VOLUME_SIZE_GB || '10' }}
        run: bun deploy/scripts/move-brain-volume.ts

      - name: Pull local models
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
        run: |
          SSH_USER="$(ruby -e 'require "yaml"; config = YAML.load_file("config/deploy.yml") || {}; puts(config.dig("ssh", "user") || "root")')" \\
            bun deploy/scripts/pull-local-models.ts

      - name: Release operator-confirmed stale deploy lock
        if: \${{ inputs.release_stale_lock }}
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
          VERSION: \${{ github.event.workflow_run.head_sha || github.sha }}
          PREVIEW_DOMAIN: \${{ env.PREVIEW_DOMAIN }}
        run: bundle exec kamal lock release

      - name: Deploy
        id: deploy
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
          VERSION: \${{ github.event.workflow_run.head_sha || github.sha }}
          PREVIEW_DOMAIN: \${{ env.PREVIEW_DOMAIN }}
        shell: bash
        run: bundle exec kamal setup --skip-push ${throughDeployLog}

      # A failed or cancelled deploy leaves the old brain running.
      - name: Put the configuration back unless the new brain runs
        if: \${{ always() && steps.keep_config.outcome == 'success' }}
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
          SERVICE_NAME: brain
        run: bun deploy/scripts/keep-brain-config.ts --settle

      - name: Restart the homeserver on a new configuration
        if: env.MATRIX_ENABLED == 'true'
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
          SERVICE_NAME: brain
        run: |
          SSH_USER="$(ruby -e 'require "yaml"; config = YAML.load_file("config/deploy.yml") || {}; puts(config.dig("ssh", "user") || "root")')" \\
            bun deploy/scripts/reload-homeserver.ts

      - name: Install container health watchdog
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
        run: |
          SSH_USER="$(ruby -e 'require "yaml"; config = YAML.load_file("config/deploy.yml") || {}; puts(config.dig("ssh", "user") || "root")')" \\
            bun deploy/scripts/install-health-watchdog.ts

      - name: Verify origin TLS through Cloudflare
        # The origin firewall permits web traffic only from Cloudflare. Check
        # the public route with TLS verification on, including optional aliases.
        run: |
          check() {
            code=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$1")
            case "$code" in
              2??|3??|4??) return 0 ;;
              *) echo "Origin check failed for $1 (HTTP $code)" >&2; exit 1 ;;
            esac
          }
          curl -fsS -o /dev/null --max-time 20 "https://$BRAIN_DOMAIN/health/live"
          if [ -n "\${WWW_DOMAIN:-}" ]; then
            check "https://$WWW_DOMAIN/"
          fi
          check "https://$PREVIEW_DOMAIN/"

      # Last: a wrong bucket setting must not hide the checks above. A check
      # that fails must not leave a deployed brain without backups either.
      - name: Install nightly backups off the server
        if: \${{ !cancelled() && steps.deploy.outcome == 'success' && vars.BRAIN_NIGHTLY_BACKUP == 'true' }}
        run: bun deploy/scripts/install-nightly-backup.ts

      - name: Dump remote proxy diagnostics
        if: failure() && steps.provision.outcome == 'success'
        env:
          SERVER_IP: \${{ steps.provision.outputs.server_ip }}
        shell: bash
        run: |
          SSH_USER="$(ruby -e 'require "yaml"; config = YAML.load_file("config/deploy.yml") || {}; puts(config.dig("ssh", "user") || "root")')"
${serverState}
`;
}
