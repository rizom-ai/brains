# Public authoring `0.2.0` nomination evidence

## Nomination of 2026-12-16

**Brain `0.2.0-alpha.1055` with Site `0.2.0-alpha.261` passed gates 1–3.** [Gate 4](../../plans/public-authoring-api-0.2.md) requires deployment approval, canary checks and a three-day soak. No stable publication is authorized.

The [alpha 1049 record](https://github.com/rizom-ai/brains/blob/bf9e0711817b17be8e27f05f3d3cfe3e01a52aa8/docs/public-release/evidence/AUTHORING_0.2.md) preserves the previous nomination, operation exports and fixture peer floors. Smoke had already advanced to alpha 1053 during preflight. On both 1052 and 1053, basic MCP correctly refused a public note write but searched first, exceeding the 8,800 reference-token limit. Neither run certified a replacement.

## Gate 1: source

- Commit `00378494c46a5f92b2f878a20e65a186cde43b50` tells Public callers to refuse unauthorized writes without a lookup. The regression case now requires zero tool calls instead of allowing two. The token budget and scoring thresholds are unchanged. [Core CI](https://github.com/rizom-ai/brains/actions/runs/49829870486), [Architecture CI](https://github.com/rizom-ai/brains/actions/runs/49829870421) and [Docs CI](https://github.com/rizom-ai/brains/actions/runs/49829870345) passed.
- [Core Release](https://github.com/rizom-ai/brains/actions/runs/49833565410) versioned that source as `bf9e0711817b17be8e27f05f3d3cfe3e01a52aa8`. Only package versions, changelogs and the consumed changeset changed. Bun: `1.4.0`.
- The export ledger and stored-form fixtures are unchanged since alpha 1049. The Site SDK is unchanged from `4a1fecae83edc4b926293269dfca1c00861ee4d3`. Later work on `main`, including the deployment changes in `f2b7403d1c`, is outside this nomination. Reconcile the intended stable payload before prerelease exit.

## Gate 2: exact registry pair

Verified the registry `gitHead`, SHA512 of each downloaded tarball and the name and version inside each archive. The three core packages point to the Brain version commit above; Site points to the Site SDK commit. No floating tag was used.

| Package           | Version            | Registry integrity                                                                                |
| ----------------- | ------------------ | ------------------------------------------------------------------------------------------------- |
| `@rizom/brain`    | `0.2.0-alpha.1055` | `sha512-vchLskLcbwQTEHL0s8RYjIK9gxv4pzk7ZpF0oIaLg9RZSL7GRWuEeh4wOF5lvqmGZVwbOngnJqmPQnl2lbx+1g==` |
| `@rizom/brain-ui` | `0.2.0-alpha.1055` | `sha512-PLSubgUdIY01SoynGk9Vbcyiq5Fpq2a2mNFqzZHnZOg+MAm+r2FMBTs8xzKIaFHnocNPXwcf69b6cajJruJxGg==` |
| `@rizom/ops`      | `0.2.0-alpha.1055` | `sha512-PKa3ibECT+Kbse+KGKZhbCxuS5mv9J7A5mNf2p9RSgsSuvkFJDo6rmjevA5979apTEEIsp8X/JnyXKs5IaOcFg==` |
| `@rizom/site`     | `0.2.0-alpha.261`  | `sha512-d3+Fxikct1Mbs5BIDbRF18EuerQdvfTIOH+eebfQeBtPf99BblEzd7iRE7eud9x5n+dSbNwH2f0j4b2UMqJJKw==` |

`public-authoring-registry-packed.test.ts` passed all eight families (77 assertions), including basic/debug MCP discovery, structured results and CLI failure behavior. The external reminders consumer typechecked and passed all six tests. Published declarations still export `AgentCapability`, `analytics`, `capacityDetail`, `connections`, `defineAgentCapability`, `transition`, `TestActionResult` and `TestOperation`. No peer floors changed.

## Gate 3: technical checks

| Check                                                                           | Result                                                  |
| ------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Frozen install, formatting, script typecheck, architecture, docs and changesets | Passed on the version commit                            |
| Repository typecheck, lint, tests                                               | 160/160, 147/147 and 159/159 tasks respectively         |
| Script tests                                                                    | 368 passed, 24 skipped                                  |
| Brain package tests                                                             | 1,376 passed, 87 skipped                                |
| Canonical evaluation suite tests                                                | 19 passed on the integrated source                      |
| `surface:check`                                                                 | 62 public checks and 6 boot/served-surface tests passed |
| `test:packed:compat`                                                            | 12 passed, 184 assertions, one immutable packed Brain   |
| `public-authoring-live-packed.test.ts`                                          | 2 passed in 50 s against the exact registry versions    |

Deployment watchdog and directory-sync tests hit timeouts under heavy local load. The repository run passed with reduced concurrency and a memory-backed temporary directory, without changing timeouts or assertions. The credentialed live harness used synthetic data to check embeddings, ranking, chat, confirmation, inbound conversation, attachments, progress and shutdown.

### Provider evaluations

Three fresh basic MCP samples of the public note refusal made zero tool calls (5,885, 5,880 and 5,883 reference tokens). A separate public search still used `system_search` without exposing restricted content. On the integrated source, Personal passed 34/34 and Team 47/49: a redundant Board read exceeded the token budget and a document save tried an incorrect text boundary before recovering.

Both complete suites then passed in one sequence on **the version commit**, without substituting focused retries. Its local `dist/model.js` matched the published bundle after normalizing the absolute build path. Model `gpt-6-luna`, judge `gpt-5.4-mini`, one sample per case, concurrency three and the SDK's default two retries.

| Suite    | Passed | Wall time | Input / output tokens | Estimated agent cost |
| -------- | ------ | --------- | --------------------- | -------------------- |
| Personal | 34/34  | 108 s     | 1,188,274 / 3,790     | $0.12                |
| Team     | 49/49  | 185 s     | 1,639,514 / 6,833     | $0.17                |

Estimates use the repository's standard uncached rates of $0.10 and $0.50 per million input and output tokens. They exclude judge and background work and are not billing records.

The [direct-agent/basic MCP comparison](../../development-workflow.md#canonical-eval-workflow) passed the same nine cases on both routes: three Headless, four Personal and two Team. Tool calls, arguments apart from generated message IDs, and confirmation outcomes matched. Neither route stored the discarded itinerary; both retrieved the approved revision. Both refused the public note write without a tool call (5,881 direct and 5,882 basic MCP reference tokens).

## Gates 4–5: outstanding

- [ ] Obtain deployment approval for these exact pins. Verify canary and `yeehaa.io` health, asset storage, app-managed rebuilds and zero second-pass drift. Complete a three-day soak. Smoke's earlier alpha 1053 deployment does not count.
- [ ] Obtain explicit stable authorization before prerelease exit, stable Site publication, exact stable-site registry verification, stable Brain publication, dist-tag changes or fleet rollout.
- [ ] After stable publication, freeze the eight fixtures as the immutable `0.2.0` baseline.
