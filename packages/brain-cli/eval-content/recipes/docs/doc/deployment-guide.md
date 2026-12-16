---
title: "Deployment Guide"
section: "Run a brain"
order: 130
slug: "deployment-guide"
description: "Deploy to a server with the generated Docker and Kamal workflow"
---

# Deployment Guide

Deploy a brain to a server using the scaffolded GitHub Actions + Kamal flow.

## Overview

The current deploy contract separates image publication from deployment:

1. **Your repo** publishes its own image to `ghcr.io/<owner>/<repo>`
2. **Deploy** runs after `Publish Image` succeeds
3. **Kamal** deploys the exact commit-SHA image that was just published
4. **Cloudflare** terminates at the edge, while `kamal-proxy` serves the Cloudflare Origin CA cert at the origin
5. **A Hetzner firewall**, set up by provisioning, keeps SSH open and lets only Cloudflare's address ranges reach ports 80 and 443, so nobody can skip the edge or forge the visitor address Cloudflare forwards. Each deploy refreshes the ranges. Reach the brain through its domain, not the server's IP address.

This is the same publish-then-deploy shape that has already been proven on live instances.

### Process containment

Generated runtime images start through `tini`, then run the top-level Bun
process with `--no-orphans`. The runtime still owns graceful signal forwarding,
ordered web/worker drain, and Git-broker process-group shutdown; Bun's recursive
cleanup is only final containment for abrupt parent loss or descendants left
after normal shutdown. The portable `brain` package executable does not enable
the flag globally.

## Prerequisites

- a GitHub repo for the brain instance
- a Cloudflare-managed zone for your domain
- a Hetzner Cloud account
- the `gh` CLI authenticated locally if you want the CLI to push GitHub secrets for you
- the official `bws` CLI plus a Bitwarden Secrets Manager machine account token if you want Bitwarden-backed secrets
- local deploy values in `.env.local`, `.env`, or your shell env

Recommended local contract:

```bash
HCLOUD_SSH_KEY_NAME=mybrain-deploy
HCLOUD_SERVER_TYPE=cpx11
HCLOUD_LOCATION=nbg1
KAMAL_SSH_PRIVATE_KEY_FILE=~/.ssh/mybrain_deploy_ed25519
```

## Quick deploy

**Before provisioning:** verify the target repository, domain, provider accounts, expected costs and recovery plan. The example below starts a new instance. If you already have one, [back it up](/guides/self-hosting#back-up-and-recover-a-local-brain) and run `brain init . --deploy` inside it instead of creating another directory. Existing `brain.yaml` values win over init flags. Check `domain:` explicitly before issuing a certificate or pushing secrets. Review the generated files before pushing; deployment does not copy your local data.

```bash
# Scaffold with deploy files
brain init mybrain --deploy --domain mybrain.example.com
cd mybrain

# Put local secrets in .env.local, including:
# OPENAI_API_KEY=... (and the keys of any other provider your models use)
# GIT_SYNC_TOKEN=...
# MAIL_TO=... MAIL_API_KEY=... MAIL_FROM=...
# HCLOUD_TOKEN=...
# HCLOUD_SSH_KEY_NAME=...
# HCLOUD_SERVER_TYPE=...
# HCLOUD_LOCATION=...
# KAMAL_REGISTRY_PASSWORD=...
# CF_API_TOKEN=...
# CF_ZONE_ID=...
# KAMAL_SSH_PRIVATE_KEY_FILE=~/.ssh/mybrain_deploy_ed25519

# Bootstrap the deploy SSH key and push it to GitHub
brain ssh-key:bootstrap --push-to gh

# Default mode: preview then push env-backed secrets to GitHub Actions secrets
brain secrets:push --push-to gh --dry-run
brain secrets:push --push-to gh

# Issue the Cloudflare Origin CA cert and push it to GitHub Actions secrets
brain cert:bootstrap --push-to gh
rm origin.pem origin.key

# Alternative Bitwarden mode: push to Bitwarden, then regenerate deploy workflow
# BWS_ACCESS_TOKEN must be a read/write Bitwarden Secrets Manager machine account token.
BWS_ACCESS_TOKEN="$(cat /tmp/bws-token)" brain secrets:push --push-to bitwarden --dry-run
BWS_ACCESS_TOKEN="$(cat /tmp/bws-token)" brain secrets:push --push-to bitwarden
brain init . --deploy --regen

# In Bitwarden mode, CI needs only the BWS_ACCESS_TOKEN GitHub secret.
# Use a separate read-only Bitwarden machine account token for CI.

# Push to main so the scaffolded workflows run:
#   1. Publish Image
#   2. Deploy
```

## Instance repo structure

```text
mybrain/
  brain.yaml                          # Brain configuration
  seed-content/                       # First-boot markdown
  src/site.tsx, src/theme.css         # Site recipes only: local site and theme
  config/deploy.yml                   # Kamal deployment config
  deploy/Dockerfile                   # Repo-local runtime image build
  deploy/scripts/*.ts                 # Provisioning, DNS, backup, model, homeserver, watchdog helpers
  scripts/extract-brain-config.rb     # Reads brain.yaml into the deploy job's environment
  .env.example                        # Secret template
  .env.schema                         # Deploy/runtime secret contract
  .kamal/hooks/pre-deploy             # Uploads brain.yaml to server
  .github/workflows/publish-image.yml # Build + publish immutable image tags
  .github/workflows/deploy.yml        # Provision + DNS + Kamal deploy
```

`scripts/extract-brain-config.rb` reads `brain` and `domain` from `brain.yaml` and fails when either is missing, so keep the `brain: brain` line `brain init` writes. It also derives the preview domain (`preview.<domain>`), a `www.` domain for a two-label domain such as `example.com`, the `local:` models to pull, and whether the `matrix` bundle is selected.

The Origin CA certificate files (`origin.pem`, `origin.key`) are temporary artifacts created by `brain cert:bootstrap`. Keep them out of git. In GitHub Secrets mode, `brain cert:bootstrap --push-to gh` stores the resulting `CERTIFICATE_PEM` and `PRIVATE_KEY_PEM` in GitHub Actions secrets. In Bitwarden mode, push file-backed PEM values with `CERTIFICATE_PEM_FILE=origin.pem` and `PRIVATE_KEY_PEM_FILE=origin.key` so Bitwarden becomes the source of truth.

## config/deploy.yml

The scaffolded file is generic and repo-owned. It does not hardcode the monorepo image namespace. Every instance-specific value comes from the environment the deploy job extracts from `brain.yaml`. The lines in `# <% … %>` comments are ERB conditions: the `www` host, the `models` accessory for `local:` models, and the Matrix homeserver are rendered only when the brain needs them.

```yaml
service: brain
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
    # <% if ENV['WWW_DOMAIN'] && !ENV['WWW_DOMAIN'].empty? %>
    - <%= ENV['WWW_DOMAIN'] %>
    # <% end %>
    - <%= ENV['PREVIEW_DOMAIN'] %>
  app_port: 8080
  healthcheck:
    path: /health/ready
  # <% if ENV['MATRIX_ENABLED'] == 'true' %>
  # A Matrix client holds /sync open for 30 seconds before its headers.
  response_timeout: 120
  # <% end %>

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
    # <% if ENV['LOCAL_MODELS'] && !ENV['LOCAL_MODELS'].empty? %>
    MODEL_RUNTIME_URL: http://brain-models:11434
    # <% end %>
    # <% if ENV['MATRIX_ENABLED'] == 'true' %>
    # The brain's own homeserver: the brain writes its configuration and
    # secrets into the shared directory, so none is set here.
    MATRIX_HOMESERVER_URL: http://brain-matrix:6167
    MATRIX_BASE_URL: http://brain-matrix:6167
    MATRIX_SERVER_NAME: <%= ENV['BRAIN_DOMAIN'] %>
    MATRIX_USER_ID: "@_brain:<%= ENV['BRAIN_DOMAIN'] %>"
    MATRIX_DATA_DIR: /app/matrix
    # <% end %>
  secret:
    - OPENAI_API_KEY
    - ANTHROPIC_API_KEY
    - GOOGLE_GENERATIVE_AI_API_KEY
    - GIT_SYNC_TOKEN
    - DISCORD_BOT_TOKEN
    - DISCORD_PUBLIC_KEY
    - DISCORD_APPLICATION_ID
    - ATPROTO_APP_PASSWORD
    - MAIL_TO
    - MAIL_API_KEY
    - MAIL_FROM

# <% if (ENV['LOCAL_MODELS'] && !ENV['LOCAL_MODELS'].empty?) || ENV['MATRIX_ENABLED'] == 'true' %>
accessories:
  # <% end %>
  # <% if ENV['LOCAL_MODELS'] && !ENV['LOCAL_MODELS'].empty? %>
  models:
    image: ollama/ollama:0.40.18
    host: <%= ENV['SERVER_IP'] %>
    env:
      clear:
        # Agent prompts run to ~28k tokens; the default context cuts them.
        OLLAMA_CONTEXT_LENGTH: "32768"
    volumes:
      - /opt/brain-models:/root/.ollama
    options:
      health-cmd: ollama list
      health-interval: 30s
  # <% end %>
  # <% if ENV['MATRIX_ENABLED'] == 'true' %>
  matrix:
    image: ghcr.io/matrix-construct/tuwunel:v2.0.0
    host: <%= ENV['SERVER_IP'] %>
    env:
      clear:
        TUWUNEL_CONFIG: /data/tuwunel.toml
    # Until the brain has written its configuration on the first deploy,
    # the homeserver exits and Kamal's restart policy starts it again.
    volumes:
      - /opt/brain-matrix:/data
# <% end %>

volumes:
  - /opt/brain-data:/app/brain-data
  - /opt/brain-runtime:/app/data
  - /opt/brain-state:/data
  - /opt/brain-config:/config
  - /opt/brain-dist:/app/dist
  - /opt/brain.yaml:/app/brain.yaml
  - /opt/brain-matrix:/app/matrix
```

Keep the `proxy.hosts` entries as bare hostnames. Do not append `:80` or `:81`.

Only the variables under `env.secret` reach the container; the deploy job writes exactly those (plus the registry password and TLS PEMs) into `.kamal/secrets`. To switch on another integration in a deployed brain, such as LinkedIn publishing or Cloudflare analytics, add its variables to `env.secret`, reference them in `brain.yaml`, and push them with `brain secrets:push`. The [brain.yaml Reference](/docs/brain-yaml-reference#integrations) lists every integration and its variables. `brain init . --deploy --regen` rewrites `config/deploy.yml` from the template, so add such entries again after a regen.

`/app/data` is runtime app state. The built-in OAuth/passkey provider stores its default auth state under `/app/data/auth`; keep this volume persistent across redeploys. Do not put auth state under `/app/brain-data`, because `brain-data` is durable content that may be synced/exported separately.

## Local secret sources

The deploy CLI reads from `.env`, `.env.local`, and `process.env`.

Recommended local values:

| Variable                       | Purpose                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------- |
| `OPENAI_API_KEY`               | runtime, for OpenAI models (the default chat, image and embedding models)    |
| `ANTHROPIC_API_KEY`            | runtime, for Claude models                                                   |
| `GOOGLE_GENERATIVE_AI_API_KEY` | runtime, for Gemini models                                                   |
| `GIT_SYNC_TOKEN`               | git-backed content sync                                                      |
| `MCP_AUTH_TOKEN`               | local development only; a production brain refuses it                        |
| `DISCORD_BOT_TOKEN`            | optional Discord bot, with `DISCORD_PUBLIC_KEY` and `DISCORD_APPLICATION_ID` |
| `ATPROTO_APP_PASSWORD`         | optional AT Protocol publishing and discovery                                |
| `MAIL_TO`                      | address the first setup link is emailed to                                   |
| `MAIL_API_KEY`                 | Resend API key for setup links, invitations, and email notifications         |
| `MAIL_FROM`                    | verified Resend sender                                                       |
| `KAMAL_REGISTRY_PASSWORD`      | GHCR pull token for the server                                               |
| `HCLOUD_TOKEN`                 | Hetzner provisioning                                                         |
| `HCLOUD_SSH_KEY_NAME`          | Hetzner SSH key registration name                                            |
| `HCLOUD_SERVER_TYPE`           | Hetzner server type                                                          |
| `HCLOUD_LOCATION`              | Hetzner location                                                             |
| `KAMAL_SSH_PRIVATE_KEY_FILE`   | preferred local source for the deploy SSH key                                |
| `CF_API_TOKEN`                 | Cloudflare DNS + cert bootstrap                                              |
| `CF_ZONE_ID`                   | Cloudflare zone ID                                                           |

GitHub stores the pushed runtime/deploy values as normal secrets in the default GitHub Secrets mode, including `KAMAL_SSH_PRIVATE_KEY`, `CERTIFICATE_PEM`, and `PRIVATE_KEY_PEM`. In Bitwarden mode, GitHub should keep only `BWS_ACCESS_TOKEN`; Bitwarden stores the app/runtime/deploy secret values.

The generated `.env.schema` marks `GIT_SYNC_TOKEN` and the three `MAIL_*` values as required, so the deploy's Varlock validation needs them set. Other integrations are optional; see the [brain.yaml Reference](/docs/brain-yaml-reference#integrations).

`MCP_AUTH_TOKEN` is a static MCP token for local development only; a production brain refuses it at boot. Leave it unset for deployed brains: the brain's OAuth/passkey provider handles MCP authorization when `auth-service` is enabled.

## Secret backend modes

Apps choose their secret backend through `.env.schema`.

### GitHub Secrets mode

This is the default scaffolded mode. `.env.schema` contains plain variables:

```env
OPENAI_API_KEY=
GIT_SYNC_TOKEN=
```

The generated deploy workflow maps every schema key from GitHub Actions secrets and Varlock validates those values from `process.env`. Resolved values are masked before export to the job environment.

Use:

```bash
brain secrets:push --push-to gh --dry-run
brain secrets:push --push-to gh
brain cert:bootstrap --push-to gh
```

### Bitwarden mode

Run the Bitwarden push from the instance directory:

```bash
BWS_ACCESS_TOKEN="$(cat /tmp/bws-token)" brain secrets:push --push-to bitwarden --dry-run
BWS_ACCESS_TOKEN="$(cat /tmp/bws-token)" brain secrets:push --push-to bitwarden
```

The command creates or updates a Bitwarden Secrets Manager project named after the current directory and rewrites `.env.schema`:

```env
# @plugin(@varlock/bitwarden-plugin@1.0.0)
# @initBitwarden(accessToken=$BWS_ACCESS_TOKEN)

BWS_ACCESS_TOKEN=
OPENAI_API_KEY=bitwarden("...")
GIT_SYNC_TOKEN=bitwarden("...")
```

Then regenerate deploy artifacts so CI reads only the Bitwarden bootstrap token from GitHub:

```bash
brain init . --deploy --regen
```

Add this GitHub Actions secret:

```text
BWS_ACCESS_TOKEN
```

Use a read-only Bitwarden machine account token for CI. After one successful deploy, delete old app/runtime GitHub secrets such as `OPENAI_API_KEY`, `GIT_SYNC_TOKEN`, `HCLOUD_TOKEN`, `KAMAL_SSH_PRIVATE_KEY`, `CERTIFICATE_PEM`, and `PRIVATE_KEY_PEM`.

The generated workflow uses `bunx varlock@1.1.0`, not `npx -y varlock`, because older `npx` resolution can pick an obsolete Varlock package. It retries compact Varlock resolution, masks every resolved non-bootstrap value before exporting it to the job environment, and writes multiline values with GitHub Actions' `$GITHUB_ENV` heredoc form.

## Domain setup

1. Put the zone on Cloudflare and complete nameserver activation.
2. Set `domain:` in `brain.yaml`.
3. Run `brain cert:bootstrap --push-to gh`.
4. Let the deploy workflow create/update the DNS records: the primary domain, `preview.<domain>`, and, for a two-label domain such as `example.com`, `www.<domain>`.

The workflow updates DNS before Kamal deploys, because `kamal-proxy` healthchecks need the hostnames to resolve during rollout.

## CI/CD

`brain init --deploy` scaffolds two workflows:

### `Publish Image`

- runs on push to `main` and `workflow_dispatch`
- publishes to `ghcr.io/${{ github.repository_owner }}/${{ github.event.repository.name }}`
- tags both `latest` and `${{ github.sha }}`
- adds Kamal's required `service=brain` label

### `Deploy`

- runs after successful completion of `Publish Image`
- still supports `workflow_dispatch`
- checks out the exact commit the publish run built
- validates `.env.schema` through varlock
- retries compact Varlock resolution before writing `/tmp/varlock-env.json`
- masks resolved non-bootstrap values before exporting them to `$GITHUB_ENV`
- writes multiline `$GITHUB_ENV` values with heredoc syntax and keeps `/tmp/varlock-env.json` available for PEM/SSH handling
- writes the SSH key and `.kamal/secrets`
- provisions or reuses the Hetzner server
- updates Cloudflare DNS
- validates the SSH key and waits for SSH readiness
- creates and verifies a rollback snapshot immediately before stale-lock handling and `kamal setup --skip-push`; failures stop deployment before replacement
- pulls the `local:` models `brain.yaml` names into `/opt/brain-models`, when there are any
- deploys `VERSION: ${{ github.event.workflow_run.head_sha || github.sha }}`
- restarts the Matrix homeserver when the brain wrote it a new configuration, with the `matrix` bundle
- installs the container health watchdog
- finishes with `Verify origin TLS` for every served hostname
- dumps remote proxy diagnostics on failure

### <a name="pre-deploy-rollback-snapshot"></a>Pre-deploy rollback snapshot

Existing stateful targets are captured under `/opt/brain-state/backups/` before replacement. The snapshot contains online, internally consistent SQLite captures; checksums and `quick_check` results; exact Git refs plus staged, unstaged, untracked, and ignored state; deployed configuration; and sanitized container metadata. It is finalized atomically only after every verification passes. A new server with no persistent state is explicitly not applicable, while ambiguous state fails closed.

The default retention is five verified snapshots per target. Snapshot files are private (`0600`) and completed directories use `0700`; `.incomplete` directories are never rollback points. These snapshots remain on the same server and therefore do not replace encrypted off-host disaster recovery. Restore is deliberately manual and requires separate approval.

A deploy started by Publish Image always takes a snapshot. The one exception is a runtime whose own startup work keeps its job queue busy: it never passes the idle gate, so no deploy can replace it. For that case only, a manually dispatched Deploy can skip the snapshot once the operator has confirmed that the last verified snapshot stands:

```bash
gh workflow run Deploy --ref main -f skip_predeploy_backup=true
```

The input is off by default and exists only on a dispatched run.

## Rolling deploys and background jobs

Kamal replaces a container without downtime: the new container starts, passes `/health/ready`, takes the traffic, and the old one is stopped. For that window both run against the same runtime volume, including the job queue database. The queue keeps them from working against each other:

- jobs are gated by brain version: a worker never claims a job that a newer brain queued, and an older worker stops claiming anything once a newer brain's worker is live;
- each worker process has its own session; when two processes of the same version overlap, the newer one takes new work while the older one only finishes the jobs it already holds;
- a job whose worker crashed is claimed again once its lease expires, since a live worker keeps renewing the leases of the jobs it runs; a job reclaimed past its retries is marked failed.

So in-flight work finishes on the code that started it, and new work moves to the new version as soon as it is live. The predeploy snapshot runs before the new container starts and requires an idle queue: with jobs pending or running, it fails the deploy, to be rerun once the queue drains (see above).

## Common operations

```bash
# Deploy latest
kamal deploy

# Rollback to previous version
kamal rollback

# View logs
kamal app logs

# Open remote console
kamal app exec -i bash

# Check status
kamal details
```

A deployed brain runs as a supervisor with child processes that share one log
stream, so each line a child writes names it: text lines start with `[web]`,
`[worker]` or `[git-broker]`, and JSON lines (the `logFile` output) carry a
`role` field. Unlabeled lines come from the supervisor itself, or from
third-party code and Bun writing to the console directly.

```text
[web] [2026-11-13T18:02:07.106Z] [directory-sync] Initial sync queued for the worker
[worker] [2026-11-13T18:02:08.747Z] [brain] ✅ brain v0.2.0 ready
[git-broker] [2026-11-13T18:02:12.314Z] [GitBroker] Pushed changes to remote
```

```json
{
  "ts": "2026-11-13T18:02:06.988Z",
  "level": "info",
  "role": "web",
  "msg": "Git integration enabled",
  "ctx": "directory-sync"
}
```

## Docker (without Kamal)

For simple setups, you can run the repo-owned image directly after `Publish Image` has pushed it:

```bash
docker run -d \
  --name mybrain \
  -p 4321:8080 \
  -v ~/brain-data:/app/brain-data \
  -v ~/brain.yaml:/app/brain.yaml \
  --env-file .env \
  ghcr.io/<owner>/<repo>:latest
```

## Health checks and recovery

The brain's HTTP host exposes three health surfaces:

- `/health/live` is a dependency-free event-loop liveness probe;
- `/health/ready` checks web-critical database and routing readiness;
- `/health/operate` checks worker sessions, queue leases, projection circuits,
  daemons, and operational app metadata in addition to routing dependencies.

Kamal uses `/health/ready` for zero-downtime rollout, so worker-only degradation
does not replace a web-serving container. Configure the deployment's external
uptime monitor to alert an operator when `/health/operate` returns 503. The
image's Docker `HEALTHCHECK` uses `/health/live`. Generated deploy workflows
install a host systemd watchdog that restarts containers only after Docker's
consecutive liveness failures, saves inspect output and recent logs under
`/var/log/brains-health-watchdog`, and limits automatic recovery to three
restarts per hour for each container. On shared Docker hosts, the watchdog
only manages containers carrying the image label
`ai.rizom.brain.watchdog=true`; unrelated Kamal services are not inspected,
logged, state-tracked, or restarted.
