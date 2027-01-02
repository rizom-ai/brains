# Operator Playbook

## Deploy contract files

Treat these as checked-in deploy artifacts in the pilot repo:

- `.env.schema`
- `deploy/kamal/deploy.yml`
- `deploy/scripts/`
- `.github/workflows/build.yml`
- `.github/workflows/deploy.yml`
- `.github/workflows/directory-sync-stress.yml`
- `.github/workflows/health-watchdog-smoke.yml`
- `.github/workflows/offboard.yml`
- `.github/workflows/offboard-backups.yml`
- `.github/workflows/reconcile.yml`

`.env.schema` is the single source of truth for required and sensitive deploy vars.
The deploy scripts and workflows should read from that contract instead of inventing a second list.

The fleet has one image topology:

- one immutable image is published for each effective Brain version and site pin set: `brain-${brainVersion}` for instances without a site override, `brain-${brainVersion}--<pins>--s<digest>` for instances with one (sorted readable pins plus an exact-identity digest; long names omit readable pins); this format selects new immutable tags, never overwrites existing registry images
- instances with the same version and pins share an image; a site's pin change builds that site's image and no other
- generated `users/<handle>/.env` carries `BRAIN_VERSION=<brainVersion>`, and `IMAGE_TAG=<tag>` for an instance with site pins
- build and deploy derive the same effective image tag from the resolved registry

## Moving to a release

```sh
brains-ops bump . <cohort> --brain <exact-version> [--contains <brains-sha>]
brains-ops bump . <handle> --site <exact-version>
```

`bump` works in its own worktree of `origin/main`, so it is safe while another session uses this checkout. It refuses a version that is not published or does not contain `--contains` (checked in the brains checkout at `--brains <dir>`, by default `../brains`). It locks the runtime images with a fresh Bun cache, commits the pin and any new locks, pushes `work/bump-<target>-<brain|site>-<version>` and opens a PR against `main`. It refuses when `main` moved during the run or that branch already exists. Success prints `Proposed <url> at <head>. Not merged or deployed.`: `bump` never merges or deploys. Review the PR's exact head and any new runtime dependencies, then merge it. The merge to `main` starts Build and Reconcile, and Reconcile starts Deploy, as for any change to the pins. Brain versions are pinned per cohort, site versions per user.

## Reviewed runtime dependencies

Use Bun 1.5.0 to prepare the full dependency graph before building a new image:

```sh
brains-ops images:lock .
# Or prepare one version/pin set before promotion:
brains-ops images:lock . --brain-version <exact-version> --site-packages "<exact site/theme pins>"
```

Review and commit each new `deploy/runtime/<image-tag>/package.json` and `bun.lock`
together with its desired-state change. The manifest pins Brain and exactly that
image's site/theme packages, and overrides `postcss-selector-parser` to 7.1.6.
Review fresh runtime audit and behavior checks; a frozen lock is not proof that
bundled code, operating-system packages, or every dependency is vulnerability-free.

The command resolves dependencies with lifecycle scripts disabled; it does not
build, publish, deploy, decrypt secrets, or inspect fleet hosts. Existing entries
are validated and left untouched, never refreshed. A failed new entry retains an
`.incomplete` marker and diagnostic files and blocks reuse; inspect and preserve
that evidence before separately approving any recovery.

Build refuses missing, incomplete, or mismatched manifests. Docker copies only the
reviewed manifest and lock for the selected tag and installs production packages
with `--frozen-lockfile --ignore-scripts`; it never resolves updates with `bun add`.
Commit both inputs: changing only the manifest without a matching lock fails the
frozen install before publication.

Existing published tags remain immutable and are not rebuilt by adopting this
scaffold. Existing-image verification still checks only the exact top-level Brain
and site/theme versions; it does not certify a legacy image's transitive graph.
The parser fix reaches running instances only through a separately approved new
image/version rollout, never by overwriting a deployed tag.

## Version bump flow

First generate and review the matching runtime locks. When `pilot.yaml.brainVersion` changes and you push:

1. build publishes each missing image, named by Brain version and site pins, and verifies existing images against what their names say they hold
2. reconcile refreshes generated `users/<handle>/.env`
3. deploy runs for handles whose generated config changed
4. generated file commits happen once in a final aggregation step after the deploy matrix finishes

Every external site and theme package has its own exact version pin. A cohort or
pilot brain-version bump never changes those package versions implicitly; update each
pin deliberately from reviewed package and image evidence.

Smoke-first upgrades build the canary's image, named by its pins, before promotion.
Moving other instances onto the tested Brain version reuses that image where their
pins match it and builds their own where they do not. Explicit Build dispatches build
exactly the dispatched version and `site_packages` pins.

Deploy verifies the actual installed Brain and selected instance's site/theme
versions on the CI runner after image readiness and before provisioning or
container replacement. It reads manifests in a read-only, network-disabled
container without starting the Brain or mounting fleet data. Missing packages,
wrong versions, or verification failures block deployment, even on manual runs.
Never bypass this gate or overwrite a deployed tag to recover an older incomplete
image; review artifact recovery separately.

When a push changes only deploy contract files and no generated `users/<handle>/.env` or `users/<handle>/brain.yaml` files, the deploy workflow exits through its explicit no-op path and prints `No affected user configs; skipping deploy.`

They are scaffolded from `@rizom/ops`, then versioned in this repo like any other deploy contract.

## Verified pre-deploy rollback snapshots

Deploy creates and verifies one target-scoped rollback snapshot after SSH and image readiness, immediately before optional stale-lock release and `kamal setup`. A snapshot failure stops the workflow before container replacement. The current runtime must be ready with an idle job queue; degradation a plugin reports is named in the log and backed up, not refused, because a deploy is often its fix. A server where no brain ever wrote anything reports `not applicable`, also after a failed first deploy. Two brains running on one server stop the deploy.

Each snapshot contains transaction-consistent online captures of the six canonical SQLite databases, database hashes and `quick_check` results, the deployed `brain.yaml`, sanitized container and mount metadata, and the Directory Sync checkout. Git capture includes all refs, an observed remote head, staged and unstaged binary patches, and mode-preserving archives of untracked and ignored files. Capture performs no checkout mutation or remote write.

A brain that is stopped, restarting, unhealthy or not ready cannot make that snapshot. The deploy then stops it if it runs, archives its durable directories as they are in `state.tar`, compares the archive with the files, and starts it again. The log names what it found. So a deploy can repair such a brain, and a failed deploy can be run again, without skipping the snapshot.

Deploy also keeps the running brain's `brain.yaml` in `/opt/brain-before-deploy` and puts it back when the new brain does not start. If the runner was lost, the next deploy for the handle puts it back first.

The log of a failed deploy shows what Kamal did, what the brain itself says when it gives up (lines that start with `brain:`), the state of each container, and the proxy's own messages. The rest of the brain's log and the proxy's requests stay on the server, because they can hold sign-in links, addresses and what people wrote. Read them there with `docker logs "$(docker ps --latest --quiet --filter label=role=web)"`.

Verified snapshots are finalized atomically under:

```text
/opt/brain-state/backups/predeploy-<handle>-<target>-<UTC timestamp>/
```

Files use mode `0600` and the directory uses `0700`. A `.incomplete` directory is diagnostic evidence, never a rollback point. Checksums and the versioned manifest must verify before finalization. The default retention is five verified snapshots per target; incomplete or unverified directories do not count, and neither the snapshot created by the current deployment nor the newest one a healthy brain made is ever pruned.

These are same-server rollback snapshots, not off-host disaster recovery. Push, reconcile and ordinary manual deploys always take one, and there is no automatic restore.

A runtime whose own startup work keeps its job queue busy never passes the idle gate, so no deploy can replace it. For that case only, a manually dispatched Deploy can skip the snapshot once the operator has confirmed that the target's last verified snapshot stands:

```sh
gh workflow run Deploy --ref main \
  -f handle=<handle> \
  -f skip_predeploy_backup=true
```

The input is off by default and scoped to one handle; push and reconcile deploys carry no inputs, so their snapshot always runs.

Restoration requires separate approval: stop replacement/application processes, recheck the selected snapshot's checksums, preserve the current state, restore databases and exact Git state, then validate health, queues, Git checkpoints, durable export intents, preview, and production output before reopening the target.

## Retired projection job recovery

A pre-scheduler projection job can remain active after its handler type is retired. Current runtime health reports active job types missing from the finalized execution inventory as degraded. Do not restart repeatedly or relax the snapshot idle gate.

Use the recovery command only after read-only evidence proves all of the following for one exact row:

- its type is one of the command's fixed legacy projection types;
- the installed runtime no longer contains that handler;
- attempt, worker-session, lease, and heartbeat ownership are all absent;
- no durable progress snapshot or result exists.

Preview the exact row first:

```sh
bunx --package @rizom/ops@<exact-version> brains-ops \
  recover:retire-legacy-projection-job \
  /data/brain-jobs.db <job-id> --type <legacy-type> --dry-run
```

After separate operator review, replace `--dry-run` with the exact confirmation `--confirm retire:<job-id>`. The command atomically fences against ownership or progress appearing between inspection and retirement, and fails closed if the row changed. It is not a general job cancellation API and cannot retire arbitrary job types. Require operational health and a fully idle queue afterward, then run the unchanged canonical predeploy snapshot and Deploy workflow.

## Canonical contract crossover maintenance window

Do not run this procedure without explicit operator approval. The canonical desired state, canonical `@rizom/ops`, and unified runtime image form one contract and must move or roll back together. Complete `docs/canonical-crossover-record.md` as the approval evidence without adding secret values.

Before the window, record and review:

- the prior pilot commit and exact `@rizom/ops` version;
- every prior runtime image tag and immutable digest;
- the reviewed canonical pilot commit;
- the exact unified `@rizom/brain` and `@rizom/ops` versions;
- every unified image tag and immutable digest;
- canary-first rollout order, followed by the remaining cohorts;
- expected `/health/operate` version, unauthenticated MCP response, site marker, and content repository identity for each posture.

Run `bunx brains-ops reconcile-all <canonical-review-copy> --dry-run` against the isolated review copy. The command blocks external content-repository access, leaves the review copy untouched, lists both passes' changed files, and must report second-pass zero drift. Reconciliation owns generated per-user config; only `render` owns the observational `views/users.md` projection.

During the approved window:

1. Freeze unrelated merges and releases. Wait for active Build, Reconcile, and Deploy runs to finish, then disable all three pilot workflows with `gh workflow disable build.yml`, `gh workflow disable reconcile.yml`, and `gh workflow disable deploy.yml`.
2. Publish and verify the reviewed unified runtime and matching ops artifacts. Do not update pilot desired state until the exact versions are installable and the expected images can be built.
3. Apply the reviewed canonical pilot revision while automation remains disabled. Confirm repository names, server/domain identity, content repositories, secret selectors, image names, and tag identity against the review diff.
4. Enable only Build, run it for the canonical desired-state revision, and record every resulting image digest. Stop if the observed digest set differs from the cutover record.
5. Enable only Reconcile, run it once, and review its generated per-user config commit. It must not rewrite `views/users.md`, and no generated file may combine canonical config with a retired image version.
6. Enable Deploy and deploy one handle at a time in the approved order. After each deploy, run `bunx brains-ops verify-user . <handle>`, render observed fleet status, and complete the manual identity, content-sync, and app-managed site checks.
7. Run Reconcile a second time. Require no reconciler-owned generated diff and no deploy work before re-enabling normal automation and lifting the merge/release freeze. Observed status rendering remains separate from this convergence gate.

If any gate fails, disable all three workflows again. Restore the prior pilot desired-state and dependency revision, reconcile with the prior ops version, and redeploy the prior image tag/digest as one rollback pair. Verify the prior `/health/operate` version and identity/content/site checks before re-enabling automation. Never restore only config or only an image.

## Directory-sync stress gate

Use the manual `Directory Sync Stress` workflow only against a disposable smoke user. It refuses a target unless the handle, domain, and content repository all identify smoke, the confirmation input exactly matches `stress:<handle>`, and the user desired state declares the hermetic posture below. Reconcile and deploy this posture before running the workload:

```yaml
embeddingEnabled: false
topicExtractionEnabled: false
skillDerivationEnabled: false
swotDerivationEnabled: false
```

Before authorizing a workload, dispatch the workflow once with `verify_only: true`. That mode loads the same Bitwarden/Varlock content credential, clones the smoke content repository, and runs `git push --dry-run` against a temporary stress ref. It creates no ref, performs no content write, does not contact the deployed runtime, and skips cleanup because no probes were created.

Profiles are deterministic and reversible:

- `regression`: 20 probes;
- `load`: ramps to 350 probes, updates all, renames 100, updates again, then deletes all;
- `stress`: ramps to 700 probes and renames 200 before cleanup.

The workflow loads operator credentials through Bitwarden/Varlock, but it is separate from Deploy and cannot deploy an image. It creates a rollback branch before the first content write, gates on health timeouts, watchdog restarts, and external AI usage during the monitored workload window, preserves warmup and cleanup samples as evidence, uploads JSON and Markdown artifacts, and runs an independent idempotent cleanup job with `if: always()`. Once cleanup confirms that no probes remain, it also prunes retained `ops/directory-sync-stress-backup-*` branches; if probes remain, the branches stay available for recovery.

Treat any gated health failure, restart, OOM, residual probe, or entity-baseline drift as a failed gate. Do not restart the target during measurement. Recovery is a separate operator action after evidence collection. The brain's log is not among the artifacts, which anyone can download from a public repository: the run prints the command that reads it on the server.

## Health watchdog smoke gate

Use the manual `Health Watchdog Smoke` workflow only after the `smoke` fleet user has completed a normal Deploy run. The workflow shares the `deploy-<handle>` concurrency group, resolves the server from pilot desired state through Hetzner, loads the existing deploy SSH key through Bitwarden/Varlock, and refuses targets whose handle and domain do not identify smoke. Confirm with `watchdog-smoke:<handle>`.

The smoke does not deploy or replace the installed systemd units. It verifies that the installed watchdog exactly matches the packaged canonical payload, then exercises that installed script. It also verifies the deployed rover image label, exact-label selector, active timer, and `/health/live` Docker healthcheck. While holding the timer's global lock, it creates temporary containers for eligible unhealthy, unrelated service-labelled unhealthy, false-labelled unhealthy, and eligible healthy cases. It then requires exactly three eligible restarts followed by budget suppression, diagnostics and state only for the eligible fixture, and no restart of the deployed rover or ineligible fixtures.

The primary job uploads remote incident, state, and command evidence. An independent `if: always()` cleanup job removes deterministic fixture names and remote temporary files using the same workflow run ID. Treat missing evidence, unexpected eligibility, deployed-container movement, cleanup failure, or any non-smoke target rejection as a failed gate.

## Stale deploy lock recovery

Kamal intentionally leaves its remote deploy lock in place when a deployment is cancelled or interrupted. Confirm that no deployment for the user is still active before releasing the lock, then use the deploy workflow's explicit recovery input:

```sh
gh workflow run Deploy --ref main \
  -f handle=<handle> \
  -f release_stale_lock=true
```

Recovery is opt-in and scoped to one handle. Normal push, reconcile, and manual deploy runs never remove a lock automatically.

## Bootstrap flow

For this fleet, operator-local secret material remains the source of truth during onboarding and rotation. The repo stores encrypted per-user secrets, not raw values.

For a new pilot user, the operator bootstrap order is:

1. `bunx brains-ops age-key:bootstrap <repo> --push-to gh`
2. `bunx brains-ops ssh-key:bootstrap <repo> --push-to gh`
3. `bunx brains-ops cert:bootstrap <repo> --push-to gh`
4. `bunx brains-ops secrets:encrypt <repo> <handle>`
5. `bunx brains-ops onboard <repo> <handle>`

`age-key:bootstrap` keeps a repo-local canonical age identity under `.brains-ops/age/identity.txt`, writes the matching public recipient to `pilot.yaml.agePublicKey`, and can push the private key to GitHub as `AGE_SECRET_KEY`.

The shared cert bootstrap writes local cert artifacts under `.brains-ops/certs/shared/`, which stays repo-local and ignored by git.

Preview hosts use the shape `<handle>-preview.example.com`, so one wildcard origin cert for `*.example.com` covers both the primary and preview hosts for every pilot user.

## Pilot user offboarding

Use the manual **Offboard** workflow for explicit pilot retirement. It is the only
supported path that removes both checked-in desired state and provider resources.
Normal reconcile/deploy changes never imply destruction.

1. Enter a comma-separated handle list. The command sorts and deduplicates it.
2. Run with `apply: false` and review the exact servers, DNS records, and content
   repositories in the plan.
3. Enter the exact confirmation printed by the dry run. It names the Hetzner
   project and each handle's server ID, in handle order:
   `sunset:<project>:<handle>=<server-id>,...`, for example
   `sunset:pilot:alice=41,bob=42`. A handles-only confirmation is refused.
4. Rerun with `apply: true`.
5. Verify the workflow's bot commit removes user YAML, encrypted secrets, generated
   user directories, cohort membership, and rows from `views/users.md`.

Before changing anything, the apply path shuts each server down through the Hetzner
API and keeps a snapshot image of it. The image is labeled with the handle, server ID
and a deletion day 30 days out, and the log names it. If a shutdown or image fails,
nothing is archived or deleted. A rerun keeps the image an earlier run took while its
deletion day is still ahead and Hetzner shows that the server stayed off since, and
otherwise takes a fresh one with a new 30-day deletion day. Right before each server
is deleted, apply looks the image up again at Hetzner and takes a fresh one if it is
gone, due or older than the server's last use; if that fails, the server is not
deleted. Only then does it archive each private content repository, delete the user's main and preview
DNS records, destroy the dedicated Hetzner server, and remove desired state.
Custom-domain users also lose their managed `www` record. The operation is idempotent.

**Restore a final image only without public networking or behind a deny-all
firewall:** the brain starts on boot and would otherwise act again. The scheduled
**Prune offboard backups** workflow deletes images whose deletion day has come;
offboarding itself never deletes an image.

The equivalent operator-local commands, with `HCLOUD_PROJECT` set to the enrolled
project, are:

```sh
bunx brains-ops user:offboard . alice bob
bunx brains-ops user:offboard . alice bob \
  --apply --confirm sunset:pilot:alice=41,bob=42
```

Use the confirmation the preview printed, not this example.

The deploy handle resolver ignores deleted users, so the generated-file deletions in
the offboarding commit cannot route those handles back through onboarding/deploy.

## Upgrading operator behavior

The pilot repository pins `@rizom/ops` in `package.json`. The scheduled and manually dispatched Upgrade workflow owns routine upgrades to that pin. It refreshes the scaffold on a branch and opens a reviewable PR; it does not change runtime desired state or authorize a deployment.

A refresh rewrites a scaffold file only when it is a copy that this or an earlier version generated. Any other copy is kept as it is, because it may hold your edits; so is `packageManager` in `package.json`. A kept file takes none of the new version's changes. `brains-ops upgrade` and `brains-ops init` print every kept file, and a `packageManager` that differs from the scaffold's; in CI the list is in the log of the **Upgrade operator tooling** step. To see the new copies, run `bun x brains-ops init <empty-dir>` and diff each listed file against its copy there; carry over what you need by hand. `pilot.yaml` and the example cohort, user and crossover record are yours and never listed.

Because scaffold refreshes can update `.github/workflows/*`, the workflow must not push with its Actions `GITHUB_TOKEN`. Configure a dedicated GitHub App:

1. Install it only on this pilot repository.
2. Grant repository permissions `Contents: Read and write`, `Pull requests: Read and write`, and `Workflows: Read and write`; grant nothing else.
3. Store its App ID as the repository Actions variable `OPS_UPGRADE_APP_ID`.
4. Store its private key as the repository Actions secret `OPS_UPGRADE_APP_PRIVATE_KEY`.

The workflow explicitly requests only those three permissions. Checkout persists no credential. After the freshly published `@rizom/ops` finishes, the workflow checks whether it produced a change; only then does it mint a short-lived, repository-scoped App token for the push-and-open-PR steps. A credential that can rewrite `.github/workflows/` therefore does not exist while upgraded package code runs.

If `OPS_UPGRADE_APP_ID` is unset, or token creation, branch push, or PR creation fails, the run stops with a non-zero status. Repair the CI credential path; never fall back to an operator's personal SSH key or token.

Adopting this credential flow in an existing pilot repository requires one explicitly reviewed bootstrap PR because the old Upgrade workflow cannot update itself. After that merge, routine upgrades run entirely in CI:

1. dispatch Upgrade with an exact version, or let its schedule select `latest`;
2. review the generated package, lockfile, deploy-script, and workflow diff;
3. merge the upgrade PR only after its checks pass;
4. change runtime desired state separately through the approved canary or fleet rollout flow.

## Canonical verification notes

Use the verification script after deploy:

```sh
bunx brains-ops verify-user . <handle>
```

For every bundle posture it checks:

- `https://<handle>.example.com/health/operate` returns `200`;
- unauthenticated `POST https://<handle>.example.com/mcp` returns the expected auth failure;
- background jobs are not repeatedly failing, except for missing optional integrations.

A `core`-only instance is MCP-only; a bare `GET /` may return `401` without indicating a bad deploy. When `site` is selected, verification also checks the browser and Studio/login surfaces.

Manual checks that remain:

- initial app-managed site output is correct for the expected content/theme;
- content repository identity and runtime sync are healthy;
- passkey setup/handoff is completed from the setup email.

## One-user canonical site canary

Run this before adding custom site/theme packages or rolling a larger browser/Studio-first cohort.

1. Create or choose a canary cohort with explicit bundles:

   ```yaml
   bundles:
     - core
     - site
     - publishing
   ```

2. Add exactly one canary user to that cohort.
3. For browser/Studio-first onboarding, configure setup email in `users/<handle>.yaml`:

   ```yaml
   setup:
     delivery: email
     email: user@example.com
   ```

4. Encrypt the user's secrets and commit only the `.age` file.
5. Run `bunx brains-ops onboard . <handle>`.
6. Run `bunx brains-ops verify-user . <handle>` with no custom site/theme overrides.
7. Ask the user to complete passkey setup from the setup email.
8. Continue to visual customization only after the canary is healthy.

Rollback must restore the prior desired-state revision and prior runtime image together. Never pair canonical config with the retired image, or retired config with the canonical image.

## Hosted site and theme package contract

Start with the public [site mockup migration guide](https://github.com/rizom-ai/brains/blob/main/docs/site-mockup-migration.md), then apply these hosted-fleet requirements:

- A site package must default-export `defineSite(...)` and import its authoring API only from `@rizom/site`.
- A theme package must default-export its CSS as a string. Hosted custom themes currently use the `@rizom/*` scope so the fleet image installs them with the site package; `@brains/*` themes are bundled with `@rizom/brain`.
- Site and custom theme packages must be public npm packages that install without registry credentials.
- Site, theme, and brain packages publish independently. Hosted configuration requires exact site and external-theme version pins and never derives one package version from another.
- Keep site structure and theme CSS in separate packages. Do not put private content or secrets in either package.

Configure a user in `users/<handle>.yaml`:

```yaml
siteOverride:
  package: "@rizom/site-example"
  version: <exact-site-version>
  theme: "@rizom/theme-example"
  themeVersion: <exact-theme-version>
```

Missing external package versions fail desired-state validation. An instance runs the
image named by its Brain version and its own pins, so a site/theme pin can change on its
own: the push builds that image and redeploys that instance. Published tags remain
immutable; a new pin set is a new tag. Bundled `@brains/*` themes omit `themeVersion`
because they are not installed as separate packages.

### Custom-package canary and rollback

1. Confirm the exact site/theme versions are public-installable without npm credentials.
2. Apply the exact package names and versions to one healthy canonical site canary.
3. Push desired state and let the normal Build → Reconcile → Deploy chain create the canary's image and update the canary.
4. Run `bunx brains-ops verify-user . <handle>`.
5. Manually verify the site, theme, Studio, content sync, and passkey sign-in before adding more users.

To roll back, remove or change `siteOverride`, then reconcile and redeploy that user.
Never mutate an existing image tag.

## Setup email checklist

Use this for browser/Studio-first users who should receive their own first-passkey setup link by email.

1. Add setup delivery to the user file:

   ```yaml
   setup:
     delivery: email
     email: user@example.com
   ```

2. Configure these GitHub Secrets before deploy:
   - `MAIL_API_KEY`
   - `MAIL_FROM`

3. Reconcile/deploy the user or cohort:
   - `bunx brains-ops onboard . <handle>`
   - or `bunx brains-ops reconcile-cohort . <cohort>`

4. Verify the generated `users/<handle>/brain.yaml` contains `auth-service.setupEmail` set to the user's address and `email` interface config.
5. Ask the user to complete passkey setup from the email link, then use:
   - Dashboard: `https://<handle>.example.com/`
   - Studio: `https://<handle>.example.com/studio`

Notes:

- The setup URL is generated and sent by the running brain; operators should not scrape logs or SSH into the instance to retrieve it.
- The auth service owns setup email dedupe. It should not resend for the same persisted setup token after restart, but should retry failed delivery and resend after token rotation.
- `MAIL_FROM` is not marked required because fleets without email setup can omit it, but it is required for users with `setup.delivery: email`.

## AT Protocol smoke/config checklist

Use this when enabling AT Protocol publishing for a single pilot user.

1. Add the public PDS identifier to the user file. Prefer the account DID as
   the identifier — it survives handle changes. Add `accountDid` too when the
   member wants their handle verified against their subdomain
   (`@<handle>.<domainSuffix>`): the brain then serves it at
   `/.well-known/atproto-did` and Bluesky's "I have my own domain" HTTP
   verification passes with no DNS records.

   ```yaml
   atproto:
     identifier: did:plc:example123
     accountDid: did:plc:example123
   ```

   Only for the PDS account designated by the protocol authority's `_lexicon`
   DNS TXT record, also set `lexiconAuthority: true`. Every other fleet user
   must omit it.

2. Put the app password in `users/<handle>.secrets.yaml`:

   ```yaml
   atprotoAppPassword: <app-password>
   ```

3. Encrypt the per-user secret payload:
   - `bunx brains-ops secrets:encrypt . <handle>`
4. Reconcile/deploy the user or cohort:
   - `bunx brains-ops onboard . <handle>`
   - or `bunx brains-ops reconcile-cohort . <cohort>`
5. Verify the generated `users/<handle>/brain.yaml` contains `plugins.atproto.identifier` (plus `accountDid` and `lexiconAuthority` when configured) and `appPassword: ${ATPROTO_APP_PASSWORD}`.

Notes:

- The ATProto identifier and authority flag are public instance config and belong in `users/<handle>.yaml`. Only the DNS-designated authority account may set `lexiconAuthority: true`.
- The ATProto app password is secret and belongs only in the encrypted per-user secret payload.
- For smoke deployments, pin only the smoke cohort/user to the released brain version that contains ATProto support.

## Resend newsletter checklist

Use this when a pilot user's brain sends its newsletter through Resend.

1. Create a full-access API key in the user's Resend account (the newsletter manages contacts and broadcasts, which a sending-only key cannot).
2. Put it in `users/<handle>.secrets.yaml`:

   ```yaml
   resendApiKey: <resend-api-key>
   ```

3. Encrypt the per-user secret payload:
   - `bunx brains-ops secrets:encrypt . <handle>`
4. Add `newsletter` to the user's capabilities and configure the provider in `users/<handle>.yaml`:

   ```yaml
   plugins:
     newsletter:
       provider:
         type: resend
         apiKey: ${RESEND_API_KEY}
         segmentId: <segment-id>
         from: "Name <sender@verified-domain>"
   ```

5. Reconcile/deploy the user or cohort, then check the brain lists the segment's contacts with `newsletter_subscribers`.

Notes:

- `secrets:encrypt` takes `resendApiKey` only from the user's secrets file or the existing encrypted payload, never from `RESEND_API_KEY` in the operator environment: that key belongs to the operator's own Resend account.
- The segment ID and sender are public config and belong in `users/<handle>.yaml`; the sender's domain must be verified in the same Resend account.

## Each brain's encryption key

Every brain has its own `brainEncryptionKey` in `users/<handle>.secrets.yaml.age`. It encrypts every secret the brain stores, such as its account settings and the Matrix keys it holds, and reaches the brain as `BRAIN_ENCRYPTION_KEY`. The Reconcile workflow runs `brains-ops secrets:ensure-keys`, which generates the key for any brain without one and commits the file.

- Never replace or remove the key: what the brain encrypted with it would be lost.
- `secrets:encrypt` keeps the key from the existing encrypted file, and refuses to rewrite a file it cannot read without the age identity.

## Discord application credential checklist

Discord is optional. Browser chat with passkey setup is the default pilot interface. Use this checklist only when enabling Discord for a user.

1. Add the user with Discord enabled:
   - `bunx brains-ops user:add . <handle> --cohort <cohort> --discord`
   - Add `--anchor-id <discord-user-id>` if the user should be a Discord anchor. For compatibility, `--anchor-id` also enables Discord when `--discord` is omitted.
2. Open the Discord Developer Portal.
3. Create a **new application** for that user's brain.
4. Add a **Bot** to the application.
5. Copy the bot token, application public key, and application ID.
6. Put those values in `users/<handle>.secrets.yaml`:

   ```yaml
   discordBotToken: <bot-token>
   discordPublicKey: <public-key>
   discordApplicationId: <application-id>
   ```

7. Confirm `users/<handle>.yaml` contains `discord.enabled: true`.
8. Encrypt the current per-user credential payload:
   - `bunx brains-ops secrets:encrypt . <handle>`
9. Reconcile/deploy the user or cohort:
   - `bunx brains-ops onboard . <handle>`
   - or `bunx brains-ops reconcile-cohort . <cohort>`
10. In the Discord Developer Portal, generate an install URL and invite the bot to the right server.
11. Send a test message in Discord and confirm the brain responds.

Notes:

- Use **one Discord application credential set per user/brain**.
- Do not reuse the same Discord application across multiple pilot users.
- Discord-disabled users generate `anchors: []`, no `plugins.discord` block, and require no Discord secret.
- The encrypted `users/<handle>.secrets.yaml.age` file is the durable checked-in deploy input. `secrets:encrypt` takes a user's Discord and ATProto values only from `users/<handle>.secrets.yaml` or that encrypted file, never from `DISCORD_*` or `ATPROTO_APP_PASSWORD` in your environment or `.env.local`: those can be another user's. It says so when it finds them there and leaves them.
- Direct MCP client access should use OAuth/passkey-capable clients where possible.
- When explaining the content workflow, describe it first as a normal **git repo** of **markdown/text files**.
- Position **Obsidian** as optional: it is just one possible editor for those same files, not the default requirement.

## Recovery notes

Document known failure modes, recovery steps, and operator notes here.
