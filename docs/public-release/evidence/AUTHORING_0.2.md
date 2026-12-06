# Public authoring `0.2.0` nomination evidence

Last updated: 2026-12-06

## Status

**Nominated candidate: `@rizom/brain@0.2.0-alpha.881` with `@rizom/site@0.2.0-alpha.253`, from source `ca6bb29be428de5a5b83e1c7243f88ba5a872e3c`.** Gates 1–4 pass. Stable publication waits for explicit authorization.

The previous candidate, `0.2.0-alpha.744` (source `82b8adfcac`, 2026-11-19), passed gates 1–4 but was superseded when the stored format was frozen (#1014–#1030) and the contract gained `readText`, `fromUpload.maxBytes`, attachment read rules, the publish-needs-update rule (#1063) and three export-ledger entries (#1189). Its record is in this file's history.

## Candidate

| Item                 | Value                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Brain                | `@rizom/brain@0.2.0-alpha.881`, `sha512-6BGJFcTrWnbdm0F3aHao/1TbqfdilEs9v0VAKQEbOWrnlvOYWZg2+HO9O59/qglzquuE+OHwMQKFrsOlhqKb3w==`           |
| Ops                  | `@rizom/ops@0.2.0-alpha.881`, `sha512-DN4cs+X4qhgRC96t0JFYaHpRgwYnSd2uIWfEJFB6RpZFTdK0jjFqfg0gkyyRh9HS5KDlyhx4KZzOyEyYWLR+mw==`             |
| Brain UI             | `@rizom/brain-ui@0.2.0-alpha.881`, `sha512-Xh/99Z8dNrlu7wUX2fDVb0arcAKujQHwyN6+tBVG2kF3/KECcNox+sps7trvnB01/0C4ElOyShWJkHz23MsTxw==`        |
| Site SDK             | `@rizom/site@0.2.0-alpha.253` (`latest`), `sha512-7zo6xzT774bDgkTN3maWAe/VIcLtGU+DxY64PFQzP6WXqeaA9MU8INLsVtnSqvvo9/sCTJrtXufg7qLq/7V5hQ==` |
| Brain source SHA     | `ca6bb29be428de5a5b83e1c7243f88ba5a872e3c`, the registry `gitHead` of all three core packages                                               |
| Brain version commit | `ca6bb29be4` (`chore(release): version packages`), over merges #1251 (`e8cfe8c65f`) and #1252 (`4516ac398c`)                                |
| Site SDK source      | `gitHead` `7ac885a17662b17ccf78929a663984cef381b16e`; `packages/site` is unchanged from it to the Brain source SHA                          |
| Bun                  | `1.4.0`                                                                                                                                     |
| Core Release         | [47632953132](https://github.com/rizom-ai/brains/actions/runs/47632953132)                                                                  |

Versions and integrity were read from the npm registry by exact version; no floating tag was used.

## Gate 1: intended stable source

- The stored format is frozen (#1014–#1030) and the authoring contract carries `readText`, `fromUpload.maxBytes`, the attachment read rules, the publish-needs-update rule (#1063) and the export-ledger entries of #1189.
- No open pull request changes the authoring surface. #1213 (an agent's card state leaves its file) is open and not in the candidate.

## Gate 2: exact registry pair

`public-authoring-registry-packed.test.ts` with `RIZOM_PUBLIC_API_REGISTRY_EVIDENCE=1`, Brain `0.2.0-alpha.881` and Site `0.2.0-alpha.253` passed: 1 test, 30 assertions, all eight fixture families against the installed registry packages with their original peer floors.

## Gate 3: evidence protocol

All runs were made at the Brain source SHA in a clean detached worktree, which stayed clean.

| Check                                               | Result                                           |
| --------------------------------------------------- | ------------------------------------------------ |
| `format:check`                                      | Pass                                             |
| `typecheck` (turbo, forced)                         | 143 of 143 tasks, 0 cached                       |
| `typecheck:scripts`                                 | Pass                                             |
| `lint` (`scripts/lint.mjs --force`)                 | Pass                                             |
| `arch:check`, `changeset:check`                     | Pass                                             |
| `docs:check`                                        | Pass                                             |
| `legacy:check`, `tests:assertions`, `catches:check` | Pass                                             |
| `test` (turbo, forced)                              | 142 of 142 tasks, 0 cached                       |
| `test:scripts`                                      | 364 pass, 22 skip, 0 fail                        |
| `@rizom/brain` `bun run test`                       | 1303 pass, 79 evidence-gated skips, 0 fail       |
| Focused tier: `surface:check`                       | 59 + 6 pass                                      |
| Complete tier: `test:packed:compat`                 | 10 pass, 0 fail, from one immutable packed Brain |

The 79 skips are the tests of the files that run only under their own evidence flag: the nine packed files the complete tier runs, the registry and live harnesses run here, the Git soak, and two Linux-only checks. The previous record counted these by file.

### Credentialed live harness

`public-authoring-live-packed.test.ts` with `RIZOM_PUBLIC_API_LIVE_EVIDENCE=1` against the exact registry pair passed: 2 tests in 22 seconds on the canonical model, `gpt-6-luna`. The provider key appeared in no output.

### Evals

Model `gpt-6-luna`, judge `gpt-5.4-mini`, one sample per case, provider calls with the AI SDK's bound of two retries.

| Suite    | Result        | Duration | Agent tokens, average per case | Agent cost, upper bound |
| -------- | ------------- | -------- | ------------------------------ | ----------------------- |
| personal | 31 of 31 pass | 254 s    | 27,807 (about 0.86 M in all)   | about $0.09             |
| team     | 49 of 49 pass | 382 s    | 27,370 (about 1.34 M in all)   | about $0.14             |

The upper bound prices every token as uncached input at the published `gpt-6-luna` rate of $0.10 per million. Judge tokens are not recorded.

### Defects fixed for this candidate

Gate 3 failed on alpha 877 (personal 27 of 31, team 47 of 49); #1251 fixed each failure before this candidate:

- A brain starting fresh from its content repository lost the peers its agent files approve: the startup import corrected each imported entry to discovered before the one-time carry-over of approvals ran (since 08e8ee536d). Correcting an entry now waits for the carry-over. Deployed brains were not affected.
- The long-note edit cases expected hashes of their fixtures as written, from before every stored note ends with one newline (#1014); they now expect the stored form.
- `directory_sync`'s description now says not to call it for an attached file; the model sometimes checked sync status before saving an upload.

Windows mounting of the drive was verified in CI by #1239, which also fixed migrations not being found in a folder with a space, or on Windows.

## Gate 4: deployment

All rover-pilot brains but one and `yeehaa.io` run alpha 881; every deploy succeeded on its first attempt.

| Rollout                                    | Build                                                                               | Deploy                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| rover-pilot #438, the three canary cohorts | [47637091958](https://github.com/rizom-ai/rover-pilot/actions/runs/47637091958)     | [47637117365](https://github.com/rizom-ai/rover-pilot/actions/runs/47637117365) |
| rover-pilot #439, the remaining cohorts    | [47651475762](https://github.com/rizom-ai/rover-pilot/actions/runs/47651475762)     | [47651505461](https://github.com/rizom-ai/rover-pilot/actions/runs/47651505461) |
| yeehaa-io #126                             | image [47651507854](https://github.com/rizom-ai/yeehaa-io/actions/runs/47651507854) | [47651646103](https://github.com/rizom-ai/yeehaa-io/actions/runs/47651646103)   |

- **Health:** every deployed brain returned `/health/ready` 200 with every check healthy: smoke, natalie, becca, mindinn, taeke, sam, jo, 42, rizom-ai, rizom-board, rizom-team, rizom-work, suspicion, karl, sigmund, friedrich and `yeehaa.io`.
- **Assets:** predeploy backups verified every referenced asset: `yeehaa.io` 192 of 192, sigmund 207 of 207, karl 117 of 117, friedrich 26 of 26, the others none referenced; no asset failed.
- **Convergence:** `reconcile-all --dry-run` converged with zero second-pass drift for both rollouts, and on rover-pilot `main` (`3cbe55a`) found no first-pass change and no second-pass drift.
- **`yeehaa.io`:** `system_status` reports 881, operational, on migrated asset storage. App-managed preview and production rebuilds were requested through its connector and left no active site build; afterwards all 153 sitemap pages and all 77 images they use returned 200, and the preview returned 200.
- **Smoke canary:** `system_status` reported 881, operational. App-managed preview and production rebuilds were requested through its connector; the queue drained, and the site, the preview and all 12 sitemap pages returned 200. Smoke was later rolled on to alpha 885 (rover-pilot #440) by another session.
- **The Fourth** stays on alpha 882, deployed beforehand with its form editor; moving it back to the candidate would have removed that.

No timed soak was approved for this candidate.

## Remaining gates

- [ ] Explicit authorization for prerelease exit, stable Site publication, exact stable-site registry verification, stable Brain publication, dist-tag changes, and fleet rollout.
- [ ] After stable publication, freeze and rename all eight fixtures as the immutable `0.2.0` compatibility baseline.

## Final evidence table

| Evidence                            | Result / link                                                  |
| ----------------------------------- | -------------------------------------------------------------- |
| Candidate Brain / Site versions     | `0.2.0-alpha.881` / `0.2.0-alpha.253`                          |
| Source and version SHAs             | `ca6bb29be4`; Site `7ac885a176`                                |
| Core Release                        | 47632953132                                                    |
| Full repository protocol            | Pass                                                           |
| Packed canary and complete matrix   | 59 + 6 pass; 10 pass                                           |
| Exact eight-package registry matrix | Pass, 30 assertions                                            |
| Credentialed live authoring harness | Pass, `gpt-6-luna`, 22 s                                       |
| Personal eval                       | 31 of 31, `gpt-6-luna` / `gpt-5.4-mini`                        |
| Team eval                           | 49 of 49, `gpt-6-luna` / `gpt-5.4-mini`                        |
| Canary convergence and soak         | Zero second-pass drift; no soak approved; smoke rebuild passed |
| `yeehaa.io` validation              | Pass on 881                                                    |
| Release authorization               | Pending                                                        |
| Stable Site publication             | Pending                                                        |
| Stable Brain publication            | Pending                                                        |
| Frozen `0.2.0` baseline             | Pending                                                        |
