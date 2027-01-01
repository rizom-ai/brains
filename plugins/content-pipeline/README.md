# @brains/content-pipeline

Manages entity publishing queues, scheduling, and generation.

## Features

- **Durable Queue Management**: Add, remove, reorder, and recover publication intent across restarts
- **Cron Scheduling**: Schedule publishing at specific times per entity type
- **Supervised Cycles**: Skip overlapping firings and drain active work during shutdown
- **Generation Scheduling**: Trigger automatic draft creation on schedule
- **Failure Recovery**: Track failed publications and let operators explicitly retry them
- **Provider Registry**: Register custom publish providers per entity type
- **Optional Studio Workspace**: Expose queue controls and confirmed direct publishing when `@brains/studio` is installed
- **Dashboard Digest**: Report compact, read-only pipeline health when `@brains/dashboard` is installed

## Composition

Content-pipeline is a declarative service. The canonical brain composes it as
the `content-pipeline` capability, under the plugin id `content-pipeline`; a
brain configures it in `brain.yaml` under `plugins.content-pipeline`:

```yaml
plugins:
  content-pipeline:
    entitySchedules:
      social-post: "0 9 * * 1-5" # Weekdays at 9am
    generationSchedules:
      newsletter: "0 8 * * 5" # Fridays at 8am
```

The package default-exports the definition; `createContentPipelinePackage({ onSetup })`
hands a test the services it builds.

Schedules use standard five-field cron syntax (`minute hour day month weekday`);
seconds fields are not supported.

## Operator surfaces

When Studio and content-pipeline are both installed, Studio automatically adds an
**Operations → Publishing** workspace. Operators can reorder or remove queued
items, retry failures, open source entities, and publish the current saved
version after an explicit confirmation. Studio remains unchanged when the pipeline
is absent.

The Dashboard widget is read-only. It shows queued, generating, awaiting-review,
and published totals, plus current failures. An **Open in Studio** action appears
only when Studio registration succeeded.

Queue membership is durable entity lifecycle state. Queue ordering, enqueue
metadata and any chosen publish time live in the namespaced runtime-state store,
so reordering does not rewrite Markdown or create Git noise. An entry moved to
`queued` by any other route while the brain runs (an edit, a form, its file, a
generation filling its placeholder) gets its record then and publishes in turn.
An entry with no record cannot be told from one whose record was lost, as
after a rebuild from the content repo, so it appears in **Failed** instead of
publishing, and **Retry** queues it again. That includes a new entry that
arrives already `queued`, such as a new file with `status: queued`.

A publish is `sent`, `not-sent` or `unconfirmed` (`publish-attempt-machine.ts`). It is unconfirmed when its provider threw anything but a `PublishNotSentError`, or when the brain stopped before the provider answered. The attempt then stays on record, whatever the entry's status is changed to, and the entry says `unconfirmed`. No queue, retry or publish sends it. `send-again` does, after a person confirmed that it may go out twice. It asks the provider first where that has `findPublished`. A second send that fails or is cut short leaves the entry as unconfirmed as it was.

On a local restore, the CLI records a hold for each queued entity, stored schedule and interrupted attempt in the private copy. Reconciliation excludes held entries from scheduling, even when a file import brings a queued status back. A saved provider answer is settled without a send. An unconfirmed queued publication appears in **May have gone out** for review: check the provider before using **Send again…**. One of a type that publishes inside the brain, or has no `unconfirmed` status, appears in **Failed**. A fresh queue or scheduling decision releases only that entry. Ordinary restarts do not create holds.

## Tools

The agent works Publishing as Studio's buttons do, through the same declared
actions:

- `content-pipeline_list` reads the pipeline: drafts, the queue in order, generation
  under way, failures, what may have gone out and what was published, for the types the caller may publish.
- `content-pipeline_act` runs `queue`, `remove`, `retry`, `reorder`, `schedule`,
  `unschedule`, `publish` and `send-again` on entries named by `{ entityType, entityId }`. The shell
  holds `queue`, `remove`, `retry` and `publish` to the entry's status; `publish` and
  `send-again` ask first, and an entry edited since the approval is skipped.

Generated publish assets are reconciled automatically during publishing and are not exposed as an agent/MCP tool.

## Messages

- `publish:register` - Register a publish provider
- `generate:execute` - Trigger draft generation
