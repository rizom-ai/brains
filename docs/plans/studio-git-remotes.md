# Manage the brain’s Git remote in Studio

## Status

**Proposed — for review before implementation.** A brain can keep files and local history without a remote. An authorized person can connect, change or remove a remote in Studio without restarting. The operator can instead fix the destination in `brain.yaml`.

**No new role or configuration flag.** The existing protected identity (Anchor) can choose a repository on a personal brain. Other Admins need an operator-approved list. A fixed YAML destination overrides both.

Build on the [Studio connection shipped in PR #1523](../directory-sync-git.md#connect-a-private-github-repository-in-studio). Phases 1 and 2 of [Git sync credentials](./git-sync-credentials.md) have shipped: a brain without a remote needs no token and keeps [local history](../directory-sync-git.md#local-history). This plan absorbs its phases 3–5 (App tokens, credential health in Studio and fleet credentials); retire the rest of that plan and update its incoming links on approval. Keep the existing fleet provisioning default until the recovery and ownership decisions in §8 are settled.

## 1. Start a brain → determine who can change the destination

Read `plugins.directory-sync` from the effective deployment configuration. Apply the first matching row on the server, not just in Studio.

| Configuration                                  | Who can manage Git in Studio?                                                                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `git.repo` or `git.gitUrl`                     | Nobody. Show **Managed by deployment** and safe status. Keep the current `gitUrl` precedence and deployment bootstrap rules.             |
| `ownerGit.repositories` without a fixed target | Active Admins, including the Anchor, can choose **only** from the exact approved repositories.                                           |
| Neither, personal brain                        | Only the active Admin with `isAnchor` can choose a destination without an operator list. Other Admins have read-only status.             |
| Neither, team or organization brain            | Nobody. These brains have no individual Anchor. Keep local history and tell Admins how to request an approved list or fixed destination. |

For a personal brain, omit Git configuration. To let Admins choose between two repositories, use the existing list:

```yaml
plugins:
  directory-sync:
    ownerGit:
      repositories: [example/notes, example/team-content]
```

To fix the destination, including for a headless deployment, use this **instead**:

```yaml
plugins:
  directory-sync:
    git:
      repo: example/team-content
      branch: main
      authToken: ${GIT_SYNC_TOKEN}
```

A branch or author setting alone does not fix a destination. Studio saves to sealed brain runtime state, not YAML, the fleet registry or an individual’s account settings. The operator supplies a stable `BRAIN_ENCRYPTION_KEY` outside the checkout.

**If configuration changes:**

1. Validate explicit targets and lists. An empty, malformed or unresolved restriction is a configuration error, not unrestricted access.
2. If YAML takes over, stop the Studio grant before any transfer. Use only deployment credentials. If the existing checkout belongs to another target, require an operator-reviewed handover with a backup.
3. If YAML control is removed, start local only. Require a fresh confirmation under the new policy. Removing an allowlist does not promote its Admins to unrestricted access.
4. On upgrade, retain the shipped connection’s identity and pause state. Require reauthorization if its original approver, current authority or history cannot be verified. A checkout marker only helps identify a checkout. **A person who can edit synced files cannot grant permission to send data elsewhere.** This is the rule behind A2A contact approvals in `08e8ee536d`.

## 2. Save a note before connecting → see local history

1. When directory-sync is enabled, start one checkout broker before app roles, even without a remote. Workers attach to it. Use the same ownership rules for direct starts; a check or development command must not newly activate a Studio connection.
2. Initialize the owned checkout in place. Keep existing files, seed and import normally, establish a local HEAD and commit changes through the existing queue.
3. Show **Local history only** and offer **Connect repository** only when §1 permits it. History reads work. **Sync now** scans locally. Run applicable local deletion-history purges, but no network Git commands, remote polling or credential lookup.
4. Let predeploy snapshots capture the Git bundle and uncommitted files without an upstream or `ls-remote`. A snapshot on the same server is **not** disaster recovery.

**If the checkout is unsafe, foreign or already owned:** preserve the files, refuse adoption and show the operator the recovery step. If directory-sync is disabled, start no broker. If the checkout is safe but a key or grant is unavailable, keep local work running and show **Needs attention**, not a successful remote sync.

## 3. Choose a destination → test without publishing

1. Open **Brain → Services → Connections → Git** or follow the link from Content sync. Show the current branch, safe destination, last successful transfer and pending uploads.
2. Resolve the active browser session and apply §1 before showing choices or contacting a provider. Require same-origin mutations. Check again on callback, confirmation and execution. No chat, MCP, CLI or generic workspace action can redirect the remote.
3. Choose a private GitHub `owner/name` or its canonical HTTPS `gitUrl` and a validated branch, default `main`. Apply the same list check to both forms. Reject credentials in URLs, redirects, unsafe refs, alternate push URLs and Git URL rewrites.
4. **Connect GitHub** is the preferred flow when available. Bind a short-lived, single-use authorization to the brain, session, return address and settings revision. Verify the GitHub user’s authority and installation access server-side. Return an opaque selection, not a token. The callback alone cannot activate sync.
5. **Use a token** is the fallback. Accept a fine-grained token over HTTPS in a write-only field. Keep an existing token only for an unchanged target. Store secrets sealed; return only whether a credential is present.
6. Verify the exact repository name, immutable ID, private visibility, non-fork status and write access. Inspect remote refs in isolation. A test changes neither the live connection nor the remote and cannot guarantee a push will pass branch protection.

**If access is denied, the callback is stale, or verification fails:** discard the attempt and explain how to retry. An unauthorized request makes zero provider calls. A failed probe is not evidence of an empty remote. Keep the current authorized connection working.

**Scope proposed for review:** start with GitHub in Studio. Existing deployment-managed `gitUrl` transports stay available. Add another Studio host only with a named use case and an explicit policy for trusted hosts, DNS/egress, repository identity and visibility.

## 4. Review the history → connect, reconnect or refuse

| Verified result                                                         | Next step                                                                                                                                             |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty new repository                                                    | Publish the complete history reachable from the current local branch, not a snapshot or unrelated refs.                                               |
| Previously connected repository and branch                              | Require fresh authorization, the same repository ID and a recorded common commit still present in both histories. Resume normal related-history sync. |
| New branch on the verified current repository                           | Create the missing branch from local HEAD. Leave the old branch intact. An existing branch needs verified continuity.                                 |
| Unknown nonempty repository, even just a README, tags or another branch | Refuse. Offer an empty private repository. Importing unrelated content is a separate migration, not a Studio connection.                              |
| Reused name, unexpected rewrite or lost history evidence                | Stop and request recovery or a new empty destination. A matching URL is insufficient.                                                                 |

Show the old and new destination, branch and first transfer direction. Explain that readers can see **restricted content and deleted files still in history**, writers can change brain content, and old copies cannot be recalled. Bind confirmation to the actor, action, tested destination and settings revision. Cancellation changes nothing. A competing change requires a new review.

## 5. Confirm → switch without restarting

1. Check the expected revision. Save the sealed candidate and audit intent under an operation ID, separate from the active connection.
2. Stop admitting transfers for the old revision. Let in-flight work finish and flush file exports **before** entering the broker queue. Keep later edits queued locally.
3. In one checkout turn, commit dirty files. The broker reads the candidate by ID and rechecks the approver, grant, checkout, remote identity and refs. Socket clients cannot supply a destination or credential.
4. Record the expected remote tip and proposed local commit before sending. Require creation only for a new branch. Use ordinary related-history sync for verified reconnections. Leave the previous repository and local history intact.
5. Verify the resulting remote head. Only then promote the new binding, clear old credentials, update tracking refs and checkpoint, and show **Connected**. Changing the remote branch does not replace the local working tree.
6. Refresh all roles. Bind registrations, queued transfers, retries and purges to the new revision. Reject stale jobs even after switching away and back. Rescan on checkpoint mismatch instead of redirecting an old push or rewrite.

**If something goes wrong:**

- **Local commit fails, the branch appears concurrently, or the push is definitely rejected:** keep local work and the previous authorized connection. Show the reason. Do not force a push.
- **Timeout or crash after a possible write:** hold both destinations. On recovery, recheck authority and inspect the recorded ref. Finish once if the commit landed; roll back if proven unsent. Otherwise show **Transfer outcome unknown** and require review. Git and runtime state cannot commit atomically.
- **Disconnect or authority loss wins the race:** a newer stop revision prevents promotion, even if an older operation reports success. Record what reached the destination.
- **Broker unavailable:** show pending or failed. Recover through the same owner before admitting transfers.

## 6. A transfer is due → check who still authorizes it

This check applies to **Studio-managed** connections. A fixed YAML remote does not depend on an individual’s login.

1. At confirmation, save the approving account and person IDs, policy basis, authorization revision and target with the sealed grant. Use the server’s principal, not a browser-supplied identity or the last actor in the audit log.
2. Before each network operation, including background fetch, push, purge and retry, resolve the approver’s current standing from auth and apply §1 again. Check the connection revision even when a credential is cached. Logging out does not revoke an approved background connection.
3. **Demoted, suspended, deleted, replaced as Anchor, or destination removed from policy:** invalidate the grant, pause transfers, cancel queued work for that revision and clear cached credentials. Record the reason and show **Paused — approval required**. A transfer already sent may finish. Local commits continue.
4. Require a currently eligible person to review the target and authorize it with their own grant. Restoring a role alone must not restart sync. Track revocation durably so a demotion followed by reinstatement between two syncs cannot silently revive approval.
5. **Authority lookup unavailable:** block the transfer and retry the check. Do not confuse a transient lookup failure with permanent revocation.

### Rotate, pause or disconnect

- **Rotate / reauthorize:** test the same target and replace by revision. Failed rotation leaves the prior valid grant. A different repository needs a new grant; a branch change needs explicit confirmation.
- **Pause / resume:** retain the sealed connection on voluntary pause. Revalidate authority and history on resume, even if the brain started paused.
- **Disconnect:** confirm the target and persist the stop before clearing pending and active secrets, revoking minting access and detaching the upstream. Keep non-secret audit and reconnection evidence, local files and both histories. A provider outage must not prevent stopping locally. Explain separate token revocation; leave shared App installations intact.

## 7. Resolve a credential → authorize one Git operation

1. After §6, the checkout broker verifies the effective destination. Resolve the explicitly selected credential for that destination only.
2. **Pasted token:** open the sealed value for this transfer. **GitHub App:** obtain a short-lived installation token restricted to one repository and the required permissions. Cache only in broker memory by brain, grant revision and repository until shortly before expiry.
3. Recheck the revision before dispatch. Supply the credential through the existing URL-scoped HTTPS header. Disable ambient helpers and strip unrelated secrets. Keep secrets out of URLs, argv, Git config, responses, logs, audit, jobs and checkout RPC.
4. **Expiry, provider outage or missing scope:** refresh if authorized, otherwise show retry or reauthorization. Do not silently fall back to a fleet token.

For self-hosting, the operator can configure a local App with a secret reference or use a token. A YAML GitHub target can reference an installation instead of `authToken`, not both.

For the fleet, keep App signing secrets centrally. Authenticate the brain and bind it to its approved installation and repository ID before minting. Reject cross-brain substitutions. `plugins/oauth-broker` offers an instance/callback pattern, **not** an existing installation-token issuer. Treat this service as a separate delivery decision, not a prerequisite for local history or the existing token flow.

## 8. Provision a fleet brain → prove recovery before changing defaults

**Rollout blocked.** Today’s fleet repository is an off-server content copy. Removing it before a replacement exists would make a lost server unrecoverable from local snapshots. Git alone does not contain the brain’s runtime databases or keys.

**Decided: existing fleet brains keep their content repository.** Nothing below removes one. Local-only applies to brains that have no repository.

1. Keep current provisioning in place. Inventory and pin existing deployment-managed destinations and overrides before changing defaults. Reject ambiguous migrations.
2. Establish independent, encrypted off-server backups of files, Git history, databases and required configuration, with separately recoverable keys. That work is [Back up and recover a whole brain](./brain-backup-and-recovery.md). Monitor freshness and failures. Restore a smoke brain to a **new server with the old disk unavailable**, including edits made while disconnected. Verify history, access and pending work before enabling transfers. A failed drill blocks rollout.
3. **Decision pending:** [Artifacts content repositories](./artifacts-content-repos.md) mandates a provisioned remote for every fleet user. That conflicts with starting new users local only. Recommendation: once independent recovery is proven, retire the mandatory-repository proposal and keep Git optional. Alternatively, keep Artifacts as the fleet’s fixed remote. Do not ship both defaults.
4. **Owner access is separate from sync.** Before retiring Artifacts, carry forward the use case of an owner or named developer needing read or write access to a fleet repository. Prefer individually revocable provider grants, read-only by default, with explicit write approval and an audit trail. Do not expose the brain’s sync token. Verify revocation and offboarding independently of sync.
5. **Only if the local-only fleet default is approved and recovery passes:** omit generated repositories, `CONTENT_REPO`, sync tokens and provisioning steps for new users without a fixed target. Seed the initial profile locally once. Reconcile twice, redeploy and restore. Verify the Studio selection or disconnect survives and the profile is not overwritten.
6. For retained operator repositories, verify per-repository App access before removing old secrets. Offboard by revoking the brain’s grant; archive only fleet-owned repositories. A failed cutover keeps the last working deployment and backup.

## Implementation boundaries checked at `73ed795d14`

- **Directory-sync owns data and actions.** Define strict Zod schemas first for policy, target, approver, credentials, pending and active state, revision, safe status and errors. Extend `plugins/directory-sync/src/lib/owner-git.ts` and `plugins/directory-sync/src/lib/owner-git-policy.ts`. Today any `git` block hides the opt-in connection, and the first binding locks repository and branch.
- **Authorization:** `shell/plugins/src/internal/owner-connection.ts:107` checks Admin and passes the handler a user ID. Check Git policy with a fresh principal, without changing other connections. `shell/auth-service/src/principal-service.ts:261` already supplies `isAnchor` for a person; `shell/auth-service/src/user-store.ts:488–542` protects that person from ordinary demotion or suspension. Inject an authoritative standing/revocation check into the broker path; `packages/brain-cli/src/lib/git-owner-setting.ts` currently reads only the sealed setting, not current role status.
- **Storage and audit:** use the SDK’s sealed `owner.settings` / `connection.git` compare-and-set store, not account settings. The bounded create/replace/disconnect history is insufficient. Record actor, time, operation ID, action, safe before/after target, outcome and recovery. Persist intent with the change and deliver audit events idempotently.
- **Studio renders only.** Extend `plugins/studio/ui-react/src/{studio-connections,managed-connection}.tsx`, Content sync and editor status. `plugins/studio/src/editor-routes.ts:731` forwards status; update the directory-sync producer and shared schema.
- **One checkout owner:** update both CLI start paths in `packages/brain-cli/src/lib/{git-broker-spec,git-broker-sidecar,git-broker-child}.ts` and the remote-only gate in `plugins/directory-sync/src/service.ts:248`. `plugins/directory-sync/src/lib/broker/server.ts:321` checks branch and fingerprint at registration. Update client, server and executor together.
- **Transfer checks:** reuse `plugins/directory-sync/src/lib/broker/git-stall.ts:50` and `plugins/directory-sync/src/lib/broker/owner-checkout.ts`. The YAML path resolves credentials once in `plugins/directory-sync/src/lib/broker/host.ts:61`. Separate bootstrap policy from `authorize` in `plugins/directory-sync/src/lib/broker/git-pull.ts` so App auth does not change YAML bootstrap behavior.
- **Local-only setup:** `GIT_SYNC_TOKEN` is already optional (`plugins/directory-sync/src/env-schema.ts`, `b1667682b6`), and `brain init` writes it only with a content repository. A brain without a remote starts the broker and keeps local history, and the predeploy capture needs no upstream. Two gaps remain. A brain with `ownerGit` and no connection starts no broker, so it keeps no history until it connects. A start that refuses a repository, because both sides hold content, commits nothing until the choice is made.
- **Fleet:** `packages/brains-ops/src/reconcile-lib.ts:52` calls `syncUserContentRepo`. Changing `default-user-runner.ts` alone would leave repository creation, secrets, deployment workflows, verification and offboarding active.

## Delivery and review gate

Stop for review before implementation. Work in a worktree, one PR and changeset per feature. Write failing behavior tests first. Inject auth, state, sealer, clock, provider HTTP, issuer and process boundaries. Use real disposable Git repositories and fake external services, not `mock.module` of internals.

| Slice                     | First end-to-end proof and failure branches                                                                                                                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Local history          | Boot without a token, edit twice, read both revisions and restore a snapshot. Assert zero network calls, one broker and unchanged YAML startup.                                                                                                                                                               |
| 2. Live GitHub connection | Connect an empty repo using the existing token path, rotate and disconnect without restart. Test every row of §1, direct requests, stale confirmations, redaction and audit. Demote an approving Admin with a queued push and cached token; assert no new transfer, including after restart or reinstatement. |
| 3. Reconnect and switch   | Exercise §4, race edits and competing approvals, replace a worker and interrupt first push. Verify a stale push or purge cannot change destinations.                                                                                                                                                          |
| 4. GitHub App default     | Prove authorization, scoped minting, callback replay rejection, expiry, cross-brain denial, outage and revocation. Keep explicit token fallback.                                                                                                                                                              |
| 5. Fleet rollout          | Only after §8 decisions and a successful off-server recovery drill. Verify onboarding, repeated reconcile, upgrade, separate owner access, offboarding and rollback.                                                                                                                                          |

Run targeted workspace checks, the full applicable hook set and CI before merging each PR. Update [the Git guide](../directory-sync-git.md), Studio, CLI/YAML and fleet docs with each shipped flow. Regenerate affected artifacts and run `bun run docs:check`.
