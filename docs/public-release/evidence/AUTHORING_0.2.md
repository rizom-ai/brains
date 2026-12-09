# Public authoring `0.2.0` nomination evidence

Last updated: 2026-12-09

## Status

**Nominated candidate: `@rizom/brain@0.2.0-alpha.931` with `@rizom/site@0.2.0-alpha.255`, from source `7e0b2e4b8fe9e7442e36f850780b45792b8ef1af`.** Gates 1–3 pass. Gate 4 (deployment) is pending: it needs the fleet and `yeehaa.io` on alpha 931. Stable publication waits for explicit authorization.

The previous candidate, `0.2.0-alpha.923` (source `4b501e4c12`, 2026-12-09), passed gates 1–4. It was superseded the same day, when the user decided that the entry-addresses work goes into stable `0.2.0`. Alpha 923 already carried most of it (#1295, #1297, #1299, #1305, #1308, #1309, and the fixes #1303 and #1307); alpha 931 adds #1322, "references and shared copies hold one address", which changes the stored form, and #1327, links to shared entries that open from a copy here or from a trusted brain. Its record is in this file's history, as are those of `0.2.0-alpha.881` and `0.2.0-alpha.744` before it.

## Candidate

| Item                 | Value                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Brain                | `@rizom/brain@0.2.0-alpha.931`, `sha512-xeSvX6e7Pe3hhMCMFPsOXrH4RPK0deAbRlF9RMXwAqJ33fi9dN0dCcvN2CkwAJNpLthEKb5GrINgMcS/vBdALQ==`           |
| Ops                  | `@rizom/ops@0.2.0-alpha.931`, `sha512-tyJi7TVygw6wg2yxmaH63tQ7yB2WgZDQ8rJSteu+NyNWWkzKqAe76ddfBwyFERcQ4UBmZUCR5pwQX/XuLjdTrA==`             |
| Brain UI             | `@rizom/brain-ui@0.2.0-alpha.931`, `sha512-3/4PYNxcLGPF7RwQmKn35bZ9bSdUkclEVQZvpXc2ROEjfR3YXQIj2KM0m7QIHbuxzCAXXmOIXQWgLDkqyLvq5w==`        |
| Site SDK             | `@rizom/site@0.2.0-alpha.255` (`latest`), `sha512-kGBKQm83zdUoXqJ8JeWq+UIBg5LbyXQ2zEQFvACTZDm0SohPy7pX7UDhkAWuKSO5zeUyJWhFIrYtU4Gpg7ErOw==` |
| Brain source SHA     | `7e0b2e4b8fe9e7442e36f850780b45792b8ef1af`, the registry `gitHead` of all three core packages                                               |
| Brain version commit | `7e0b2e4b8f` (`chore(release): version packages`), over merge #1327 (`9fbc385332`) and the entry-addresses plan's removal (`9bf8176de3`)    |
| Site SDK source      | `gitHead` `e8d39f81dee4507cdaab04f68efff14b8dfef4cf`; `packages/site` is unchanged from it to the Brain source SHA                          |
| Bun                  | `1.4.0`                                                                                                                                     |
| Core Release         | [48373691851](https://github.com/rizom-ai/brains/actions/runs/48373691851)                                                                  |
| Site Release         | [48324202506](https://github.com/rizom-ai/brains/actions/runs/48324202506)                                                                  |

Versions and integrity were read from the npm registry by exact version; no floating tag was used.

A Site Release on `2625fc5bb3` ([48367820955](https://github.com/rizom-ai/brains/actions/runs/48367820955)) was cancelled, because the site and core releases share one concurrency group. The one site changeset left unconsumed at the Brain source SHA, `site--paperstage-editor-header.md`, bumps only `@rizom/site-paperstage`; `packages/site` did not change, so the Site SDK needs no release and none was dispatched.

## Gate 1: intended stable source

- **The stored form changed after alpha 923, and the user approved it.** On 2026-12-09 the user decided that the entry-addresses work goes into stable `0.2.0`. With #1322 a reference and a shared copy hold their source as one `address` (`@brain/type/id`) in place of `sourceBrain`, `sourceEntityType` and `sourceEntityId`. The goldens `reference/current.yaml` and `shared-copy/current.md` hold the new form, the old forms are kept as `reference/previous.md` and `shared-copy/previous.md`, and the stored-form ledger records all four. A brain moves its stored references and copies once, on start; the codecs that still read the old fields are listed in `docs/legacy-code-inventory.json` (`reference-source-fields`, `shared-copy-source-fields`), for removal in `0.3.0` or later.
- **Other changes since alpha 923 are additive.** The discussion entry type (#1315) adds a new golden, `discussion/current.yaml`. `@rizom/site@0.2.0-alpha.255` adds the optional `SiteMetadata.ogImageId` (#1317), the image a site's links preview with. The public export ledger (`packages/brain-cli/test/fixtures/public-authoring/export-ledger.json`) and the eight authoring fixtures are unchanged since alpha 923.
- The authoring contract still carries `readText`, `fromUpload.maxBytes`, the attachment read rules, the publish-needs-update rule (#1063) and the export-ledger entries of #1189.
- No open pull request changes the public authoring surface. #1324 (LinkedIn publishing) touches `packages/brain-cli` (environment schema, canonical brain) and adds `PublishProviderRuntime` to `@brains/plugins`, but not to the export ledger. #1215 (no Git token without a content repository) and #847 (WhatsApp) touch only environment settings and an interface. None is in the candidate.

## Gate 2: exact registry pair

`public-authoring-registry-packed.test.ts` with `RIZOM_PUBLIC_API_REGISTRY_EVIDENCE=1`, Brain `0.2.0-alpha.931` and Site `0.2.0-alpha.255` passed: 1 test, 30 assertions, all eight fixture families against the installed registry packages with their original peer floors.

## Gate 3: evidence protocol

All runs were made at the Brain source SHA in a clean detached worktree, which stayed clean.

| Check                                               | Result                                           |
| --------------------------------------------------- | ------------------------------------------------ |
| `format:check`                                      | Pass                                             |
| `typecheck` (turbo, forced)                         | 146 of 146 tasks, 0 cached                       |
| `typecheck:scripts`                                 | Pass                                             |
| `lint` (`scripts/lint.mjs --force`)                 | 134 of 134 tasks, 0 cached                       |
| `arch:check`, `changeset:check`                     | Pass                                             |
| `docs:check`                                        | Pass                                             |
| `legacy:check`, `tests:assertions`, `catches:check` | Pass                                             |
| `test` (turbo, forced)                              | 145 of 145 tasks, 0 cached                       |
| `test:scripts`                                      | 368 pass, 22 skip, 0 fail                        |
| `@rizom/brain` `bun run test`                       | 1325 pass, 82 skip, 0 fail                       |
| Focused tier: `surface:check` (forced)              | 59 + 6 pass                                      |
| Complete tier: `test:packed:compat`                 | 10 pass, 0 fail, from one immutable packed Brain |

Of the 82 skips, 67 are in `stored-form-every-type.test.ts`, which skips for each type the check of the form it does not store (Markdown or YAML); the other 15 run only under their own evidence flag.

### Credentialed live harness

`public-authoring-live-packed.test.ts` with `RIZOM_PUBLIC_API_LIVE_EVIDENCE=1` against the exact registry pair passed: 2 tests in 21 seconds on the canonical model, `gpt-6-luna`. The provider key appeared in no output.

### Evals

Model `gpt-6-luna`, judge `gpt-5.4-mini`, one sample per case, provider calls with the AI SDK's bound of two retries. The provider key appeared in no output.

| Suite    | Result        | Duration | Agent tokens, average per case | Agent cost, upper bound |
| -------- | ------------- | -------- | ------------------------------ | ----------------------- |
| personal | 31 of 31 pass | 244 s    | 27,965 (about 0.87 M in all)   | about $0.09             |
| team     | 49 of 49 pass | 389 s    | 27,070 (about 1.33 M in all)   | about $0.13             |

The upper bound prices every token as uncached input at the published `gpt-6-luna` rate of $0.10 per million. Judge tokens are not recorded.

### Defects fixed for this candidate

None were found by the gates.

## Gate 4: deployment

Not yet run for alpha 931. It needs the fleet and `yeehaa.io` on alpha 931, with health, app-managed rebuilds, asset checks and zero second-pass drift, as recorded for alpha 923.

## Remaining gates

- [ ] Gate 4: deploy alpha 931 to the fleet and `yeehaa.io` and record the deployment evidence.
- [ ] Explicit authorization for prerelease exit, stable Site publication, exact stable-site registry verification, stable Brain publication, dist-tag changes, and fleet rollout.
- [ ] After stable publication, freeze and rename all eight fixtures as the immutable `0.2.0` compatibility baseline.

## Final evidence table

| Evidence                            | Result / link                                        |
| ----------------------------------- | ---------------------------------------------------- |
| Candidate Brain / Site versions     | `0.2.0-alpha.931` / `0.2.0-alpha.255`                |
| Source and version SHAs             | `7e0b2e4b8f`; Site `e8d39f81de`                      |
| Core Release                        | 48373691851                                          |
| Stored-form change since alpha 923  | One address for references and shared copies (#1322) |
| Full repository protocol            | Pass                                                 |
| Packed canary and complete matrix   | 59 + 6 pass; 10 pass                                 |
| Exact eight-package registry matrix | Pass, 30 assertions                                  |
| Credentialed live harness           | Pass, `gpt-6-luna`, 21 s                             |
| Personal eval                       | 31 of 31, `gpt-6-luna` / `gpt-5.4-mini`              |
| Team eval                           | 49 of 49, `gpt-6-luna` / `gpt-5.4-mini`              |
| Canary convergence and soak         | Pending (gate 4)                                     |
| `yeehaa.io` validation              | Pending (gate 4)                                     |
| Release authorization               | Pending                                              |
| Stable Site publication             | Pending                                              |
| Stable Brain publication            | Pending                                              |
| Frozen `0.2.0` baseline             | Pending                                              |
