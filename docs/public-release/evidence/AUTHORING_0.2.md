# Public authoring `0.2.0` nomination evidence

Last updated: 2026-12-09

## Status

**Nominated candidate: `@rizom/brain@0.2.0-alpha.923` with `@rizom/site@0.2.0-alpha.254`, from source `4b501e4c12fc5cd80e07437f3f4f7b81db4bd036`.** Gates 1–4 pass. Stable publication waits for explicit authorization.

The previous candidate, `0.2.0-alpha.881` (source `ca6bb29be4`, 2026-12-06), passed gates 1–4. It was superseded on 2026-12-09, when the fleet moved to alpha 923 to carry the finished Studio UX pass, Add a person on People (#1310) and the link conversion fixes (#1312, #1313). Its record is in this file's history, as is that of `0.2.0-alpha.744` before it.

## Candidate

| Item                 | Value                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Brain                | `@rizom/brain@0.2.0-alpha.923`, `sha512-PBt0LMH1MC/6/YFZ+VMQZJpHHYOOHla2Wy8ej6GdFj29yQlt1kZCVcCYOIFbQNp4z9SYa/5o0N1h9JhvlHM/HA==`           |
| Ops                  | `@rizom/ops@0.2.0-alpha.923`, `sha512-hvhan7spFBSZSu7O71jNDZKAVTMlwz7W5Y+WxODrgKGk04yzw+BwmxL//0hXsjB387IIzFcMw9htQwuujjIJDg==`             |
| Brain UI             | `@rizom/brain-ui@0.2.0-alpha.923`, `sha512-Cf347ysQVfYNTW8Qrnaw4FEouIQ9IcbvVX3GkyXrSymb1+Pjtt9djRf2qu4XMIr/wWMIM27I3sZ07WoGn1vrLQ==`        |
| Site SDK             | `@rizom/site@0.2.0-alpha.254` (`latest`), `sha512-xEyqimN561mTHWyzCT6+qt1wEe4g2XblSU1N3twLpKWSZW6Lzcc3raFgUCf90n7IFzaupiOh7fYCZeiBa2Xn1Q==` |
| Brain source SHA     | `4b501e4c12fc5cd80e07437f3f4f7b81db4bd036`, the registry `gitHead` of all three core packages                                               |
| Brain version commit | `4b501e4c12` (`chore(release): version packages`), over merge #1313 (`4843a4c009`)                                                          |
| Site SDK source      | `gitHead` `4c576efd396036d06802c8d8d07b17b582300112`; `packages/site` is unchanged from it to the Brain source SHA                          |
| Bun                  | `1.4.0`                                                                                                                                     |
| Core Release         | [48239970400](https://github.com/rizom-ai/brains/actions/runs/48239970400)                                                                  |

Versions and integrity were read from the npm registry by exact version; no floating tag was used.

## Gate 1: intended stable source

- The stored format is frozen (#1014–#1030) and the authoring contract carries `readText`, `fromUpload.maxBytes`, the attachment read rules, the publish-needs-update rule (#1063) and the export-ledger entries of #1189. Nothing since alpha 881 changed the authoring surface.
- No open pull request changes the authoring surface. #1315 (a discussion entry type), #1215 (no Git token without a content repository) and #847 (WhatsApp) touch `packages/brain-cli`, but only entry types, environment settings and an interface; none is in the candidate.

## Gate 2: exact registry pair

`public-authoring-registry-packed.test.ts` with `RIZOM_PUBLIC_API_REGISTRY_EVIDENCE=1`, Brain `0.2.0-alpha.923` and Site `0.2.0-alpha.254` passed: 1 test, 30 assertions, all eight fixture families against the installed registry packages with their original peer floors.

## Gate 3: evidence protocol

All runs were made at the Brain source SHA in a clean detached worktree, which stayed clean.

| Check                                               | Result                                           |
| --------------------------------------------------- | ------------------------------------------------ |
| `format:check`                                      | Pass                                             |
| `typecheck` (turbo, forced)                         | 144 of 144 tasks, 0 cached                       |
| `typecheck:scripts`                                 | Pass                                             |
| `lint` (`scripts/lint.mjs --force`)                 | 132 of 132 tasks, 0 cached                       |
| `arch:check`, `changeset:check`                     | Pass                                             |
| `docs:check`                                        | Pass                                             |
| `legacy:check`, `tests:assertions`, `catches:check` | Pass                                             |
| `test` (turbo, forced)                              | 143 of 143 tasks, 0 cached                       |
| `test:scripts`                                      | 368 pass, 22 skip, 0 fail                        |
| `@rizom/brain` `bun run test`                       | 1309 pass, 79 evidence-gated skips, 0 fail       |
| Focused tier: `surface:check`                       | 59 + 6 pass                                      |
| Complete tier: `test:packed:compat`                 | 10 pass, 0 fail, from one immutable packed Brain |

The 79 skips are the tests of the files that run only under their own evidence flag, as for alpha 881.

### Credentialed live harness

`public-authoring-live-packed.test.ts` with `RIZOM_PUBLIC_API_LIVE_EVIDENCE=1` against the exact registry pair passed: 2 tests in 19 seconds on the canonical model, `gpt-6-luna`. The provider key appeared in no output.

### Evals

Model `gpt-6-luna`, judge `gpt-5.4-mini`, one sample per case, provider calls with the AI SDK's bound of two retries.

| Suite    | Result        | Duration | Agent tokens, average per case | Agent cost, upper bound |
| -------- | ------------- | -------- | ------------------------------ | ----------------------- |
| personal | 31 of 31 pass | 228 s    | 27,816 (about 0.86 M in all)   | about $0.09             |
| team     | 49 of 49 pass | 377 s    | 26,276 (about 1.29 M in all)   | about $0.13             |

The upper bound prices every token as uncached input at the published `gpt-6-luna` rate of $0.10 per million. Judge tokens are not recorded.

### Defects fixed for this candidate

None were found by the gates. The link conversion's refused write on the team and board brains (an item in a FAQ's list of sources rewritten out of its stored form; nothing was written) was found in use and fixed by #1313 before this candidate.

## Gate 4: deployment

All rover-pilot brains but one and `yeehaa.io` run alpha 923; every deploy succeeded on its first attempt.

| Rollout                        | Build                                                                               | Deploy                                                                          |
| ------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| rover-pilot #457, every cohort | [48241605224](https://github.com/rizom-ai/rover-pilot/actions/runs/48241605224)     | [48241644159](https://github.com/rizom-ai/rover-pilot/actions/runs/48241644159) |
| yeehaa-io #128                 | image [48243611790](https://github.com/rizom-ai/yeehaa-io/actions/runs/48243611790) | [48243800819](https://github.com/rizom-ai/yeehaa-io/actions/runs/48243800819)   |

- **Health:** every deployed brain returned `/health/ready` ready: smoke, natalie, becca, mindinn, taeke, sam, jo, 42, rizom-ai, rizom-board, rizom-team, rizom-work, suspicion, karl, sigmund, friedrich, thefourth and `yeehaa.io`.
- **Assets:** predeploy backups verified every referenced asset: `yeehaa.io` 193 of 193, sigmund 207 of 207, karl 117 of 117, friedrich 26 of 26, smoke 15 of 15, thefourth 13 of 13, jo 1 of 1, the others none referenced; no asset failed.
- **Convergence:** `reconcile-all --dry-run` on rover-pilot `main` (`6c6b24b`) found no first-pass change and no second-pass drift.
- **`yeehaa.io`:** `system_status` reports 923, operational, on migrated asset storage. App-managed preview and production rebuilds were requested through its connector and left no active job; afterwards the site, the preview, all 155 sitemap pages and all 78 images they use returned 200.
- **Smoke canary:** `system_status` reported 923, operational. App-managed preview and production rebuilds were requested through its connector; the queue drained, and the site, the preview and all 12 sitemap pages returned 200.
- **Sites:** rizom.ai, rizom.work and The Fourth moved with the candidate to their latest site and theme releases; their served styles carry the new small-text colors.
- **Paperstage** stays on alpha 922, pinned apart by the session that runs it.

No timed soak was approved for this candidate.

## Remaining gates

- [ ] Explicit authorization for prerelease exit, stable Site publication, exact stable-site registry verification, stable Brain publication, dist-tag changes, and fleet rollout.
- [ ] After stable publication, freeze and rename all eight fixtures as the immutable `0.2.0` compatibility baseline.

## Final evidence table

| Evidence                            | Result / link                                                  |
| ----------------------------------- | -------------------------------------------------------------- |
| Candidate Brain / Site versions     | `0.2.0-alpha.923` / `0.2.0-alpha.254`                          |
| Source and version SHAs             | `4b501e4c12`; Site `4c576efd39`                                |
| Core Release                        | 48239970400                                                    |
| Full repository protocol            | Pass                                                           |
| Packed canary and complete matrix   | 59 + 6 pass; 10 pass                                           |
| Exact eight-package registry matrix | Pass, 30 assertions                                            |
| Credentialed live authoring harness | Pass, `gpt-6-luna`, 19 s                                       |
| Personal eval                       | 31 of 31, `gpt-6-luna` / `gpt-5.4-mini`                        |
| Team eval                           | 49 of 49, `gpt-6-luna` / `gpt-5.4-mini`                        |
| Canary convergence and soak         | Zero second-pass drift; no soak approved; smoke rebuild passed |
| `yeehaa.io` validation              | Pass on 923                                                    |
| Release authorization               | Pending                                                        |
| Stable Site publication             | Pending                                                        |
| Stable Brain publication            | Pending                                                        |
| Frozen `0.2.0` baseline             | Pending                                                        |
