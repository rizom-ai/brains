# Public authoring `0.2.0` nomination evidence

## Nomination of 2026-12-16

**Brain `0.2.0-alpha.1049` with Site `0.2.0-alpha.261` passed gates 1–3.** [Gate 4](../../plans/public-authoring-api-0.2.md) requires deployment approval, canary checks and a three-day soak. No stable publication is authorized.

The [previous nomination and preflight record](https://github.com/rizom-ai/brains/blob/1b54adeacbf9b25b25ec68c605d5db2641501942/docs/public-release/evidence/AUTHORING_0.2.md) preserves the December 10 deployment of Brain alpha 931 and the later local integration runs. That deployment does not certify alpha 1049.

## Gate 1: source

- Operations commit `042c56d3e8` reached `main` with the audit at `1b54adeacbf9b25b25ec68c605d5db2641501942`. [Core CI](https://github.com/rizom-ai/brains/actions/runs/49741322436), [Architecture CI](https://github.com/rizom-ai/brains/actions/runs/49741322335) and [Docs CI](https://github.com/rizom-ai/brains/actions/runs/49741322471) passed.
- [Core Release](https://github.com/rizom-ai/brains/actions/runs/49743225596) versioned that source as `88f3b0aad24b67e3312a7fa6f623a8ce4fec27dc`. The delta contains only package versions, changelogs and the two consumed changesets. The Site SDK is unchanged from `4a1fecae83edc4b926293269dfca1c00861ee4d3` to the Brain version commit. Bun: `1.4.0`.
- Compared with alpha 931, the export ledger grew from 321 to 371 stable entry/name pairs across eight entries, including promotions from advanced. No stable name was removed. Opportunity, pamphlet and paperstage-set gained stored-form goldens; the existing goldens did not change. Name counts alone do not establish signature or behavioral compatibility.
- This nomination covers the exact artifacts below. Later work on `main`, including the pamphlet layout change in `9a5f742018`, is outside this evidence. Reconcile the release payload before prerelease exit; a different candidate needs its own checks.

## Gate 2: exact registry pair

Verified the registry `gitHead`, SHA512 of each downloaded tarball and the name and version inside each archive. All three core packages point to the Brain version commit above; Site points to the Site SDK commit. No floating tag was used.

| Package           | Version            | Registry integrity                                                                                |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------------- |
| `@rizom/brain`    | `0.2.0-alpha.1049` | `sha512-ABynYd1CwvDSg7/220Q1dQfHw70ySN/J3webQJz3sWKrNKrMsnwTKbWV/I46VcmfP7XnUImB+8wAnEqlkQ3IQA==` |
| `@rizom/brain-ui` | `0.2.0-alpha.1049` | `sha512-BMKOyWZQA2L8oj/uh9DoYwnB2rduLR3seVSJgSgjxFHJRAH3+Pvbc1zX55q+b1d8Bb5Bxcs3ZTE2kw7E3u+gfg==` |
| `@rizom/ops`      | `0.2.0-alpha.1049` | `sha512-DEUmzK3JIxxVg4UzLVWkibNmqiSefbn0WPIgEo9jmQjevxVzzC9bZcKSm3HQ+C6JZR9tL19qt/mxYoo79x+3tQ==` |
| `@rizom/site`     | `0.2.0-alpha.261`  | `sha512-d3+Fxikct1Mbs5BIDbRF18EuerQdvfTIOH+eebfQeBtPf99BblEzd7iRE7eud9x5n+dSbNwH2f0j4b2UMqJJKw==` |

`public-authoring-registry-packed.test.ts` passed for all eight families (77 assertions), including basic/debug MCP discovery, structured results and CLI failure behavior. The separate reminders consumer typechecked and passed six tests against the installed registry SDK, including prepared confirmations and grant boundaries.

The published declarations add `AgentCapability`, `analytics`, `capacityDetail`, `connections`, `defineAgentCapability`, `transition`, `TestActionResult` and `TestOperation`, absent in alpha 1048. Only the operator and reminders fixtures moved their Brain peer floor to alpha 1049. Both the registry matrix and reminders tests passed again after the floor changes. The historical ranges of other fixtures were not widened.

## Gate 3: technical checks

| Check                                                                           | Result                                                  |
| ------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Frozen install, formatting, script typecheck, architecture, docs and changesets | Passed on the version commit                            |
| Repository typecheck, lint, tests                                               | 159/159, 146/146 and 158/158 tasks respectively         |
| Script tests                                                                    | 368 passed, 23 skipped                                  |
| Brain package tests                                                             | 1,374 passed, 87 skipped                                |
| Canonical evaluation suite tests                                                | 19 passed on the integrated source                      |
| `surface:check`                                                                 | 62 public checks and 6 boot/served-surface tests passed |
| `test:packed:compat`                                                            | 12 passed, 184 assertions, one immutable packed Brain   |
| `public-authoring-live-packed.test.ts`                                          | 2 passed in 25 s against the exact registry versions    |

The initial version-commit typecheck overlapped a script test that temporarily creates `__boundary-probe__.ts`. Running it after the script tests passed without a source change. The credentialed harness used synthetic data and checked embeddings and ranking, chat, confirmation, inbound conversation, attachments, model-backed progress and bounded shutdown.

### Provider evaluations

The merged application source `1b54adeacb` ran with `gpt-6-luna`, judge `gpt-5.4-mini`, one sample per case, concurrency three and the SDK's default two retries. Both complete suites passed in the same run sequence without substituting focused retries. In particular, the image and PDF follow-ups that had failed intermittently in preflight both passed.

| Suite    | Passed | Wall time | Input / output tokens | Estimated agent cost |
| -------- | ------ | --------- | --------------------- | -------------------- |
| Personal | 32/32  | 98 s      | 1,124,724 / 3,699     | $0.11                |
| Team     | 49/49  | 173 s     | 1,704,727 / 6,995     | $0.17                |

Estimates use the repository's standard uncached rates of $0.10 and $0.50 per million input and output tokens. They exclude judge and background work and are not billing records.

The [direct-agent/basic MCP comparison](../../development-workflow.md#canonical-eval-workflow) passed the same nine cases on both routes: three Headless, four Personal and two Team. Basic MCP made one extra `directory-sync_status` read during confirmation recovery. Apart from that read and generated message IDs, the tool arguments and confirmation outcomes matched. Neither route stored the discarded itinerary; both retrieved the approved revision. Public note creation was denied on both paths.

## Gates 4–5: outstanding

- [ ] Obtain deployment approval for these exact pins. Verify canary and `yeehaa.io` health, asset storage, app-managed rebuilds and zero second-pass drift. Complete a three-day soak.
- [ ] Obtain explicit stable authorization before prerelease exit, stable Site publication, exact stable-site registry verification, stable Brain publication, dist-tag changes or fleet rollout.
- [ ] After stable publication, freeze the eight fixtures as the immutable `0.2.0` baseline.
