# Topics Plugin

Derived topic extraction and canonicalization for markdown-backed brain content.

## Overview

`@brains/topics` maintains the best-supported `topic` entities across sources such as posts, notes, links, or books. It records per-source AI votes and selects a bounded topic set, replacing a weak topic when a challenger has clearly stronger support.

Topics are normal entities:

- durable content lives in markdown
- editable fields live in frontmatter/body

## What it does

- **Incremental extraction**: only sources with missing or stale votes cost AI calls
- **Bounded, resumable jobs**: at most ten AI calls, up to four sources per extraction call
- **Ranked selection**: role-weighted relevance determines topic support
- **Canonicalization**: prompts include current topics and leading challengers
- **Replacement**: a challenger must exceed the weakest topic's support by more than 25%
- **Legacy batch extraction, merge, and rebuild helpers** remain available to the eval harness

## Configuration

```ts
interface TopicsPluginConfig {
  excludeEntityTypes?: string[]; // Entity types to omit. Default: []
  minRelevanceScore?: number; // Default: 0.5
  createRelevanceThreshold?: number; // Default: 0.7
  reinforceRelevanceThreshold?: number; // Default: 0.5
  sourceRolePolicies?: Partial<
    Record<ProjectionSourceRole, TopicSourceRolePolicy>
  >;
  sourceRoleOverrides?: Record<string, ProjectionSourceRole>;
  semanticMergeDistance?: number; // Default: 0.35
  autoMerge?: boolean; // Default: true
  extractableStatuses?: string[]; // Default: ["published"]
  excludeTitleTerms?: string[]; // Default: []; e.g. a book brain's author
  enableAutoExtraction?: boolean; // Default: true
}

type ProjectionSourceRole =
  "canonical" | "primary" | "secondary" | "supporting" | "ambient" | "excluded";

interface TopicSourceRolePolicy {
  weight: number;
  canMint: boolean;
}
```

Default role policies:

- `canonical`: weight `1`, can mint
- `primary`: weight `1`, can mint
- `secondary`: weight `0.8`, can mint
- `supporting`: weight `0.55`, reinforce/merge only
- `ambient`: weight `0.35`, reinforce/merge only
- `excluded`: weight `0`, ignored

### Notes

- By default, all registered projection-source entity types are processed.
- Use `excludeEntityTypes` as the normal blacklist when a brain should omit a source type.
- Entity types declare their default derivation authority via `projectionSourceRole`; the topics plugin maps roles to mint/reinforce behavior instead of knowing about package-specific entity names.
- Brain and instance configs can adapt authority with `excludeEntityTypes`, `sourceRoleOverrides`, and `sourceRolePolicies`.
- Topic entities themselves are never reprocessed as sources.
- Entities with `status: published` and entities without a status field are extractable by default. Brains can opt in additional statuses such as `draft`.
- `reinforceRelevanceThreshold` applies to legacy batch/eval extraction, not automatic ranked selection.
- `maxEntitiesPerBatch` defaults to four; automatic extraction clamps it to four.
- `topicSoftCeilingSourceRatio` defaults to five; the topic cap is `min(24, max(5, ceil(eligibleSources / ratio)))`.
- `extractionVisibility` defaults to `public` and bounds both source reads and derived topic visibility.

## Runtime behavior

When `enableAutoExtraction` is enabled, source create/update/delete events and the shell's startup-content-settled signal enqueue a deduplicated `topics:extract` job. Execution subscriptions also observe imports in the worker process.

Votes are runtime working data in `topics.votes`, keyed by source type and ID, with the source's content hash. Jobs scan sources in pages and keep only keys and hashes; full content is loaded for the sources in each prompt. Jobs remove ineligible/deleted votes, extract stale sources, checkpoint each batch, and enqueue a successor while extraction or selection remains. A title not copied exactly from the listed topics is dropped. A source whose call failed or went unanswered is retried alone; after three counted failures it receives an empty vote until its content changes. Failures count only in a job where the provider answered at least one call, so an outage fails the job instead. Extraction jobs run one at a time: a job woken during a run waits in the queue until that run ends. A durable lease also keeps a job from overlapping an attempt the queue gave up on, and expires after an abandoned attempt. All AI calls receive the job's abort signal.

Selection sums role weight × relevance for each slug. Below the cap, the best qualified challenger enters; at the cap it replaces the weakest topic only with a greater-than-25% lead, and only once every source has been read, so existing topics are not displaced before their votes exist. Description synthesis shares the ten-call job budget and uses up to eight strongest proposals. Retained topics are not rewritten, and new IDs remain visibility-scoped title slugs. A topic made private keeps its ID, so none is made under its name. Old projection ownership is released once per brain without deleting topic content; the topic ATProto projection is unchanged.

There is no manual extract/rebuild tool.

## Studio membership

Studio reads candidates from an index of extracted votes in runtime state. On the first start with existing votes, the web process builds that index in pages. An interrupted upgrade can restart without losing newer worker changes. Discovery jobs add candidates before publishing a vote and retire them after the vote changes. On a retry the extraction job reconciles any interrupted update.

The index contains source references only. Each request checks the current votes, content hashes, prompt, extraction policy, aliases and the reader's access. Counts cover the whole visible collection. Rows are ordered by newest update, then by type and ID, before paging.

From `entities/topics`, run `bun run bench:topics` to time aggregation and SQLite candidate reads separately. It reports the initial index build and seven measured samples after two warm-ups. The benchmark uses synthetic votes and a temporary database. It excludes model calls, entity loading and HTTP latency.

Use `bun run bench:topics --check` on a quiet machine to check the 100,000-vote case. The one-time backfill has a 2,500 ms budget. The median budgets are 60 ms to aggregate one topic, 5 ms to read 100 indexed votes and 1,000 ms to read the other 99,900. Each read verifies how many matching votes came back.

## Topic distribution report

The plugin registers the `topic-distribution` report in `system_analytics`. It takes no params and returns:

- `topics`: each visible topic's `topic` id, `title` and `sources`, sorted by `sources` descending, then title.
- `coverage`: `sourceEntities` (visible sources that extraction reads), `attributed` (those with a fresh vote) and `unattributed` (those pending extraction: no fresh vote yet). A source with a fresh vote that supports no listed topic is attributed.

A visible source counts for a topic when its fresh vote supports the topic's slug at or above `minRelevanceScore`, with merged slugs folded into the topic that absorbed them. A fresh vote is one that extraction itself would use: cast for the source's current content hash, under the current votes prompt, at the current `extractionVisibility`. A source counts at most once per topic and may support several topics. A topic matches by the slug of its title.

Sources are those both visible to the caller and read by extraction: a topic source type, eligible under the rule extraction applies to its own source scan (`isTopicSourceEligible`: within `extractionVisibility`, with an extractable status), and published only for a public caller. A wider caller does not see content outside `extractionVisibility`, or drafts extraction skips, as unattributed. When no topic is visible, the report returns an empty `topics` list and:

- `unextracted`, when extraction reads some of the visible sources: the number it reads, and a hint that topics are not extracted yet (or that automatic extraction is off) and to answer from `system_search`.
- `outsideExtraction`, when sources are visible but extraction reads none of them: the number visible, and a hint that topics are not drawn from this content and to answer from `system_search`.
- nothing else, when no source is visible.

## Shared system tool surface

The topics package does **not** expose its own CRUD or extraction tools.

Use the shared read and mutation tools for direct topic access:

- `system_get` / `system_list` / `system_search` — read topics
- `system_update` / `system_delete` — edit or remove topics
- `system_create` — create a topic manually

## Merge behavior

When `autoMerge` is enabled, embedding distance finds merge candidates within `semanticMergeDistance` and AI synthesis merges a candidate or judges it distinct. Automatic ranked extraction does this once every source is read: a merged topic leaves, its slug becomes an alias whose votes count for the topic it duplicates, and distinct verdicts are remembered.

## Topic entity shape

### Frontmatter / authored fields

```yaml
---
title: Human-AI Collaboration
---
```

The markdown body contains the topic summary/content. Metadata is empty for
new topics; unknown legacy fields on existing entities are stripped on read.

## Implementation notes

- Current topics and leading challenger titles are fed back into per-source vote prompts.
- Extraction does not write topic content; selection alone creates descriptions and deletes replaced topics.

### Dependency boundary follow-up

- `@brains/utils` and `@rizom/brain-ui/internal` (the first-party components) are direct workspace dependencies today.
- Before publishing this package externally, either expose the needed stable APIs through `@brains/plugins` and `@rizom/brain-ui`, or replace them.

## Refactor notes

The package is split by responsibility so `src/index.ts` only wires plugin lifecycle pieces together. Projection, eval, dashboard, presentation, and topic-domain behavior live in package-local modules under `src/lib/`.

## Key files

- `src/index.ts` — plugin registration and package wiring
- `src/lib/constants.ts` — package-local IDs
- `src/lib/ranked-topic-extraction.ts` — bounded extraction jobs and durable checkpoints
- `src/lib/topic-selection.ts` — role-weighted tally and replacement policy
- `src/lib/topic-source-policy.ts` — shared source eligibility and role policy
- `src/lib/topic-source-pages.ts` — paged source reads shared by extraction and the report
- `src/lib/topic-source-counts.ts` — per-topic source counts from fresh votes
- `src/reports/topic-distribution.ts` — the `topic-distribution` analytics report
- `src/schemas/votes.ts` — persisted votes and validated AI responses
- `src/lib/topic-presenter.ts` — shared topic presentation/projection helpers
- `src/lib/dashboard-widget.ts` — dashboard widget registration
- `src/lib/eval-handlers.ts` — eval harness handlers
- `src/lib/topic-extractor.ts` — single-entity extraction
- `src/lib/topic-batch-extractor.ts` — token-budget-aware batch extraction
- `src/lib/topic-merge-synthesizer.ts` — AI merge/distinct verdicts and synthesis
- `src/lib/topic-service.ts` — topic CRUD + merge helpers

## Validation

```bash
cd entities/topics
bun test
bun run typecheck
```

For evals:

```bash
cd entities/topics
bun run eval
```
