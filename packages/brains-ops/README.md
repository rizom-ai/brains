# @rizom/ops

Operator CLI package for managing pilot brain fleet registry repos.

## Enrolling deployment targets

Before adopting the scaffold, use the [server enrollment procedure](../brain-cli/docs/deployment-guide.md#enroll-the-server) with `rover-<handle>` as the instance name, provider label value and `deploy/hosts/rover-<handle>.json` basename. Use the project-scoped Hetzner token and set `HCLOUD_PROJECT` as a repository variable. Keep these operator-owned records separate from generated `users/` files. `brains-ops init` never enrolls a server. Review the generated diff, especially customized hooks, Kamal configuration and operator-maintained stress, watchdog and maintenance workflows. Pass `HCLOUD_PROJECT` into those workflows too. Do not adopt the new workflow for an unenrolled target.

For a **new** private pilot handle only, an operator can opt into automatic trust on first use. This accepts the risk of an attacker intercepting the first SSH connection. The strict reconnect proves possession of the observed key, not independent authenticity. The policy never authorizes an existing machine, a replacement, rotation or a retry. Ordinary deployments still require a matching active pin and never create a server.

1. Restrict the `provisioning` GitHub environment to operator dispatches on `main`. Set `PROVISION_FIRST_USE=allow-fresh-tofu-v1` and `PROVISION_REQUIRED_CHECKS` to a nonempty JSON array of exact, trusted PR check names that run on pin-only changes. The default is off. Require the same `HCLOUD_PROJECT` as Deploy and supply `HCLOUD_LOCATION`, `HCLOUD_SERVER_TYPE` and `HCLOUD_SSH_KEY_NAME` as variables. The environment secrets are `PROVISION_HCLOUD_TOKEN` (the intended project only), `KAMAL_SSH_PRIVATE_KEY` (matching the named public key) and `PROVISION_APP_PRIVATE_KEY`. Set `PROVISION_APP_ID` for a separate single-repo app with contents and PR write, checks and commit statuses read, no workflow permission or branch protection bypass. The job does not load the shared deployment environment.
2. Commit the new `users/<handle>.yaml` first. After approving the cost, dispatch **Provision new server** with that handle and `create:rover-<handle>`. The runner checks its IPv4 with ipify and AWS, creates the server powered off behind a dedicated SSH-only firewall, then verifies attachment before booting. Within five minutes of creation it captures one Ed25519 key, reconnects strictly and runs only `true`. No private key goes in cloud-init. It rechecks ownership, restores normal origin rules for subsequent runners, and opens a signed-off, pin-only PR. It merges only on the original base with passing checks and the exact proved head. No per-key approval is required.
3. Confirm the merged record in `deploy/hosts/` before first Deploy. Provisioning itself does not deploy, upload application secrets, change DNS or bypass backup gates. Upgrade all verifiers before using `provision-tofu`. Older consumers reject the new record.

If interrupted, check the private run receipt, provider inventory, `main` and any open PR. Keep an unmerged pin out of service. Nothing retries or deletes automatically, and do not switch to another key. Existing hosts, prior pins (even deleted records) and retired handles require separate lifecycle review.

### After a failed provision

A failed run is not retried: the workflow runs only on a run's first attempt, so **Re-run** skips the job, and a new dispatch refuses while anything from the failed one exists. It refuses a handle that has a server labeled `brain=rover-<handle>` or named `rover-<handle>`, a firewall labeled `brain=rover-<handle>`, or a `deploy/hosts/rover-<handle>.json` anywhere in the history of `main`. Clean up by hand, then dispatch again.

What a run leaves depends on where it stopped. The job log names each resource as it is created (`Provisioning run <run-id>: firewall <id>`, then `server <id>, created …, action <id>`):

- Stopped before the firewall line: nothing at Hetzner. Fix the reported cause and dispatch again.
- After the firewall line: the firewall `rover-<handle>-origin`, labeled `brain=rover-<handle>` and `provision=<run-id>`, allowing SSH only from that run's runner.
- After the server line: also the server `rover-<handle>` with the same labels, powered off or running, and its primary IPv4. If the run got as far as restoring the firewall, it has the normal origin rules.
- Failed in **Publish only the proved binding through a checked PR**: also the branch `ops/first-use-<run-id>` and possibly an open PR, **Enroll new server for <handle>**. The pin in it was proved by that run alone; do not merge it by hand.

To remove them, with the project-scoped token of the intended project:

1. List what carries the handle's label, and check each `provision` label and ID against the failed run's log. Remove nothing that another run created.

   ```sh
   hcloud server list --selector brain=rover-<handle>
   hcloud firewall list --selector brain=rover-<handle>
   ```

2. Delete the server first (a firewall that is still applied cannot be deleted), then the firewall: `hcloud server delete <server-id>`, `hcloud firewall delete <firewall-id>`. Check `hcloud primary-ip list` for an unassigned address the server left and delete it.
3. Close the enrollment PR, if there is one, and delete `ops/first-use-<run-id>`.
4. Confirm `main` has no `deploy/hosts/rover-<handle>.json`, then dispatch **Provision new server** again.

A pin that was merged is an enrolled server, not a failed provision: retire it as described under **Retire an existing pilot**.

If `.github/workflows/deploy.yml` or `.github/workflows/deploy.yaml` contains `snapshot_id` (even in a comment), `init` and `upgrade` refuse in-place refresh before writing files or installing packages. The stock template does not preserve a mandatory snapshot receipt gate. Generate a starter in a separate empty directory and review the differences instead. Keep the deployed checks and their companion scripts together. Do not remove the gate to run a refresh.

## Runtime images

The fleet builds one immutable image per effective Brain version and site pin set. An instance without a site override runs `brain-${brainVersion}`; an instance with one runs `brain-${brainVersion}--<pins>--s<digest>`, the pins spelled out and sorted (`@rizom/site-x@1.2.3` → `rizom-site-x-1.2.3`), with a digest of the exact version and normalized pin set even for short names. Long names omit the readable pins. Distinct requirements that collide are refused, never silently overwritten. Upgrading selects new immutable tags for pinned images; do not overwrite or retag existing registry images as a migration workaround. Every instance with the same version and pins shares one image. A site's pin change therefore builds that site's image and no other, and smoke-to-fleet promotion reuses the smoke-tested image unchanged, because its name already carries its pins. The generated `users/<handle>/.env` of an instance with site pins names its image (`IMAGE_TAG`), so a pin change is a changed config and deploys; a plain instance's env says only its version.

Before reusing an existing image, Build verifies its actual installed Brain and package versions against what its name says it holds. Deploy independently verifies the selected instance's requirements before connecting to the enrolled server or replacing containers, including manual deploys. Verification runs only a manifest-reading command in a read-only, network-disabled container on the CI runner; it never starts the Brain or mounts fleet data. Missing packages, mismatched versions, and verification failures stop the workflow.

Explicit builds (`brain_version` and `site_packages` dispatch inputs) build exactly the dispatched version and pins. Published tags are immutable: the gates reject reuse of an image that does not hold what its name says rather than silently rebuilding it. Recovery of an already deployed incomplete image requires a separately reviewed artifact recovery plan.

## Retire an existing pilot

1. Confirm the exact content repository, DNS names, provider project and server ID. Preview with `HCLOUD_PROJECT` set to the enrolled project. An active pin permits preview only.
2. In a separate reviewed change on `main`, change the matching full fleet binding to `revoked`. Keep the ID, key and user configuration. Drain existing deployments and maintenance; never rerun pre-enrollment jobs. A revoked pin is not authorization to delete a server.
3. From a clean current `main`, preview again. Only after separate destructive approval use the manual Offboard workflow or `--apply --confirm 'sunset:pilot:alice=41,bob=42'` with the **actual** project and sorted handle/ID pairs. Apply requires a GitHub origin and `GH_TOKEN` with Actions read access. It stops if any other workflow is outstanding. The old handles-only confirmation no longer works. Before anything is changed, apply shuts each server down through the Hetzner API and keeps a snapshot image of it, labeled with the handle, server ID and a deletion day 30 days out. If a shutdown or image fails, nothing is archived or deleted. A rerun keeps the image an earlier run took of the same server while its deletion day is still ahead; once that day has come, the rerun takes a fresh image with a new 30-day deletion day. Right before each server is deleted, apply looks the image up again at Hetzner and takes a fresh one if it is gone or due; if that fails, the server is not deleted. The log names each image and its deletion day. **Restore an image only without public networking or behind a deny-all firewall: the brain starts on boot.**
4. If interrupted, leave trust revoked. Review inventory and retry from a fresh current checkout while desired state still exists. An absent label alone never proves deletion. If the server ID, repo or DNS disagrees, stop and investigate. After confirmed deletion and desired-state removal, mark the retained binding `retired` in a separate reviewed change; never reuse it for another server.

## Commands

- `brains-ops init <repo>` — creates the pilot repo scaffold, or refreshes an existing one. A new repo's `brainVersion` is the Brain version released together with this `@rizom/ops`; a rerun never changes it. A rerun rewrites a scaffold file only when it is a copy this or an earlier version generated; it keeps any other copy, and `packageManager` in `package.json`, and lists what it kept. To see this version's copies, run `brains-ops init <empty-dir>` and diff.
- `brains-ops upgrade <repo> [--to <version>]` — runs `bun add --dev --exact @rizom/ops@<version>` (`latest` by default), then the new version's `brains-ops init .`, which lists the files it kept. It refuses, like `init`, before installing anything when Deploy holds a snapshot receipt gate. The scaffolded Upgrade workflow runs it on a schedule and opens a PR; see the operator playbook.
- `brains-ops images:lock <repo> [--brain-version <version>] [--site-packages <pins>]` — writes `deploy/runtime/<image-tag>/package.json` and `bun.lock` for every image the fleet declares, or for one exact Brain version and its site/theme pins, for review and commit before Build. It must run on Bun 1.5.0 and resolves with lifecycle scripts disabled and never builds, publishes, deploys or contacts a host. An existing entry is validated, never refreshed. A failed new entry keeps an `.incomplete` marker and its diagnostics, and Build refuses it. `--site-packages` needs `--brain-version`.
- `brains-ops user:provision <repo> <handle>` — the step inside the **Provision new server** workflow, not an operator command: it refuses outside the first attempt of a `workflow_dispatch` run on `main`, and without `PROVISION_FIRST_USE=allow-fresh-tofu-v1` and `CONFIRM_PROVISION=create:rover-<handle>`. It creates the server, proves its first key and writes `deploy/hosts/rover-<handle>.json`; the workflow commits it and opens the PR. See **After a failed provision** for what a failure leaves.
- `brains-ops crossover:stage <source-repo> <output-dir> <bundle-review.yaml> [site-pins.yaml]` — creates a separate secret-free capability-bundle review copy without mutating the source; the bundle review must match every explicit source selection, and a reviewed pins file is required when hosted site overrides exist
- `brains-ops migrate:provider-keys <repo>` — moves a pilot repo from the single `AI_API_KEY` to `OPENAI_API_KEY`: renames the `aiApiKey` selector and overrides, the `.env.schema` variable (keeping its source) and the deploy secret list, and re-encrypts overriding users' secrets (needs `AGE_SECRET_KEY` only when a user or cohort overrides the key); run `brains-ops init <repo>` afterwards to refresh the deploy scripts
- `brains-ops render <repo>` — regenerates `views/users.md` and fills status columns from built-in live probes (`DNS`, `/health/ready`, unauthenticated `/mcp`). A user under a reserved example domain, such as the scaffold's `alice.example.com`, is not probed and stays `unknown`
- `brains-ops user:add <repo> <handle> --cohort <cohort> [--discord] [--anchor-id <id>] [--anchor-kind <kind> --setup-email-stdin]` — scaffolds a Discord-disabled user by default, a per-user secrets template, and cohort membership; `--discord` enables Discord and `--anchor-id` implies it. The new user has **no content repository** (`contentRepoOverride: false`): the brain keeps its content history on its own server, so set up its off-server backup before real use. For a repository named after the handle, remove that line before the first deploy.
  - For a **new hosted Brain**, verify ownership and the first administrator’s address independently. A contact request is not proof of identity, authority or agreement to pay. Use both flags together only after review. `person` makes the first passkey holder the permanent owner; `team` and `organization` allow administrators to change. This is independent of the public profile.
  - The address is for setup **and default notifications**. Pipe one verified address to standard input, not a command argument. For example, in a private Bash session: `read -rs address && printf '%s\n' "$address" | brains-ops user:add . orchard --cohort trial --anchor-kind team --setup-email-stdin; unset address`. The address is stored in the private registry, not the public profile. Use one writer per checkout. Review the staged user, cohort, mail configuration and costs separately. The command does not provision, deploy, send email or grant access.
- `brains-ops onboard <repo> <handle>` — creates/seeds the user's content repo using `CONTENT_REPO_ADMIN_TOKEN` for GitHub repo administration and `GIT_SYNC_TOKEN` for git clone/push. Set `contentRepoOverride: false` in `users/<handle>.yaml` for a user without a content repo: nothing is created, the brain syncs with no remote and keeps its content history on its own server, so give it an off-server backup first
- `brains-ops user:offboard <repo> <handle>...` — preview retirement; see the required approvals below
- `brains-ops offboard:prune-backups [--dry-run]` — deletes offboarded servers' final images once their deletion day has come; the scheduled Prune offboard backups workflow runs it with `HCLOUD_TOKEN`; offboarding itself never deletes an image
- `brains-ops age-key:bootstrap <repo>`
- `brains-ops ssh-key:bootstrap <repo>`
- `brains-ops cert:bootstrap <repo>` — without a handle this requests a shared wildcard and sets the zone to Full (strict). Use `--handle <handle>` for a dedicated origin certificate as described below.
- `brains-ops secrets:push <repo>`
- `brains-ops secrets:encrypt <repo> <handle>` — for a TLS override, stage both `certificatePem` and `privateKeyPem` in the ignored `users/<handle>.secrets.yaml`. Other edits keep the existing pair. `CERTIFICATE_PEM`, `PRIVATE_KEY_PEM` and their `_FILE` variants are no longer per-user inputs. If no user pair is present, clear these variables in the shell and local environment file before encrypting. The generated deployment script checks the decrypted leaf certificate and its matching unencrypted private key before exporting any secrets. Put the leaf first if supplying a chain. Only omission of both fields keeps shared defaults; invalid overrides stop deployment. A matching pair alone does not establish the approved names, issuer or listener identity.
- `brains-ops secrets:ensure-keys <repo>`: gives every brain without one its own encryption key; the Reconcile workflow runs it
- `brains-ops verify-user <repo> <handle>` — checks `/health/operate`, unauthenticated `/mcp`, and site-enabled browser/Studio routes
- `brains-ops recover:retire-legacy-projection-job <database> <job-id> --type <legacy-type> --dry-run` — verifies that one exact pre-scheduler projection job has no owner or partial progress; replace `--dry-run` with `--confirm retire:<job-id>` only after reviewing the result
- `brains-ops stress:directory-sync <repo> <handle> --profile <regression|load|stress> --confirm stress:<handle>` — runs a smoke-only, reversible directory-sync workload and writes structured evidence
- `brains-ops stress:directory-sync:verify-access <repo> <handle> --confirm stress:<handle>` — clones the smoke content repository and verifies push authorization with `git push --dry-run`, without creating a ref or starting a workload
- `brains-ops stress:directory-sync:cleanup <repo> <handle> --confirm stress:<handle>` — idempotently removes residual stress probes
- `brains-ops smoke:health-watchdog <repo> <handle> --confirm watchdog-smoke:<handle> --run-id <id>` — verifies fleet watchdog selection and restart-budget isolation on the smoke host
- `brains-ops smoke:health-watchdog:cleanup <repo> <handle> --confirm watchdog-smoke:<handle> --run-id <id>` — removes deterministic residual watchdog smoke fixtures
- `brains-ops bump <repo> <cohort|handle> (--brain <version> | --site <version>) [--contains <sha>] [--brains <dir>]` — proposes a pin and any new runtime locks in a PR from a fresh worktree of `origin/main`. Checks the published `gitHead` and optional commit ancestry. Success means **PR opened**, not deployed. Review the exact head and any new dependencies independently. Approved merges still trigger normal CD. Run only in a trusted operator checkout: Git and `gh` use the caller's credentials. Do not give a routine requester an operator session.
- `brains-ops reconcile-cohort <repo> <cohort>`
- `brains-ops reconcile-all <repo>`
- `brains-ops reconcile-all <repo> --dry-run` — reconciles an isolated copy twice with external content-repository access blocked, lists both passes' changed files, and requires second-pass zero drift

`render` owns the observational `views/users.md` projection. Onboard and reconcile commands own generated per-user config and never rewrite live observed status in that view.

### Dedicated origin certificates

`brains-ops cert:bootstrap <repo> --handle <handle>` **issues a new certificate**. It does not change zone settings, publish secrets, deploy, renew or revoke. Use a trusted operator checkout and reviewed registry. Confirm Full (strict) separately. Never combine this mode with `--push-to`; `shared` is reserved.

- Provide `CF_API_TOKEN` for issuance and the same **shared** `CF_ZONE_ID` as Deploy, even for delegated zones. Supply `ORIGIN_CA_FILE` (absolute path to the RSA Origin CA root) and its independently approved `ORIGIN_CA_SHA256` (uppercase colon-separated) in the operator environment, not in the target repo. Disable automatic environment-file loading. Check the resolved names against the actual deployment, including any custom aliases outside the registry.
- The request includes the primary, preview and configured `www` names only. For example, `notes.example.org` on the shared `example.org` zone needs `notes-preview.example.org`, not `*.notes.example.org`. Overlapping pilot names stop issuance. The returned leaf must match the new key, exact names and pinned issuer. Both certificates must have more than 30 days left.
- Keep `.brains-ops/certs/<handle>/` private. The command reserves this directory before contacting the provider. An existing directory blocks another request. After a failure or lost response, reconcile with the provider before doing anything else. A local directory is not a fleet-wide lock: serialize attempts across operators and machines.
- Keep `issuance.json` separately for review. It records names, serial, fingerprints and both expiries; it is **not** deployment approval. Plan renewal before the earlier expiry. Stage the pair from `secrets.yaml` only in that user's ignored secrets file, preserving unrelated edits. Encrypt it and secure the recovery copy. Never commit plaintext. Review the actual origin listener for every name against the approved pins after deployment, not just the public edge. Retain the previous credentials for rollback until the switch is independently verified.

### Per-user plugin configuration

Use canonical plugin configuration in `users/<handle>.yaml`, not edits to generated `brain.yaml`:

```yaml
plugins:
  dashboard:
    ask: true
```

The generator composes an object before serializing once. Explicit per-user fields override generated defaults; nested maps merge, arrays replace, and `false` is preserved. Null deletion markers remain in the generated document until the app resolves runtime defaults. Both stages use the same shared merger. The operator validates the configuration map shape; individual plugin schemas remain authoritative in the app.

The example enables only the dashboard Ask tab. It does not activate guest access, change allowances, or supply authored content. Users without `plugins` retain the same configuration values. New or changed configuration uses the standard YAML formatter. Reconciliation compares YAML values before writing an existing `brain.yaml`, so formatting-only differences are left untouched and cannot schedule unrelated deployments. Malformed or substantively changed configuration is regenerated.

## Directory-sync stress profiles

Directory-sync stress is deliberately smoke-only. The handle, domain, and content repository must each identify smoke, and the operator must pass the exact `stress:<handle>` confirmation. The runner refuses production-like targets. The smoke user must also declare the hermetic posture below; reconcile and deploy it before running the workload:

```yaml
embeddingEnabled: false
topicExtractionEnabled: false
skillDerivationEnabled: false
swotDerivationEnabled: false
```

- `regression`: add 20 files, update all 20, then delete them;
- `load`: ramp through 50, 150, and 350 files, update 350, rename 100, update again, then delete all probes;
- `stress`: continue the same deterministic ramp to 700 files and 200 renames.

Each run creates a rollback branch, gates on health failures during the monitored workload window, preserves warmup and cleanup health samples as evidence without poisoning that gate, samples container CPU/memory/PIDs, detects watchdog restarts even when Docker's restart counter remains zero, rejects external AI usage, waits for Git and entity persistence, and always attempts cleanup. JSON, Markdown, and samples are written under `.brains-ops/stress/` unless `--artifacts-dir` is supplied. The brain's log stays on the server, as it can hold sign-in links and what people wrote; the command prints how to read it there. The scaffolded `Directory Sync Stress` workflow runs a weekly regression and supports manual profiles. Its manual `verify_only` mode exercises the Bitwarden/Varlock content credential path through clone and a dry-run push, skips the workload, and does not schedule cleanup. Workload runs retain a separate `always()` cleanup job. Successful idempotent cleanup also prunes retained stress backup branches; branches remain available when probes remain for recovery. The workflow never deploys or targets a non-smoke user.

## Health watchdog smoke

The scaffolded manual `Health Watchdog Smoke` workflow uses the same pilot desired state, Hetzner lookup, Bitwarden/Varlock deploy key, and `deploy-<handle>` concurrency boundary as fleet deployment. It refuses non-smoke handles/domains and requires `watchdog-smoke:<handle>` confirmation. The runner requires the installed watchdog to match the packaged canonical payload, exercises that installed script, and verifies the deployed image label, active timer, exact selector, liveness healthcheck, diagnostics, negative container isolation, and three-per-hour restart budget without restarting the deployed rover. Evidence is uploaded from `RUNNER_TEMP`; an independent `always()` cleanup job removes deterministic temporary containers and remote files.

## Scope

`brains-ops` lives in the `brains` monorepo and is consumed as a separate package.

The active loader accepts one schema requiring `bundleContract: capability-bundles-v1` and the nine capability/policy bundle IDs. Offline parsing of prior desired state is isolated to `crossover:stage` and is never used by render, verify, or reconciliation paths.

Crossover staging excludes source `.git`, `.operator`, `.brains-ops`, `.turbo`, `dist`, `node_modules`, plaintext `.env`/`.env.local`, and `*.secrets.yaml` artifacts. It generates fresh per-user `.env` selector files in the review copy without copying source secret values. A review manifest must name both sides of the pilot selection and every explicit cohort selection; source drift fails staging:

```yaml
bundleContract: capability-bundles-v1
pilot:
  sourceBundles: [core]
  targetBundles: [core, media, web, chat]
cohorts:
  sites:
    sourceBundles: [core, site, publishing]
    targetBundles:
      [core, media, automation, web, chat, site, publishing, federation]
```

Hosted sites must also be enumerated in a separate reviewed file; staging rejects missing, extra, or identity-mismatched pins instead of inferring versions:

```yaml
sites:
  example:
    package: "@rizom/site-example"
    version: 0.2.0-alpha.1
    theme: "@rizom/theme-example"
    themeVersion: 0.2.0-alpha.1
```

It operates on a separate private data repo, such as `rover-pilot/`, which stores:

- `pilot.yaml`
- `users/*.yaml`
- `cohorts/*.yaml`
- generated `views/users.md`
- generated per-user config under `users/<handle>/brain.yaml`
- generated per-user env selectors under `users/<handle>/.env`
