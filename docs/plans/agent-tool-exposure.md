# Plan: Agent tools by capability

## Status

**Six services now share agent operations.** The public SDK supports new capability families, existing capabilities and dedicated tools. This follows `docs/plans/domain-actions.md`, based on `50ff3f67f7`. Direct MCP, CLI and Studio retain their own contracts.

## Decision

**Plugins declare what the brain can do. The shell decides how the agent discovers and invokes it.**

Keep `defineRead`, `defineAction` and their bound handlers. By default `DeclarativeServicePlugin.getTools()` turns each read into a tool and groups actions by plugin. A package boundary need not be a choice the agent has to make. Adding an email source, for example, gives the Inbox more items without giving the agent another tool.

Choose the smallest interface that lets the agent do the work reliably:

1. Extend an existing capability when the operation fits its contract.
2. Introduce a shared capability when several providers offer the same task with compatible inputs and outcomes.
3. Keep a dedicated typed tool when combining operations would obscure what to call or what arguments to send.

Do not set a tool quota or replace the plugin tools with a universal dispatcher. Fewer names can still mean larger schemas.

## First experiment: two reports, no new tools

Paperstage usage and paid waitlist counts are aggregate reports. Compare `paperstage-use_counts` and `paperstage-waitlist_counts` with two named reports on `system_analytics`.

1. Separate registration of a bound operation from generation of its agent tool. Let a plugin explicitly contribute a read to a report through the existing analytics registry. Do not infer membership from names or hard-code Paperstage in the shell.
2. Filter report names, descriptions and parameter schemas before showing them to the caller. Previously analytics checked permission at execution but advertised the full catalogue. Both reports are Admin-only. Test a forged call as well as discovery.
3. Run the same bound reads as the caller, preserving validation and cancellation. Return counts only, never addresses. Offer one agent route per operation and update routing instructions with it. Leave Studio, direct MCP and CLI contracts unchanged.

## Implementation and review

Services bind `operations` once after setup, before `getTools()` projects them onto a transport. `ReadOperation` and `ActionOperation` share a signature and authenticated caller context. Each checks permission, cancellation, input and output regardless of the route. Only the operation can invoke its bound handler.

A public service package can use `analytics.report("reading-count", read.bind(context, load))`. The external operator fixture compiles against `@rizom/brain/services`. The registry adapts native reports and bound reads at registration and has one permission-filtered catalogue and execution entry point. It owns no MCP handlers. Each provider performs its own input parse exactly once.

After separating registration from tool generation, another five fresh runs per route on `gpt-6-luna` returned 10/10 correct answers each, one call per turn, with no addresses. Dedicated reads averaged 49,793 tokens and 3.94 s; strict analytics averaged 50,230 tokens and 3.90 s. The latency difference changed direction between runs. The token difference did not.

Keep the operation boundary and the typed opt-in. Do not change the Paperstage default or regroup other capabilities on these results. The next candidate should solve a specific discovery or task-completion problem. A shared action capability would also need proof that it preserves batch preflight, lifecycle rules and confirmations.

## Actions: one shape per batch

The operation checks every item before proposing a batch. It issues a single-use token bound to the actor, action and ordered **original** JSON. On replay it rechecks permission, validates each input, redeems the token and checks the lifecycle and prepared revision again per item. A changed item is skipped without preventing an unrelated item from running. The tool only routes the call and formats the proposal or results. Studio keeps its existing binding.

The old model schema allowed a `block` batch containing both a card and a `note` item. Preflight correctly refused it, but the retry cost an extra call. Where permitted actions have different inputs, strict models now send e.g. `action-board_act({ batch: { action: "block", items: [{ entityType: "action-item", entityId: "card-1", from: "open" }] } })`. The action selects one array schema. Actions sharing an input share one branch. The SDK removes `batch` without applying the action's transforms or defaults. Non-strict calls, open maps that cannot be made strict, direct MCP, recorded calls and confirmation replay keep `{ action, items }`.

The strict SDK definition grew from 3,584 to 4,035 bytes for Board, 3,715 to 3,931 for Publishing and 5,064 to 7,030 for Admin. This trades schema size for valid requests, not fewer tools. Public, Trusted and Admin tool inventories and pre-adapter prompt sizes stayed identical on Headless, Team, Professional and Paperstage Reports. The confirmed Inbox batch and stale publishing confirmation both passed before and after the change.

### Board comparison

Five fresh Team brains per variant on `gpt-6-luna`, same `team-tool-action-item-update` case and Trusted caller. The baseline omitted the strict action adapter. The test asks to block a card and add a note.

| Model input                   | Passed | Mean reported tokens | Mean latency |
| ----------------------------- | -----: | -------------------: | -----------: |
| Independent action and items  |    2/5 |               64,982 |       8.01 s |
| Action selects the item shape |    5/5 |               57,918 |       6.14 s |

Two baseline runs mixed the note into the block batch, recovered and exceeded the 100,000 **reference** token budget. Another repeated the block item and stopped for confirmation without adding the note. Pairing prevents the first mistake, not duplicate items. All five paired runs made one list, one block and one note call. One baseline boot stalled on a projection job before the test and was replaced with a fresh boot. Some control runs logged directory-sync export errors at shutdown, after recording results.

The case now also requires `done: 1` for each action and no second item. Rechecking the ten traces produced the same split. Run `bun run eval --suite team --test team-tool-action-item-update --samples 5` from `packages/brain-cli`. These small samples support the input constraint, not a general speed or cost claim.

## Shared operations in six services

The per-brain registry receives executable operations during registration. The shell builds the agent view only after all services register. The registry filters member names, descriptions and schemas by permission. Operations check the live caller again. Failed registration and shutdown release the provider's entries. Routing an operation removes it from its dedicated agent tool, not from direct MCP. A package with no remaining actions loses its agent `_act` tool.

| Agent tool           | Contributions                                                                                                 | Kept separate                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `system_connections` | `linkedin-import` previews fields; `linkedin-publishing` reports expiry and reconnection                      | Importing a profile                                                                    |
| `system_disconnect`  | Two named credentials, one confirmed target per call                                                          | Studio diagnostics                                                                     |
| `system_transition`  | 5 Board, 7 Agenda and 4 Publishing steps with the original lifecycle, input, preflight and confirmation rules | Board create/track/note; Agenda done/decide-by; Publishing reorder/schedule/unschedule |
| `system_capacity`    | `details.spending`: charged and held amounts, periods, per-feature usage and refusal reason                   | Confirmed budget change                                                                |

Inbox already combines multiple sources. Its dismissals, like Admin's person and invitation actions, are not steps of these lifecycles. They remain on their checked domain tools. A capability is not a requirement for a new service.

### Authoring and inspection

- Basic: bind a read or action. No new setup.
- Existing capability: one wrapper around the binding. Removing it restores the dedicated route; update domain guidance and eval expectations together.
- New capability: define the shared schemas and description once with `defineAgentCapability` from `@rizom/brain/services`. Each provider reuses `family.input` and `family.output` and adds one `family.bind(member, binding)`. There is no transport code, dispatcher or shell registration to author. Definitions with the same name must be the same imported object, not copies from different dependency versions.
- The external `reminders` fixture has two services, one shared contract and a reusable `checkMember` test. It exercises `agentTools` and `agentTool` from a test brain against the built public package, including a forged call and direct-tool parity. The shell tests also exercise a custom action family with aliases and single-use approval.
- From `packages/brain-cli`, build once with `bun run build`. Run `bun run brain-eval --suite capabilities --tool-surface` to inspect the contribution table and each permission's view. With the provider configured, omit `--tool-surface` to run the five synthetic cases. The local brain uses placeholder OAuth clients, an empty account store and a restricted grant. No LinkedIn requests or real tokens are needed.

### Ecosystem audit and authoring defaults

The audit covered hand-written production tool declarations under `plugins`, `entities` and `interfaces`, excluding the out-of-scope pilot. Count a tool once, not once per provider or transport registration. Of 19 declarations, 16 can reach an agent; two are MCP entry points and one is an internal signup path. Tool exposure still depends on the installation and caller. Studio-only actions, CLI aliases, generated entity tools and native reports are not additional candidates.

| Declarations                                                                                                          | Decision                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ATProto `list_lexicons`, `validate_lexicon`, `check_contracts`; `email_triage_list`                                   | Read semantics, but local identifiers cannot contain underscores and email uses a pre-existing prefix. Preserve the callable names rather than introducing aliases or silently renaming them.          |
| `stock-photo_search`                                                                                                  | Closest fit for a dedicated read. Migration needs an output schema and an explicit decision on provider and validation error messages, which existing tests assert. Not a report or connection status. |
| `stock-photo_select`, `site-content_generate`, `seminar_hold`, `newsletter_subscribers`, `playbook_manage`            | Dedicated external work, previews, provider commands or conversation-aware management. Switching to `_act` would change inputs, responses or side effects. None is simply a lifecycle step.            |
| `agent_connect`, `agent_scan_directories`, `agent_set_standing`, `agent_shared_entities`, `network_ask`, `agent_call` | Peer discovery, grants and network calls. A peer connection is not a status query or a credential disconnect. Retain network and approval semantics.                                                   |
| MCP `chat` and `confirm`; `newsletter_signup`                                                                         | The first two are direct protocol entry points. Signup opts out of both agent and direct MCP exposure. Do not turn these into agent operations.                                                        |

The first avoidable complexity was in onboarding, not in the remaining production tools. The service generator now teaches a single read; the quickstart adds actions, a job and a shared report. The packed test builds that documented package from the generated scaffold outside the workspace. Low-level tool fixtures remain to test their own contracts. `brain package api capabilities` lists supported wrappers offline; `brain.agentCapabilities(level)` shows which bound operations actually contributed in a test brain. Neither needs a model or a running deployment.

### Testing operations without a transport

`TestBrain.read` and `TestBrain.action` resolve the original definition by identity against registered operations. They do not construct tool names to dispatch calls or parse transformed data again. `operations(level)` reports the complete visible operation set, including dedicated routes; `agentCapabilities(level)` is the narrower list of contributions. Use `agentTool` separately to verify selectors and exposure.

The memo quickstart tests a static confirmation, then uses the typed job id from the successful item. The external review planner tests a prepared action on a shared route, rejection, replay and a changed revision in a two-item batch. Approval resubmits the original JSON and token to the owning action; rejection consumes the same store entry without executing. Neither method accepts a new caller or exposes a token.

### Migration measurements

For the baseline, load the same eval composition with the six providers' source from `50ff3f67f7` and the already paired action adapter. Change only expected tool names and their selectors/result paths in the scoring cases. The live model was OpenAI `gpt-6-luna`. No judge was needed for the five exact tool criteria. Each route made six calls: one per connection check, one disconnect proposal, one spend report, and one Agenda list plus one move. There were no corrective calls.

| Combined composition           |   Dedicated |      Shared |
| ------------------------------ | ----------: | ----------: |
| Public / Trusted / Admin tools | 7 / 21 / 46 | 7 / 22 / 45 |
| Strict SDK bytes, Public       |      11,114 |      11,114 |
| Strict SDK bytes, Trusted      |     101,887 |     102,397 |
| Strict SDK bytes, Admin        |     139,020 |     138,749 |
| Non-strict SDK bytes, Admin    |      80,645 |      80,207 |
| Five task checks               |         5/5 |         5/5 |
| Mean reported tokens           |      52,855 |      52,597 |
| Mean turn duration             |      3.61 s |      3.83 s |

SDK sizes serialize the array of `{ name, description, strict, parameters }` after conversion, not the entire prompt. This is a small routing comparison, not evidence for a material cost or latency improvement. The first two shared runs with longer descriptions also passed 5/5 each but used more tokens than the baseline. Early fixture failures were an unsealed account store and an opportunity imported without restricted visibility; these were fixed before comparison.

The shared lifecycle route costs an extra tool when the caller cannot see the displaced Admin reads. All three services still have specialized actions. Headless stays at 7/15/24; Team and Professional each go from 7/19/38 to 7/20/38. Adding further transitions to an installed family adds selectors, not new tool names. This is not constant schema cost.

With paired inputs, Board passed 5/5 before migration and 5/5 after. The first five shared runs averaged 62,114 reported tokens versus 57,918 before. With the shorter descriptions, another Board run passed with one list, one block and one note. Stale publishing approval passed in seven calls. Its eval now checks successful item results rather than `confirmed`, which the evaluation recorder strips from `system_` calls. Direct and shared replay protections are tested independently. The unrelated Headless Inbox control passed in four calls.

## Live comparison

On `gpt-6-luna`, each row covers five fresh runs of two Admin questions. Every model turn made one correct call, with no tool retries or addresses returned. All four wrong answers came **after** a successful call: the model answered `0` for links created last week when the `made` measure returned `2`.

| Read description | Agent route | Correct answers | Mean turn tokens | Mean latency |
| ---------------- | ----------- | --------------: | ---------------: | -----------: |
| Original         | Dedicated   |            9/10 |           49,803 |       3.95 s |
| Original         | Analytics   |            7/10 |           49,815 |       3.60 s |
| Clarified        | Dedicated   |           10/10 |           49,793 |       4.00 s |
| Clarified        | Analytics   |           10/10 |           49,805 |       3.89 s |

Studio calls `made` “Links created” but the result labels it “Talks made.” The revised description connects those terms and distinguishes creation from requests and copies. No data or schema changed. One dedicated waitlist attempt hit an index-readiness guard before any model call (zero tokens); the table includes its successful fresh rerun. One original analytics session logged a directory-sync export error on shutdown after recording both answers.

The shared route saved no model tokens. These samples are too small to establish a speed or reliability advantage. Keep the clearer description and the dedicated reads.

## Follow-up: strict shared inputs

With `reportCounts` on, the strict model now gets a discriminated union inside the required top-level object. Each branch pairs one report name with its own closed fields. For example, these are the two model calls:

```ts
system_analytics({
  report: { type: "paperstage-use", params: { period: "week" } },
});
system_analytics({ report: { type: "paperstage-waitlist" } });
```

The waitlist branch rejects `params`, and usage rejects an unknown period or a traffic filter. Only permitted reports enter the union. The existing `modelInput` adapter removes the `report` wrapper before ordinary validation and execution, so handlers and recorded calls still use `{ type, params }`. Non-strict models keep that original shape. Direct MCP, Studio and the plugin binding do not change.

A fresh comparison on `gpt-6-luna` with the clarified description, five runs per route, gave:

| Agent route      | Correct answers | Calls per question | Mean turn tokens | Mean latency |
| ---------------- | --------------: | -----------------: | ---------------: | -----------: |
| Dedicated        |           10/10 |                  1 |           49,793 |       3.65 s |
| Strict analytics |           10/10 |                  1 |           50,230 |       4.35 s |

The affected SDK definitions shrank from 7,820 to 7,366 serialized bytes, but the model reported **437 more tokens per turn** on average. The two traffic reports and the Public traffic permission case also passed. Strict grouping is feasible; this sample gives no reason to enable it by default.

## How to repeat the comparison

From `packages/brain-cli`, run `bun run eval --suite paperstage --tool-surface` and repeat with `paperstage-reports`. These are the same Professional composition except for `paperstage-intake.reportCounts`. Both expose 7 Public and 19 Trusted agent tools. Direct MCP debug still exposes 7, 19 and 44 tools. For Admin chat, the estimated initial prompt shrank from 94,341 to 94,287 bytes (44 to 42 tools). This inventory measures the tool inputs before the strict model adapter, not provider token usage.

`--samples 5` in place of `--tool-surface` exercises the two YAML cases on an empty ledger. This is a routing smoke test: a wrong measure can still give the right zero.

For a scored run, build once with `bun run build`, set `OPENAI_API_KEY` and run `bun scripts/eval-paperstage.ts paperstage` and `bun scripts/eval-paperstage.ts paperstage-reports`. Each invocation boots a fresh local brain with the canonical test fixture: three talks (now, three and twelve days ago) and three waitlist joins, one pending. It reuses the YAML prompts, checks the returned counts and requires the exact answers `2` and `1`. Repeat each command five times for the sample size above.

For unrelated controls, both routes listed CityPulse and the LinkedIn queue in one call. Both returned the seeded Archive Atlas sighting in one call, but both failed the Headless Inbox case's 50,000 reference-token budget on this larger composition (70,078 and 70,092). These were single checks per route, not a regression-rate estimate.

Adopt the shared route only if it improves accuracy or reduces cost without hurting task completion or access controls. Otherwise keep the dedicated reads.
