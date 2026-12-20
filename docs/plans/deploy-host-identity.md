# Plan: Deploys verify the server they talk to

## Status

Phase 1 complete. Phase 2 in progress. Phase 3: the release train has carried a release through all twelve cohorts; fleet writer reduction is open. Phase 4: every Brain serves its own pinned origin certificate, issued automatically at onboarding, with no shared fallback. Deploys verify the origin firewall read-only. The shared `*.rizom.ai` wildcards and the `*.smoke.rizom.ai` certificate are not yet revoked. This is the deployment infrastructure plan, not a record of live migrations. It does not authorize a new host, a trust exception or a production cutover.

## Goal

A version-only release deploys to an enrolled brain without a human login, a fresh trust decision or a password reset. Before a deploy job sends a credential, copies a file, runs a remote command or changes DNS, it has verified that the machine is the one enrolled for that brain.

Four phases with separate exit checks. Existing hosts do not have to wait for automated provisioning:

1. Existing hosts are pinned and every deploy verifies the pin.
2. New hosts are enrolled at provisioning; keys rotate and retire.
3. A release cannot change what a deploy trusts.
4. Each brain gets its own origin key. Deploy jobs lose Hetzner write access. Any remaining credentials shared across brains have a named follow-up plan.

Deployment ownership, content, version pins, verified backups, readiness checks and rollback gates stay as they are.

## Why this is necessary

Cloud providers reuse IP addresses. A client key authenticates the runner, not the server. Scanning the server in the same job and trusting the result does not prove its identity. Old deployment files can also leave unchecked paths in hooks, diagnostics and repository-specific maintenance jobs. Testing OpenSSH alone does not establish how Kamal’s Net::SSH behaves.

Older scaffolds combined provisioning and deployment, picking the first matching server or creating one when none matched. Separating these operations must preserve firewall updates and give operators an explicit way to bring up new installations.

Repository pins prevent wrong-server mistakes. They do not protect against a release actor who can rewrite the verifier or its inputs. A shared wildcard origin key or broadly scoped operator token can also expose other installations. The last two phases address these separate problems.

## Design

**The provider ID identifies the machine; the host key authenticates the connection.** A pin binds a handle to one Hetzner project, server ID and label. It records the enrollment method, approver and each approved key’s algorithm and full public key. A handle has at most one active binding, normally with one key. Rotation can temporarily authorize two keys on that same binding, never a second server. The IP is the current address, never the identity. Pins hold no private keys, passwords or console output.

**A pin has one of four states.** Pending: recorded, not yet proven by a connection. Active: the only state a deploy accepts. Revoked: withdrawn because the key or host is no longer trusted. Retired: the server is gone; the record stays for audit. Nothing moves a revoked or retired pin back to active.

**Deploys verify; they never enroll.** A deploy learns no key from a connection, edits no trust store and creates no server. Enrollment, replacement and rotation are separate operator actions.

**Pins start in the deploying repository.** That closes the recycled-address and wrong-server cases, which are the ones observed. Protecting pins from a release that rewrites them is Phase 3, because it depends on a change to how agents authenticate, and Phase 1 must not wait for it.

## Flow: one connection

1. Resolve exactly one active binding for the handle from the head of the default branch, not from the revision being deployed. Ignore pending, revoked and retired records. No active binding, multiple active bindings or no currently approved key → stop with recovery instructions. A rollback or rerun must not restore old trust.
2. Look the server up by label, read-only. None, more than one, wrong project, or an ID that differs from the pin → stop. No SSH, firewall or DNS change has happened.
3. Write a per-job `known_hosts` with one entry per currently approved key for the resolved address. Every client (SSH, SCP, rsync, Kamal) uses only that file, with strict checking. Recompute the eligible keys for each new connection so an expired or revoked key cannot survive in the file.
4. Connect. Retry transient unavailability within a fixed deadline. Key mismatch → stop; log the server ID and available public fingerprints only. No remote diagnostics, no unchecked retry.
5. After authentication, any firewall refresh must target the pinned server ID. For an existing server, require a fresh, applicable, verified backup with a nonempty snapshot ID before content sync, DNS changes or deployment. Verify TLS and operational health afterward. Recheck the active binding before each new connection, including diagnostics. A changed or revoked binding stops the job; never switch targets mid-deploy.

A server that keeps its ID and changes address deploys normally. A new server on a recycled address has another ID and stops at step 2.

## Flow: enrolling an existing host

Enrollment is a separate operator decision. It requires no root password, console login, rescue boot or change to a developer’s `known_hosts`.

1. Resolve exactly one server in the expected project. Read its current address from the Hetzner API; that authenticated mapping, not any history, is what rules out a recycled address. Prepare a review showing handle, server ID, address and the offered public key fingerprint. Collect the key without authenticating the client or running remote commands.
2. Compare against a trusted record for **that server ID**, such as an earlier verified enrollment or an independently recorded fingerprint. Preserve any existing `deploy/ssh-host-key.sha256` and require a match. A conflict with a trusted record stops enrollment. Address reuse alone does not authenticate a new key.
3. If there is no trusted record, fetch the key from two independent networks at the address the API reports. Disagreement → stop. Agreement is corroboration, not authentication. An operator may explicitly accept **this first key for this server ID** (trust on first use) or leave the host unenrolled. Never use this exception to replace a pin or resolve a mismatch.
4. Record the evidence, method, approver and binding in a pin-only change. Reject mixed changes. Recheck the approved ID and key before activation. Later releases require no further approval.

## Phase 1 — Existing hosts

1. **Use one explicit SSH configuration per job.** The loopback prototype verified Kamal 2.12.0 with Net::SSH 7.3.10 and SSHKit 1.25.1. Lock those versions. Pass the configuration path explicitly via Kamal’s `ssh.config` and OpenSSH’s `-F`, including SCP and the backup subprocess. Set `StrictHostKeyChecking yes`, point both `UserKnownHostsFile` and `GlobalKnownHostsFile` at the job’s pin file and disable automatic key updates. Do not rely on the runner’s default configuration.
2. **Upstream.** In `shared/deploy-support` and `packages/brains-ops`: the pin schema (Zod), the read-only lookup split out of `provision-server.ts`, the per-job `known_hosts`, and the flow above in both scaffolds and the pre-deploy hook. Move the watchdog smoke and the stress driver onto the same lookup. Replace the `init.test.ts` assertion with tests for missing pin, duplicate label, wrong project, wrong ID, key mismatch and address move. Add a check that fails on disabled verification, a discarded trust store or a scanned key used as trust. Ship with a changeset.
3. **Keep the firewall refresh in the deploy.** Split `provision-server.ts` three ways: read-only lookup, `ensureOriginFirewall()`, and server creation. The deploy keeps the first two and runs the refresh only for the pinned server ID, after verification. Reject an ambiguous firewall. The refresh moves out of deploys in Phase 4, when their Hetzner token becomes read-only.
4. **Operator provisioning job.** Server creation becomes a dispatched workflow of its own, run by an operator for one handle. It creates the server and attaches the firewall, and it refuses when a server with that label already exists. Onboarding a new brain becomes: provision, enroll through the flow above, then deploy. Update the onboarding docs with it.
5. **Migrate every existing instance in place.** Follow the rollout below after the disposable tests pass and production approval is recorded. Adopting a scaffold alone is not a migration.

**Regression test before rollout.** Serve two Ed25519 keys in turn on the same disposable address and port. For each, try the original key alone, an empty trust file, both keys together and the replacement alone. Exercise SSH, Kamal, hook SCP, backup and diagnostics. A separate trust store must accept the offered key but have no effect on the job. For every refusal, verify on the server that no authentication succeeded, no command ran and no file arrived. The local prototype tested transport with a synthetic backup response and harmless diagnostic commands; repeat with the generated workflows and a real disposable backup before the canary.

### Existing-instance rollout

Use one private migration tracker for both this rollout and origin certificates and permissions. Keep one row per instance, not per domain. The tracker records evidence; it never authorizes a connection.

1. **Reconcile the inventory.** Compare the current pilot registry, standalone installations and provider inventory by project and server ID. Include quiet instances that rarely deploy. Investigate missing, duplicate or unassigned machines. Generated files may outlive a retired server; never recreate one from them. Add new instances as they appear and retain retirement evidence.
2. **One fleet canary.** Review the scaffold diff, including downstream maintenance workflows. Confirm enrollment, deployment and recovery checks before advancing.
3. **Second fleet instance, then standalone.** Repeat the fleet path, then verify the standalone path. Preserve existing fingerprints and verify the pre-deploy hook. Both deployment paths must pass before expanding the rollout.
4. **Remaining instances.** Migrate in batches of at most three. Start the next batch only when every instance in the current batch passes. For each migrated instance remove all unchecked deployment and maintenance paths, including diagnostics. Missing or invalid pins must never select a legacy path.

**For every instance:** keep the server, domains, content, passkeys and integration settings in place. Record baseline health, the recovery path and the approved binding. Use the normal PR workflow to verify the server, take a fresh verified predeploy backup and deploy an approved revision. Record the actual target, revision, run and backup result. Compare readiness, sign-in, anonymous access restrictions, Git sync and configured site or integration health with the baseline. A no-op, skipped backup or unrelated successful job does not count.

If a check fails, stop advancing the rollout, mark the affected row blocked with an owner and keep healthy instances running. Never disable checking, automatically restore data or replace a server. Resume only after resolving the cause and repeating the failed checks.

**Phase 1 exit:** repeat inventory reconciliation. Every active instance must have one active binding, evidence of a verified backup and successful strict deployment, passing health checks and no unchecked route. No blocked or unaccounted instances remain. Version-only releases are unattended and never create servers. An address move works. A recycled address, a wrong key, a missing pin, a duplicate label and a wrong project each stop before DNS changes, remote commands or secret delivery, diagnostics included.

## Phase 2 — New hosts, rotation, retirement

**The provisioning job enrolls what it creates.** This extends the Phase 1 operator job. Only a fresh, empty server created by this run is eligible for automated enrollment. Record the provider’s creation receipt and bind the run to the project, handle and returned server ID. Never adopt an existing machine by label.

**First boot is a separate trust decision.** A disposable Hetzner test showed that an unprivileged process could read a harmless cloud-init marker from metadata both during and after the five-minute window. Restricting inbound SSH did not prevent that. Never put a private key, token or other secret in user data.

A private pilot operator can explicitly accept **trust on first use for new servers only** as an infrastructure policy. A network attacker who intercepts the first observation and reconnect could get their own key pinned. The provider receipt and firewall narrow the opportunity; they do not authenticate that first key. Operators unwilling to accept that risk must obtain independent evidence instead. Standalone repositories do not publish private receipts through this path.

1. Require a first dispatch on current `main`, explicit creation confirmation, a new desired-state handle and complete history. Refuse any existing or historical pin, prior retirement, independent fingerprint, existing server or conflicting firewall. A deploy never enters this path.
2. Create a dedicated firewall allowing only SSH from the runner IPv4. Request a stock, powered-off server with that firewall already attached and a run-specific label. Check the provider action, server ID, project configuration, label, address, firewall attachment and rules before boot. Keep workloads, DNS and application credentials out of provisioning.
3. Within five minutes of creation, observe one Ed25519 key and reconnect with only that exact key, strict checking and a harmless authentication probe. Never rescan after a key is observed. Recheck the assignment and dedicated firewall, restore the normal origin rules for future runners and confirm application.
4. Record `provision-tofu`, the policy and the creation and proof evidence in a private pin-only PR. Require the original base, exact head and successful configured CI checks. Trust takes effect only on `main`. All later deploys use normal strict verification. There is no first-use fallback for a mismatch, replacement or missing pin.

**First installation is not a deployment with the backup step disabled.** The pilot separates provisioning authority into a private operator repository. Routine fleet credentials must not grant access to it. The operator runs its own pinned tooling, not code from the fleet. After a successful provisioning run, a dedicated App attests the exact pin-only merge. First installation checks the authenticated sender, current fleet tip, fresh provider receipt and strict SSH identity. Both creation and first installation require separate operator opt-ins.

On a stock, empty host, serialize the empty-directory check through durable receipt creation under a nonblocking exclusive lock. Do not rely on the exit code of `mkdir` alone. Only the winner may acknowledge the claim and proceed to create new content and DNS destinations. A partial marker or lost acknowledgement stops installation. Do not remove it or replay setup. After health checks, require a verified initial recovery snapshot with an ID. If initial Git synchronization changes the checkout during capture, the pilot permits one fresh capture after settling, never a second installation.

**Failure means quarantine, not deletion.** On timeout, mismatch or interruption, discard temporary trust, keep the uncommitted server out of service and reconcile any open PR or uncertain merge with current `main`. Never run cleanup commands over an unverified connection. A separate approved cleanup may remove only an empty instance whose creation receipt, project, ID and run match and that has never been activated or received customer data. If any evidence is missing, leave it quarantined.

- **Replacement** of a brain's server is an approved transition from one ID to another.
- **Rotation** adds a verified replacement key to the same binding with a fixed deadline for the old key. Test a fresh connection using only the replacement, then remove the old key. After the deadline, reject the old key even if cleanup failed. Revoke a compromised key immediately, without overlap. Test both keys during overlap, rejection after expiry and revocation, and refusal of two active server bindings.
- **Offboarding** blocks new deployments and waits for active jobs to stop. Revoke the pin, retain the retired ID for verification, and require `user-offboard.ts` to match that exact project and ID before destructive actions. Verify deletion. A partial run leaves deploys blocked. If deletion completed but local cleanup failed, verify the exact ID is absent, DNS is clear and the original private repository is archived. Finish only the reviewed desired-state removal with provider writes denied. Never replay deletion to recover from a failed Git check. Keep the revoked record through cleanup and mark it retired in a separate review.

**Exit:** demonstrate first boot, replay, expiry, interruption, wrong instance, quarantine, refused cleanup of an existing host, replacement, rotation, revocation and interrupted offboarding on disposable infrastructure. A retired host has no active pin. A failed enrollment never deletes a server or replaces a binding.

## Phase 3 — A release cannot change trust

**Routine releases have no release actor.** The fleet repository is private on GitHub Free, so it has no branch protection. Anyone who can push a branch there can run a workflow that reads every repository secret. Rather than give release agents a separate identity with write access, the fleet pulls releases itself. Its Release Train workflow runs reviewed code from `main` and moves each release one step per run:

1. Follow `@rizom/brain` `latest` only if its npm provenance verifies as built from the main branch of a `rizom-ai` repository. Otherwise follow nothing.
2. Walk the reviewed stages in order. The first stage is the site canary, and each later stage follows only a release that every member of the previous stage deployed cleanly. Move one cohort at a time, never backwards.
3. For that cohort, first propose missing runtime locks. They resolve under a seven-day minimum release age for third-party packages, with Rizom packages exempted by name. Any new Rizom version must carry verified provenance, and any new third-party version must be at least seven days old. Versions already in a reviewed lock stand. Then propose the one-line cohort version, checked by `review-version`.
4. Check each single-commit proposal again as data before merging it on its exact head, with the required checks green and the commit sitting on the current `main`. A proposal that `main` overtook is closed and proposed again. Reconcile, Build and Deploy then run with every gate in place.

A failed deploy, failed check or refused verification stops the rollout and leaves every later Brain on its current version. The train then opens one issue for the operator. A newer release that deploys cleanly on the canary resumes it. The train never reads deployment credentials. Its write access is the workflow-less proposal App, minted only after verification, plus that one issue. An operator variable switches it off.

Trust changes stay operator decisions outside the train: pins, workflows, hooks, verifier code, scaffold and tooling upgrades. `upgrade.yml` proposals still need human approval because their code runs with deploy credentials.

**Remaining:**

- Fleet write access still exposes every fleet secret through a branch workflow. Reduce writers to the operator, and keep agent sessions that need no operator work off the operator's login.
- Reconciliation and finalization still push generated outputs directly, under their allowlists. Move them to checked PRs before enabling any protection that would block them.

**Exit:** a version reaches every Brain with no agent or operator holding fleet write access. Only a provenance-verified package version and checked locks enter through the train. A failed stage stops the rollout without operator action. Remaining fleet writers are limited to the operator.

## Phase 4 — Separate origin keys and limit infrastructure access

- **Inventory access first.** For Git, Cloudflare, email, AI and registry credentials, record which jobs and hosts receive them, their effective scope, rotation owner and revocation path. Record no secret values. Remove operator-only credentials from hosts. This phase fixes the origin key and the Hetzner tokens. Every other cross-brain grant the inventory finds is listed here and handed to its own plan; Git access goes to [Git sync credentials](./git-sync-credentials.md) and [Artifacts content repositories](./artifacts-content-repos.md).
- **Move the firewall refresh out of deploys.** Done. Provisioning creates each `<instance>-origin` firewall. The operator repository's daily **Refresh origin firewalls** rewrites only the web rules of firewalls already in the origin shape, using the provisioning grant. It leaves provisioning-stage firewalls and non-fleet servers alone, and a failed run reports by email. Deploys check rules, attachment and the server's active firewall with reads only, and stop on a mismatch before backup, DNS or Kamal. The fleet contains no Hetzner write call.
- **Separate infrastructure permissions.** Deploy, passkey reset, asset conversion, watchdog and stress jobs get read-only Hetzner access. Provisioning, firewall reconciliation and offboarding use separate Bitwarden machine accounts with only their required secrets. Do not load the full shared environment into ordinary jobs. Keep DNS and certificate issuance credentials off the application server.
- **One origin certificate per brain.** Done for every Brain. After each Reconcile the fleet issues for the next enrolled Brain without a pin and merges the two-file proposal once checks pass. Provisioning refuses to create a server before the pin exists. Deploy and First installation refuse a Brain without its own pair and pin. Renewal before expiry and revocation at offboarding remain open.
- **Prove the switch before revocation.** The existing Cloudflare HTTP check can pass with the old wildcard. Through the verified SSH connection, inspect the live origin TLS listener locally with SNI for each hostname. Check the Origin CA chain, validity, exact approved hostname set and expected leaf SHA-256 fingerprint against issuance records. Keep the external Cloudflare check too. On failure pause the cohort; do not open origin ports or weaken TLS. Revoke the wildcard only after every covered origin passes. Remove its key from active stores and prevent restores or rollbacks from reactivating it.

**Remaining:**

- Delete the leftover proxied records `rizom-ai.rizom.ai`, `rizom-ai-preview.rizom.ai` and `preview.smoke.rizom.ai`, which serve nothing. Then revoke the ten `*.rizom.ai` certificates and `*.smoke.rizom.ai`. The revocation workflow refuses while a proxied name depends on them.
- Replace the fleet's Hetzner token with a read-only one and revoke the old write tokens. The `yeehaa-io` server shares the fleet's Hetzner project, so its deploy credential still grants writes there.
- Split the fleet Cloudflare token: DNS edit for Deploy, Origin CA for issuance and revocation.
- Load only each step's secrets instead of exporting the full shared environment to every Deploy step.
- Remove the unused repository secret copies in `rover-pilot` and `brains`, and rotate what past writers could read.

**Fleet-wide exit:** reconcile the same tracker against current deployments and every hostname covered by the shared certificate, including aliases and standalone sites. Record certificate and permission evidence for each instance, including those already using separate credentials. Resolve any missing rows or unexplained exceptions before revoking the wildcard. A still-served wildcard or wrong hostname fails verification even when Cloudflare serves the page. Every origin presents its own certificate, and the wildcard is revoked. An ordinary deployment cannot modify Hetzner resources. Demonstrate with two disposable brains that neither origin certificate authenticates the other’s hostnames and neither application server receives the operator’s Hetzner token. The inventory is complete, and each remaining cross-brain grant names the plan that removes it. Full credential isolation is not claimed while any such grant remains.

## Out of scope

- SSH host certificates signed by a fleet authority. Pins are enough at the current fleet size; revisit when per-host pins become the bottleneck.
- A private network in place of public SSH. It moves the first-boot problem without removing it.
