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

Deploy never creates a server. It requires a separately approved [server identity](#enroll-the-server). An ordinary version update needs no new trust decision.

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

**On a subdomain**, such as the `mybrain.example.com` below, the brain works, but its preview site does not open and every Deploy ends red: Cloudflare's free certificate does not cover `preview.mybrain.example.com`. Read [what works on a subdomain](#subdomain) first, or use the zone's own name, such as `example.com`.

A deployed brain must serve HTTP: Kamal routes to it and waits for `/health/ready`. The `headless` recipe selects only `core`, which starts no HTTP listener; such a brain serves MCP over stdio and exits when stdin closes, so its container would restart forever. `brain init --deploy` therefore refuses a brain whose bundles start no HTTP listener, whether the recipe or an existing `brain.yaml` selects them. Deploy the `personal`, `professional` or `team` recipe, or add the `web` bundle, and run a headless brain locally.

```bash
# Scaffold with deploy files
brain init mybrain --deploy --domain mybrain.example.com
cd mybrain

# Write bun.lock and commit it: the image installs exactly what it pins
bun install

# Put local secrets in .env.local, including:
# OPENAI_API_KEY=... (and the keys of any other provider your models use)
# GIT_SYNC_TOKEN=...
# BRAIN_ENCRYPTION_KEY=... (at least 32 random characters; see Local secret sources)
# Optional mail: MAIL_API_KEY=... needs MAIL_TO=... and MAIL_FROM=...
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

# Review the generated files and follow the enrollment steps below.
# Until enrolled, Publish Image can succeed but Deploy will stop.
```

## Enroll the server

**Existing server:** keep it in place. Do not run Provision. Before upgrading, check that you have a recovery path. Upgrade the exact `@rizom/brain` dependency and lockfile alongside the generated files. In a clean branch run `brain init . --deploy --regen`, then review the whole diff and reapply any operator customizations. In particular, retain existing fingerprint checks, environment entries, domains and mounts. Review every custom maintenance job. A plain `--deploy` replaces only files that are exactly as an earlier version generated them. In the workflows, the secrets listed from `.env.schema` do not count as a change. It keeps every file you changed, prints one line for each, and is not a complete migration.

**Portfolio projects from before 0.2.0-alpha.1171:** move them from `project/` to `case-study/` before the deploy, as the [upgrade steps](/guides/self-hosting#portfolio-to-case-study) describe. With a content repository, make the move there and push it right before you deploy: the running version does not know `case-study/`, so these entries are missing from it between its next pull and the start of the new version.

**New server only:** review costs and provider settings. Once the scaffold is on `main`, dispatch **Provision new server** on `main` with `create:<repository-name>` replacing the placeholder. It refuses an existing label or enrollment record. It does not deploy, enroll or change DNS. If provisioning fails, check for newly created resources before retrying; never assume creation failed or delete an unknown machine.

1. Set the GitHub Actions repository variable `HCLOUD_PROJECT` to the operator's stable project identifier. Check that `HCLOUD_TOKEN` is scoped to that project. The variable is a configuration check, not independent proof of the token's scope.
2. In that project confirm exactly one running server with label `brain=<repository-name>` and record its numeric ID. Verify its Ed25519 public host key against a trusted record for **that server ID**. The deployment client key is not the server key. Preserve existing fingerprint pins. A mismatch stops enrollment. If no trusted record exists, follow the [operator review procedure](https://github.com/rizom-ai/brains/blob/main/docs/plans/deploy-host-identity.md#flow-enrolling-an-existing-host); never automatically trust a scan.
3. **For nightly backups**, attach an empty disk and set `BRAIN_VOLUME_DEVICE` **now**, as [described below](#live-backup-volume). The first deploy starts by itself after the next step, and only a server without a brain can be prepared this way.
4. In a separate reviewed change record `deploy/hosts/<repository-name>.json` on `main`. Use the full public key without comments. Keep evidence and approvals in private operator records. Example shape (replace all sample values):

```json
{
  "instance": "mybrain",
  "project": "example-project",
  "serverId": 12345,
  "state": "active",
  "key": "ssh-ed25519 <base64-public-key>",
  "method": "verified",
  "approvedBy": "operator-name"
}
```

Only `active` permits deployment. `pending`, `revoked` and `retired` block it. Use `operator-tofu` only for an explicitly approved first-use exception, never replacement or mismatch. For a planned rotation on the same server, use the verified new `key` and optionally `previous: { key, expiresAt }` with a fixed UTC ISO timestamp. Remove the previous key after verification. For compromise revoke immediately and stop running jobs.

5. Pushing the record starts Publish Image and then Deploy. To run Deploy again, dispatch it from current `main`. The checkout's record must still match `origin/main` at every new SSH connection. If trust changed or the lookup failed, investigate and start a fresh job; do not disable checking. Verify the actual target, backup, readiness, access and configured integrations. A new empty server has no prior snapshot. For a rollback, deploy the earlier application version using current trust, not an old workflow.

### Keep an enrollment private in a public repository

Instead of publishing the record above, store a compact JSON envelope `{"nonce":"<64 lowercase hex digits>","binding":<record>}` as the `DEPLOY_HOST_ENROLLMENT` Actions secret. Use 32 cryptographically random bytes for the nonce so that a reader cannot guess the server ID from the digest. Commit only `{"sha256":"<64 lowercase hex digits>"}` at the same enrollment path. Compute SHA-256 over the exact UTF-8 secret bytes, without a trailing newline. Pass `DEPLOY_HOST_ENROLLMENT: ${{ secrets.DEPLOY_HOST_ENROLLMENT }}` **only** to the verifier step in each deployment and maintenance workflow. Never put the envelope in logs or build inputs.

A missing or mismatched secret stops verification. The current main branch commitment is checked again at each new connection. Preserve the independent fingerprint file. To revoke, remove the commitment on main and stop active jobs; removing only the secret does not revoke a running job. A reviewed change to the binding needs a fresh envelope and commitment. Repository writers who can change privileged workflows are still trusted.

The standard deployment verifies the Kamal files and refreshes the origin firewall with `--refresh-firewall`. If infrastructure automation already maintains the dedicated Hetzner firewall, use `bun deploy/scripts/verify-host.ts --check-firewall` instead, with a read-only Hetzner token. After SSH authentication this checks both sides of the attachment and the exact inbound rules, including the current Cloudflare ranges. A detached, extra, pending or stale firewall blocks deployment. Repair it through infrastructure automation, not by giving the deploy job write access. This option does not install a scheduler or change existing workflow permissions.

`--check-kamal` checks the transport only, without inspecting or changing firewall rules. Use one mode at a time.

### Verify a dedicated origin certificate

A successful Cloudflare request can still reach a server using an older wildcard certificate. For a **dedicated** certificate, add `bun --no-env-file deploy/scripts/verify-origin.ts` after setup in the same job as `verify-host.ts`, **in addition to** the external HTTPS checks. It is not enabled by default and does not issue, install or revoke certificates.

- Keep `BRAIN_SSH_CONFIG` and `SERVER_IP` from the successful host check. Use the same `SSH_USER` (default `root`). The server needs `nc` and a TLS listener on `127.0.0.1:443`. Do not open an inbound port or enable SSH forwarding.
- Pass the approved lowercase `BRAIN_DOMAIN`, `PREVIEW_DOMAIN` and, only if served, `WWW_DOMAIN`. The leaf must cover exactly these distinct DNS names, without a wildcard or additional names.
- Supply `ORIGIN_CA_FILE` (the appropriate [Cloudflare Origin CA root](https://developers.cloudflare.com/ssl/origin-configuration/origin-ca/) in PEM format), `ORIGIN_CA_SHA256` from reviewed infrastructure policy and `ORIGIN_LEAF_SHA256` from the independent issuance record for that Brain. Use uppercase, colon-separated SHA-256 certificate fingerprints, as in `openssl x509 -in certificate.pem -noout -fingerprint -sha256` **after** the `=`. Never derive the expected pins from the running server or the key bundle being deployed.

The runner performs a separate TLS handshake with SNI for each name through SSH. Both the root and leaf must be valid for more than 30 more days. Track the earlier expiry, including root replacement. On failure stop the rollout and investigate the relay, pins and served certificates. Do not retire the old certificate until every covered origin and alias passes.

## Instance repo structure

```text
mybrain/
  brain.yaml                          # Brain configuration
  seed-content/                       # First-boot markdown
  src/site.example.tsx, src/theme.css # Site recipes only: site starter and local theme
  config/deploy.yml                   # Kamal deployment config
  bun.lock                            # Committed lockfile the image installs from
  deploy/Dockerfile                   # Repo-local runtime image build
  .dockerignore                       # Keeps .git, env files and local state out of the image
  deploy/scripts/*.ts                 # Provisioning, DNS, backup, model, homeserver, watchdog helpers
  scripts/extract-brain-config.rb     # Reads brain.yaml into the deploy job's environment
  .env.example                        # Secret template
  .env.schema                         # Deploy/runtime secret contract
  .kamal/hooks/pre-deploy             # Uploads brain.yaml to server
  .github/workflows/publish-image.yml # Build + publish immutable image tags
  deploy/hosts/<repository-name>.json # Operator-owned server identity
  .github/workflows/provision.yml     # Manual creation only
  .github/workflows/deploy.yml        # Verify + DNS + Kamal deploy
```

`scripts/extract-brain-config.rb` reads `brain` and `domain` from `brain.yaml` and fails when either is missing, so keep the `brain: brain` line `brain init` writes. It also derives the preview domain (`preview.<domain>`), a `www.` domain for a two-label domain such as `example.com`, the `local:` models to pull, and whether the `matrix` bundle is selected.

The Origin CA certificate files (`origin.pem`, `origin.key`) are temporary artifacts created by `brain cert:bootstrap`. Keep them out of git. In GitHub Secrets mode, `brain cert:bootstrap --push-to gh` stores the resulting `CERTIFICATE_PEM` and `PRIVATE_KEY_PEM` in GitHub Actions secrets. In Bitwarden mode, push file-backed PEM values with `CERTIFICATE_PEM_FILE=origin.pem` and `PRIVATE_KEY_PEM_FILE=origin.key` so Bitwarden becomes the source of truth.

## config/deploy.yml

The scaffolded file is generic and repo-owned. It does not hardcode the monorepo image namespace. Every instance-specific value comes from the environment the deploy job extracts from `brain.yaml`. The lines in `# <% … %>` comments are ERB conditions: the `www` host, the `models` accessory for `local:` models, and the Matrix homeserver are rendered only when the brain needs them.

```yaml
service: brain
image: <%= ENV['IMAGE_REPOSITORY'] %>

ssh:
  config: ["<%= ENV.fetch('BRAIN_SSH_CONFIG') %>"]
  forward_agent: false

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
    - RESEND_API_KEY
    - BRAIN_ENCRYPTION_KEY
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

Only the variables under `env.secret` reach the container; the deploy job writes exactly those (plus the registry password and TLS PEMs) into `.kamal/secrets`. To switch on another integration in a deployed brain, such as LinkedIn publishing or Cloudflare analytics, add its variables to `env.secret`, reference them in `brain.yaml`, and push them with `brain secrets:push`. The [brain.yaml Reference](/docs/brain-yaml-reference#integrations) lists every integration and its variables. A plain `brain init . --deploy` keeps a `config/deploy.yml` you changed. `brain init . --deploy --regen` rewrites it from the template, so add such entries again after a regen.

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
| `RESEND_API_KEY`               | optional newsletter delivery through Resend                                  |
| `BRAIN_ENCRYPTION_KEY`         | encrypts the secrets the brain stores; at least 32 characters, kept stable   |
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

A brain without a content repository needs no `GIT_SYNC_TOKEN` and keeps its content's [history](/docs/directory-sync-git#local-history) on the server. If the remote requires authentication, set the token before syncing. Mail is optional: with no `MAIL_*` value set, the brain logs the [first setup link](#first-setup-link) and you send invitations yourself. Once `MAIL_API_KEY` is set, the schema requires `MAIL_TO` and `MAIL_FROM` too, so a deploy with only part of the mail settings stops at validation. Other integrations are optional; see the [brain.yaml Reference](/docs/brain-yaml-reference#integrations).

`BRAIN_ENCRYPTION_KEY` encrypts the secrets the brain stores: connections added in Studio, per-account plugin settings, model settings saved from Studio, and the Matrix keys it holds. The scaffolded `brain.yaml` of the personal, professional and team recipes enables the Studio settings that need it, so set it before the first deploy: for those recipes the generated `.env.schema` marks it required, `brain secrets:push --dry-run` lists it under "Required before first deploy", and the deploy's Varlock validation stops without it. Without the key the brain still starts, but none of those Studio settings can be saved. A `headless` brain enables none of them and does not need it. It must be at least 32 characters; generate one with:

```bash
bun -e 'console.log(require("node:crypto").randomBytes(48).toString("base64url"))'
```

Keep the key stable and use the same value in every process of one brain. Each stored secret is encrypted with a key derived from it, so a brain started with a different key cannot read what was stored under the old one; restoring the old key makes it readable again. Keep the key out of the content repository and back it up separately from the server's data.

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

### <a name="subdomain"></a>A brain on a subdomain

Cloudflare's [free certificate](https://developers.cloudflare.com/ssl/edge-certificates/universal-ssl/limitations/) covers `example.com` and the names one level below it, such as `mybrain.example.com`. The preview site of a brain on `mybrain.example.com` is one level deeper, on `preview.mybrain.example.com`, and is not covered. With only the free certificate:

- **Works:** the brain and everything it serves on `https://mybrain.example.com`, later deploys, the health watchdog and [nightly backups](#nightly-backup).
- **Does not work:** the preview site. No browser opens its address, also not from Studio.
- **Every Deploy ends red** in the step **Verify origin TLS through Cloudflare**, with `curl: (35)`. The new version is running by then, and nightly backups, when switched on, are still installed after it. Open `https://mybrain.example.com/health/live`: if that answers, only the preview address failed.

A brain on the zone's own name, `example.com`, has its preview on `preview.example.com`, which the free certificate covers. To keep the subdomain and have a preview, order an [advanced certificate](https://developers.cloudflare.com/ssl/edge-certificates/advanced-certificate-manager/) for `preview.mybrain.example.com`, a paid Cloudflare add-on.

## Proxy in front

Sign-in, forms and other public routes limit each visitor. The brain tells visitors apart by address, and `http.proxy` in `brain.yaml` says which proxy is in front and so which one header to read:

| `http.proxy`           | In front of the brain                                                                                     | Visitor address                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `cloudflare` (default) | Cloudflare, then the server's Kamal proxy: the generated deployment                                       | `CF-Connecting-IP`               |
| `reverse-proxy`        | A proxy that sets or appends `X-Forwarded-For` (Kamal's proxy, nginx, Caddy, Traefik), without Cloudflare | the last `X-Forwarded-For` entry |
| `none`                 | Nothing: the brain's port is reachable directly                                                           | the connection's own address     |

A header is read only from a connection on a loopback or private network, where the proxy connects from. A connection from a public address is the visitor itself, whatever its headers say. `X-Forwarded-Host` follows the same rule: from any other connection it is dropped, and the request's own `Host` counts. A proxy that connects from a public address must pass the visitor's `Host` on unchanged.

The generated deployment needs no setting: its firewall admits only Cloudflare to the web ports, Cloudflare sets `CF-Connecting-IP`, and Kamal's proxy passes it on. Set `reverse-proxy` when another proxy replaces Cloudflare: Kamal's proxy passes a client's own `CF-Connecting-IP` through unchanged, so the default would let a visitor choose their address. Set `none` when the brain is reachable without a proxy from a private network or through Docker Desktop's port forwarding, which makes every connection come from a private address.

**When the proxy is not the one you set,** every visitor has the proxy's own address, and the brain cannot tell them apart. A limit for one network would then be everyone's, so the brain drops it and keeps the limit for the whole site, which one visitor can use up. This goes for forms, newsletter sign-up, visitor questions, connecting a new app such as Claude, starting a sign-in with another brain, and Paperstage. The same holds for any visitor whose address is not public: loopback, private, link-local or `100.64.0.0/10`. The brain writes one warning to its log, and `/health/operate` lists the check `shell:visitor-address` as `warning` and still answers 200. Set `http.proxy`, restart, and the warning is gone. It also comes when two proxies follow each other and the last one names the first instead of the visitor: have it pass the visitor's address on as the last `X-Forwarded-For` entry. A proxy that connects over a link-local address or `100.64.0.0/10`, such as Tailscale's, is never read for a header; connect it over loopback or a private network.

### Request size

The brain refuses a request whose body is over 1 MB with status 413. Routes that take more allow it themselves: a chat conversation 32 MB, MCP calls 4 MB, A2A requests 2 MB, Studio saves 32 MB, open entries synced with a chat 2 MB, Slack events 4 MB, files in Studio 25 MB, files in its rooms 24 MB, and files in chat 50 MB. Files saved through the drive and requests to the Matrix homeserver reach the drive and the homeserver at up to 128 MB, and each applies its own limit. A proxy in front has to let the largest of these through.

## CI/CD

`brain init --deploy` scaffolds three workflows: manual **Provision new server** (see [enrollment](#enroll-the-server)), **Publish Image** and **Deploy**.

### `Publish Image`

- runs on push to `main` and `workflow_dispatch`
- publishes to `ghcr.io/${{ github.repository_owner }}/${{ github.event.repository.name }}`
- tags both `latest` and `${{ github.sha }}`
- adds Kamal's required `service=brain` label
- installs the dependencies the committed `bun.lock` pins, and fails without one or when it no longer matches `package.json`
- builds from the repository root, minus what `.dockerignore` lists: `.git`, `.env` files, `.kamal`, `node_modules`, local data and build output and the origin certificate files. `brain init . --deploy` adds a missing `.dockerignore` to an existing instance

### `Deploy`

- runs after successful completion of `Publish Image`
- still supports `workflow_dispatch`
- checks out the exact commit the publish run built
- validates `.env.schema` through varlock
- retries compact Varlock resolution before writing `/tmp/varlock-env.json`
- masks resolved non-bootstrap values before exporting them to `$GITHUB_ENV`
- writes multiline `$GITHUB_ENV` values with heredoc syntax and keeps `/tmp/varlock-env.json` available for PEM/SSH handling
- writes the SSH key and `.kamal/secrets`
- verifies one enrolled Hetzner server over strict SSH, then refreshes its firewall and updates Cloudflare DNS
- with the variable `BRAIN_VOLUME_DEVICE`, puts a new server's directories on [a volume for live backups](#live-backup-volume) before anything runs there
- keeps the running brain's `brain.yaml`, and [puts it back](#failed-deploy) when the new brain does not start
- creates and verifies a rollback snapshot immediately before stale-lock handling and `kamal setup --skip-push`; failures stop deployment before replacement
- pulls the `local:` models `brain.yaml` names into `/opt/brain-models`, when there are any
- deploys `VERSION: ${{ github.event.workflow_run.head_sha || github.sha }}`
- restarts the Matrix homeserver when the brain wrote it a new configuration, with the `matrix` bundle
- installs the container health watchdog
- checks TLS through Cloudflare for every served hostname; [on a subdomain](#subdomain) this fails for the preview address
- with the variable `BRAIN_NIGHTLY_BACKUP`, installs [nightly backups](#nightly-backup) as its last step, also when that check failed
- runs remote diagnostics only after successful verification, using the same isolated trust configuration
- waits for a deploy that is still running; it never cancels one
- stops after 40 minutes; Provision stops after 15

### <a name="pre-deploy-rollback-snapshot"></a>Pre-deploy rollback snapshot

Existing stateful targets are captured under `/opt/brain-state/backups/` before replacement. The snapshot contains online, internally consistent SQLite captures, checksums and `quick_check` results, deployed configuration, and sanitized container metadata. It is finalized atomically only after every verification passes. A server where no brain ever wrote anything is explicitly not applicable, also when a first deploy failed there. With [two brains running](#two-brains) on one server, it stops.

The snapshot preserves the content's exact Git refs plus staged, unstaged, untracked, and ignored state. With a content repository it also records how far the checkout is ahead of or behind it; without one it contacts no remote. A brain that keeps no Git history has its `brain-data` directory archived in `content.tar`, compared with the original files. A missing configured checkout still stops deployment.

**A brain that is stopped, restarting, unhealthy or not ready** cannot make that snapshot, and a deploy is often its repair. The deploy stops the brain if it runs, archives its directories as they are in `state.tar`, compares the archive with the files, and starts the brain again. It is down for that long. A Matrix homeserver that cannot back itself up is stopped and archived with it. The log names what it found: "no brain runs here", or "the brain here is restarting and unhealthy". If the files cannot be copied, the deploy stops and the brain stays. `manifest.json` names the version that wrote the files and the directories in the archive. To put them back, stop the brain and replace the contents of those directories in `/opt`, all but `/opt/brain-state/backups`.

The default retention is the five most recent verified snapshots per target, by capture time. The newest one a healthy brain made is always among them, however many repairs follow it. Snapshot files are private (`0600`) and completed directories use `0700`; `.incomplete` directories are never rollback points. A capture that fails or is interrupted removes its own `.incomplete` directory, and the next capture removes any left by a run that crashed. One capture runs on a server at a time; a second one stops with "another capture is running on this server". A brain that does not answer its readiness check within 15 seconds counts as not ready. The capture's SSH session stops after 20 minutes; set `PREDEPLOY_BACKUP_TIMEOUT_SECONDS` on the step (up to 3600) for a brain whose capture takes longer, and raise the job's `timeout-minutes` with it. These snapshots remain on the same server and therefore do not replace encrypted off-host disaster recovery. Restore is deliberately manual and requires separate approval.

**The Matrix homeserver**, with the `matrix` bundle, is backed up in the same step, into `/opt/brain-matrix/backup`, with the files people sent in `/opt/brain-matrix/backup-media`. Only the latest is kept. To put it back, run `bun deploy/scripts/restore-homeserver.ts` with the environment of the deploy job (`SERVER_IP`, `SSH_USER`, `SERVICE_NAME`, `BRAIN_SSH_CONFIG`). The brain restarts at the end. What was said after the backup is lost, and everyone signs in to their Matrix app again. The database it replaces stays beside it as `db.replaced-<time>`, and comes back by itself when the restore fails.

### <a name="failed-deploy"></a>After a failed deploy

When the new brain does not start, Kamal stops it and the old one keeps running. The deploy then puts the old `brain.yaml` back on the server, so the old brain also starts from its own configuration after a reboot. If the old brain started during the deploy, it is restarted once, because it can have read the new file. Correct the cause and deploy again. After a failed first deploy there is no old brain, and deploying again is still all it takes.

A deploy that is cut off, for example because the runner was lost, leaves its `brain.yaml` on the server. The next deploy puts the old one back before it does anything else. Until then, `/opt/brain-before-deploy/brain.yaml` is the old one.

<a name="two-brains"></a>**A deploy that was cancelled halfway** can leave the old and the new brain both running. The next deploy then stops before its backup, and its log names the container visitors reach and the one to stop, with the command: `docker stop --time 30 <name>`. Run it on the server and deploy again. Nothing is lost: both use the same files. If the deploy then says that Kamal's lock is held, the cancelled one left it, so dispatch Deploy with `release_stale_lock`. Deploy never stops one of the two itself, because it cannot tell a cancelled deploy from one that is still running.

**What the workflow log shows.** A public repository has public workflow logs, and a brain's log can hold sign-in links and what people wrote. The workflow log therefore has only:

- what Kamal did, and the health check's last answers;
- what the brain itself says when it gives up, such as a model without its key or a setting it cannot read, on lines that start with `brain:`;
- the name, image and state of each container, with its exit code;
- the proxy's own messages of the last hour, without its requests.

Links lose their query, and tokens, keys, cookies, e-mail addresses and IP addresses are replaced. The rest of the brain's log stays on the server. Read it there:

```bash
docker logs "$(docker ps --latest --quiet --filter label=role=web)"
```

Logs of deploys that failed with an earlier version of the workflow hold the brain's whole log and the proxy's requests. If the repository is or becomes public, delete those logs in the Actions tab.

### <a name="live-backup-volume"></a>A volume for live backups

`brain backup --live --runtime /app` needs the brain's directories in one btrfs subvolume. The Deploy workflow sets that up, logged in as `root` on the enrolled server.

**A new server:** between provisioning and enrollment, before you push the enrollment record:

1. Create a volume of at least 10 GB in the server's location, in the Hetzner console or with `hcloud volume create`, and attach it to the server. Leave it unformatted and do not mount it.
2. Set the GitHub Actions repository variable `BRAIN_VOLUME_DEVICE` to its path, `/dev/disk/by-id/scsi-0HC_Volume_<volume ID>`:

   ```bash
   gh variable set BRAIN_VOLUME_DEVICE --body /dev/disk/by-id/scsi-0HC_Volume_<volume ID>
   ```

Every deploy then runs `deploy/scripts/prepare-brain-volume.ts` right after it has verified the server. The first one prepares the disk; later ones find it in place and change nothing. If the disk cannot be prepared, the deploy stops before it starts a brain.

It formats the disk, mounts it at `/opt/brain-volume` and keeps the directories at the `/opt/brain-*` paths a deploy uses. It refuses a disk that holds anything and a server that already has containers or brain data; for a running brain, use the move below. If the disk is missing at boot, the server stays reachable and Docker stays stopped. Attach the disk and reboot to start again.

**A brain that already runs:** leave `BRAIN_VOLUME_DEVICE` unset and dispatch Deploy once with

```bash
gh workflow run Deploy --ref main -f move_to_backup_volume=true
```

After the rollback snapshot and before the new version starts, it runs `deploy/scripts/move-brain-volume.ts`. That makes the volume as a file on the server's own disk, reserves 10 GB for it and moves the brain into it. Set the repository variable `BRAIN_VOLUME_SIZE_GB` for another size. The size must be more than twice the brain's data, with 4 GB left free beside it.

- **Downtime:** it copies while the brain runs, then stops it for a second copy of what changed and starts it on the volume.
- **If the brain does not become ready:** it puts everything back and starts the brain from its old directories. If the server goes down halfway, run it again: that run puts everything back, and the next one moves the brain.
- **Deploys:** it holds Kamal's deploy lock, so a deploy started meanwhile stops with an error.
- **Afterwards:** the old directories stay in `/opt/brain-before-volume`. Delete them once you trust the move and have a backup elsewhere.

The volume shares the server's disk: losing that disk loses the brain and the backups kept on it, so [copy them off the server](#nightly-backup).

### <a name="nightly-backup"></a>Nightly backups off the server

On a server with that volume, one encrypted recovery point goes to your bucket every night, between 01:00 and 03:00 UTC, while the brain keeps running. To switch it on:

1. **Set up the bucket.** Lock objects for as long as you keep copies, for example 29 days, and expire them after 30. The server's key can delete whatever is not locked.
2. **Make a backup key**, separate from `BRAIN_ENCRYPTION_KEY`, and keep both in your password manager: GitHub does not give a secret back, and without them no copy can be read. A brain that loses `BRAIN_ENCRYPTION_KEY` can also no longer take part in an encrypted Matrix room it shares with a trusted peer brain.

   ```bash
   openssl rand -base64 32 | tr '+/' '-_' | tr -d =
   ```

3. **Push the settings.** Put `BRAIN_BACKUP_KEY` and the [bucket settings](/docs/cli-reference#brain-backup-upload) in `.env.local` and run `brain secrets:push` as for the other secrets. A `.env.schema` from before this version does not name them: add `BRAIN_BACKUP_KEY`, `BRAIN_BACKUP_S3_ENDPOINT`, `BRAIN_BACKUP_S3_BUCKET`, `BRAIN_BACKUP_S3_ACCESS_KEY_ID`, `BRAIN_BACKUP_S3_SECRET_ACCESS_KEY` and, if your bucket needs one, `BRAIN_BACKUP_S3_REGION`, each on a line of its own followed by `=`, with `# @sensitive` above the three keys. Then run `brain init . --deploy`, so that the workflows pass them on.
4. **Switch it on** and deploy:

   ```bash
   gh variable set BRAIN_NIGHTLY_BACKUP --body true
   gh workflow run Deploy --ref main
   ```

The last step of each deploy then runs `deploy/scripts/install-nightly-backup.ts`, which installs the timer, or updates it and its keys. It runs once the new version is deployed, also when the TLS check before it fails. It keeps the keys on the server in `/etc/brains-nightly-backup`, readable by `root` only. After changing a key, deploy again.

- **It refuses, and says why,** on a server without the volume. The brain itself is deployed by then.
- **The Matrix homeserver,** with the `matrix` bundle, is in the same point: rooms, messages, the files people sent, and its secrets.
- **On the server:** the newest point stays in `/opt/brain-volume/points`.
- **If a night fails:** it tries again every 30 minutes, four times in all, and uploads the point it already captured. Up to three points stay on the server until an upload succeeds; only the newest is uploaded then.
- **Check it:** `systemctl list-timers brains-nightly-backup.timer` and `journalctl -u brains-nightly-backup`, or run it now with `systemctl restart brains-nightly-backup`. `brain backup list` shows what the bucket holds.
- **When backups stop:** once the newest stored point is more than 50 hours old, so after two nights without one, the brain warns. Studio Home tells an admin, and the brain's log gives the date of the newest point. `/health/operate` lists the check `shell:nightly-backup` as `warning` and still answers 200, so a deploy that repairs the backup goes out. To be told, let your [uptime monitor](#health-checks-and-recovery) look for `"status":"warning"` in that answer. A server that is down cannot report anything.
- **To switch it off:** remove `BRAIN_NIGHTLY_BACKUP`, and on the server run `systemctl disable --now brains-nightly-backup.timer` and `rm /opt/brain-state/backups/nightly-backup.json`, or the brain warns of missing backups.

A deploy started by Publish Image always takes a snapshot. The one exception is a runtime whose own startup work keeps its job queue busy: it never passes the idle gate, so no deploy can replace it. A failed first deploy, or a brain that is stopped or unhealthy, needs no skip. For a busy queue only, a manually dispatched Deploy can skip the snapshot once the operator has confirmed that the last verified snapshot stands:

```bash
gh workflow run Deploy --ref main -f skip_predeploy_backup=true
```

The input is off by default and exists only on a dispatched run.

### <a name="restore-deployed-brain"></a>Restore a deployed brain on a new server

Use this when the server or its data is lost. You need a nightly recovery point, `BRAIN_BACKUP_KEY` and `BRAIN_ENCRYPTION_KEY` from your password manager, and a checkout of the instance repository. Everything up to the first deploy runs on your own machine. It does not use the rollback snapshots, which are lost with the server.

1. **Make sure the old server cannot come back.** Shut it down or delete it, and remove its `brain=<repository-name>` label. Never run two copies. Remove `deploy/hosts/<repository-name>.json` from `main`: that blocks deploys until the new server is enrolled.
2. **Provision a new server** and verify its host key, as under [Enroll the server](#enroll-the-server), up to and including the empty disk and `BRAIN_VOLUME_DEVICE`, which has a new volume ID. **Do not push the enrollment record yet.** The first deploy would start an empty brain.
3. **Fetch and restore the newest point.** The repository must pin the version the point was made with; `download` prints it. If it pins a newer one, go back to the older version first and upgrade after the restore.

   ```bash
   cd mybrain
   bun install --frozen-lockfile
   export BRAIN_BACKUP_KEY=... BRAIN_ENCRYPTION_KEY=...   # and the BRAIN_BACKUP_S3_* settings
   mkdir -p ~/recovery/points
   bunx brain backup list
   bunx brain backup download <snapshot-id> --store ~/recovery/points
   bunx brain restore <snapshot-id> --domain mybrain.example.org --store ~/recovery/points --to ~/recovery/restored
   ```

4. **Review it, then release the hold.** The restored brain is on recovery hold and does not start. Check it as in [the local rehearsal](/guides/self-hosting#rehearse-an-encrypted-local-restore), steps 4 and 5: access revoked and entries deleted since the backup, and deliveries that may already have gone out. Then approve it here, before it goes to the server. The restored directory has no installed packages, so use the repository's CLI:

   ```bash
   BRAIN="$PWD/node_modules/.bin/brain"
   (cd ~/recovery/restored && "$BRAIN" recovery exports)
   (cd ~/recovery/restored && "$BRAIN" recovery approve <snapshot-id> --domain mybrain.example.org --reconciled)
   ```

5. **Put it on the server.** Write an SSH configuration that accepts only the host key you verified, in `~/recovery/ssh_config`:

   ```text
   Host *
     IdentityFile ~/.ssh/mybrain_deploy_ed25519
     IdentitiesOnly yes
     UserKnownHostsFile ~/recovery/known_hosts
     StrictHostKeyChecking yes
   ```

   `~/recovery/known_hosts` holds one line, `<server IP> ssh-ed25519 <base64-public-key>`. Then, from the repository:

   ```bash
   export BRAIN_SSH_CONFIG=~/recovery/ssh_config SERVER_IP=<server IP>
   export BRAIN_VOLUME_DEVICE=/dev/disk/by-id/scsi-0HC_Volume_<volume ID>
   bun deploy/scripts/prepare-brain-volume.ts
   RESTORED_BRAIN=~/recovery/restored bun deploy/scripts/place-restored-brain.ts
   ```

   Without a backup volume, skip `prepare-brain-volume.ts`. The second script copies the databases, accounts, content and Matrix homeserver into the `/opt/brain-*` directories a deploy mounts, and checks every file there. It refuses a brain on recovery hold, another version than the repository pins, and a server that already has containers or brain data. If a file does not arrive whole, it removes everything it placed.

6. **Deploy.** Push the enrollment record; the Deploy starts by itself. Its predeploy backup says "not applicable (restored from <snapshot-id>)": no brain has run on this data yet, so the recovery point still holds all of it. If this deploy fails, correct the cause and run it again.

   The backup compares every file with the list `place-restored-brain.ts` left on the server. If it says "no brain runs here; its files were copied as they are" instead, the data is no longer what you placed: a brain ran on it in an earlier deploy, or something else changed it. If no deploy came that far, find out what changed it.

7. **Check it.** Sign in with your passkey, open recent notes, and look at `/health/operate`. Passkeys and accounts are kept. Everyone signs in again, also in their Matrix app, reconnects OAuth clients and makes new Drive passwords. Semantic search fills up again as the brain rebuilds its index. With `BRAIN_NIGHTLY_BACKUP` set, the deploy also installed the nightly backup; run one now with `systemctl restart brains-nightly-backup`.
8. **Clean up.** Delete `~/recovery`: the restored directory is not encrypted.

What was written after the recovery point is lost, except what a content repository still holds.

## Rolling deploys and background jobs

Kamal replaces a container without downtime: the new container starts, passes `/health/ready`, takes the traffic, and the old one is stopped. For that window both run against the same runtime volume, including the job queue database. The queue keeps them from working against each other:

- jobs are gated by brain version: a worker never claims a job that a newer brain queued, and an older worker stops claiming anything once a newer brain's worker is live;
- each worker process has its own session; when two processes of the same version overlap, the newer one takes new work while the older one only finishes the jobs it already holds;
- a job whose worker crashed is claimed again once its lease expires, since a live worker keeps renewing the leases of the jobs it runs; a job reclaimed past its retries is marked failed.

So in-flight work finishes on the code that started it, and new work moves to the new version as soon as it is live. The predeploy snapshot runs before the new container starts and requires an idle queue: with jobs pending or running, it fails the deploy, to be rerun once the queue drains (see above).

## Common operations

Deploy and roll back through the verified workflow. Stale-lock release requires separate operator confirmation and is off by default. The following examples require the same verified job environment, including `BRAIN_SSH_CONFIG` and `SERVER_IP`; use the job's pinned Bundler installation.

```bash

# View logs
bundle exec kamal app logs

# Open remote console
bundle exec kamal app exec -i bash

# Check status
bundle exec kamal details
```

### <a name="first-setup-link"></a>First setup link

A brain that nobody can sign in to yet needs its first passkey. With mail configured it emails the setup link to `MAIL_TO`, and the log says only that it did. Without mail it logs the link once it is ready:

```text
[web] [2026-11-13T18:02:09.412Z] [auth-service] Passkey setup required: https://brain.example.com/setup?token=setup_… (works once, until 2026-11-14T18:02:09.000Z; restart the brain for a new link)
```

Find it with `kamal app logs`, or `docker logs mybrain` without Kamal. The Deploy workflow's log never shows it. Whoever registers with the link first becomes the owner, so treat the log as private until you have registered. The link works for 24 hours. A restart logs a new one and ends the earlier one.

To get a link without a restart, run this on the server, as a user who may use Docker:

```bash
docker exec "$(docker ps -q --filter label=service=brain --filter label=role=web)" \
  bun ./node_modules/@rizom/brain/dist/brain.js tool auth-service_get_passkey_setup_url
```

Without Kamal, name the container instead: `docker exec mybrain bun …`. In an instance directory on your own computer the same command is `brain tool auth-service_get_passkey_setup_url`. It prints `setupUrl`, and the link logged before stops working. It answers `unavailable` while an emailed link, or one from `brain auth new-setup-link`, is still valid, and `complete` once a passkey exists.

**The mail never arrived.** An emailed link stays valid for 24 hours and a restart does not send another, so a mistyped `MAIL_TO` would lock you out for that long. The log says so at each start:

```text
[web] [2026-11-13T18:02:09.412Z] [auth-service] Nobody can sign in yet: the setup link was sent by mail. If it did not arrive, check MAIL_TO and get a new link on this machine with: brain auth new-setup-link
```

Run that command on the server. It prints a new link and ends the emailed one:

```bash
docker exec "$(docker ps -q --filter label=service=brain --filter label=role=web)" \
  bun ./node_modules/@rizom/brain/dist/brain.js auth new-setup-link
```

The link works for 24 hours, also after a restart or redeploy, so you can correct `MAIL_TO` first. While it is active the brain emails and logs no other link, and each start says so:

```text
[web] [2026-11-13T18:20:41.127Z] [auth-service] Nobody can sign in yet: a setup link made on this machine is active, so no other is sent or logged. If it is lost, get a new one on this machine with: brain auth new-setup-link
```

If it expires unused, the next start emails a new link to `MAIL_TO`, or logs one without mail. The command works only on the machine the brain runs on, never over the network ([reference](/docs/cli-reference#brain-auth-new-setup-link)).

### Reading the log

A deployed brain runs as a supervisor with child processes that share one log
stream, so each line a child writes names it: text lines start with `[web]`,
`[worker]`, `[git-broker]` or `[matrix-devices]`, and JSON lines (the
`logFile` output) carry a `role` field. Unlabeled lines come from the supervisor itself, or from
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
  -e NODE_ENV=production \
  -v ~/brain-data:/app/brain-data \
  -v ~/brain.yaml:/app/brain.yaml \
  -v mybrain-runtime:/app/data \
  -v mybrain-state:/data \
  -v mybrain-config:/config \
  -v mybrain-dist:/app/dist \
  --env-file .env \
  ghcr.io/<owner>/<repo>:latest
```

These are the mounts and the `NODE_ENV` the generated `config/deploy.yml` uses. The image sets `XDG_DATA_HOME=/data` and `XDG_CONFIG_HOME=/config`, so the brain's databases live in `/data`, and the passkey and OAuth state lives in `/app/data/auth`. Without the `/app/data` and `/data` volumes, removing the container deletes the registered passkeys and the databases. `/app/dist` holds the built site.

## <a name="git-settings"></a>Proxy, certificate or LFS for the content repository

The image has no Git settings of its own, and a deploy adds none: the brain gives Git the address, the token and its author with each command, or keeps them in `/app/brain-data/.git/config`. It does not read `/root/.gitconfig`, `/config/git/config` or `/etc/gitconfig`.

If you put a proxy, a certificate, an `insteadOf` rule or a Git LFS filter there, in the container or in an image of your own, set it in the content folder instead. It stays there across deploys:

```bash
docker exec <container> git config --file /app/brain-data/.git/config http.proxy http://proxy.example.org:3128
docker exec <container> git config --file /app/brain-data/.git/config http.sslCAInfo /app/brain-data/.git/company-ca.pem
```

On the server that file is `/opt/brain-data/.git/config`. Before the first start there is none yet: give the container `HTTPS_PROXY` and `GIT_SSL_CAINFO` as environment variables, which also work afterwards. **Settings → Sync** in Studio names every setting that the repository would need and that sync does not use. [Git settings of the computer](/docs/directory-sync-git#computer-git-settings) lists them all.

## Health checks and recovery

The brain's HTTP host exposes three health surfaces:

- `/health/live` is a dependency-free event-loop liveness probe;
- `/health/ready` checks web-critical database and routing readiness;
- `/health/operate` checks worker sessions, queue leases, projection circuits,
  daemons, and operational app metadata in addition to routing dependencies.

These answer without a session, and tell a visitor no more than a status:

- `/health/live` and `/health/ready` say whether the brain is alive and ready;
- `/health/operate` adds the name and status of each check (`healthy`, `warning`, `degraded` or `unhealthy`) and of each daemon, and the brain's version. A deploy is verified by these from outside.

`/health/ready` and `/health/operate` add the job queue, memory, process and worker figures for an admin's session, for the access token of an admin's MCP connection, and for a request made on the brain's own machine to its own address, such as `docker exec <container> curl http://127.0.0.1:8080/health/operate`. The backup before a deploy reads the queue that way. A proxy of your own on the same machine must therefore keep the visitor's `Host` or set `X-Forwarded-For`, or its visitors count as the machine itself.

A `warning` asks for an operator's attention but leaves the answer at 200. The reason behind a check that is not healthy is in the brain's log (`kamal app logs`), written when an endpoint's problems change.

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
