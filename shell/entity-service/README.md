# @brains/entity-service

Entity persistence, markdown serialization, embeddings, and search for Brain applications.

## Overview

`@brains/entity-service` provides a typed entity registry plus CRUD operations backed by SQLite/libSQL. Entities are stored as markdown with frontmatter-derived metadata, while embeddings are generated asynchronously and stored in a separate embedding database.

## Features

- Typed entity registration with Zod schemas and markdown adapters
- Entity CRUD with immediate persistence
- Async embedding job enqueueing through `@brains/job-queue`
- Vector + FTS5 keyword search
- Metadata filtering, published filtering, pagination, and multi-field sorting;
  ties on the requested sort list by entity id, so pages never overlap or skip
- Search results and nearest-neighbor reads with equal scores or distances list
  by id, then type
- Markdown/frontmatter serialization helpers
- Optional structural event bus for entity lifecycle notifications
- Separate entity and embedding databases

## Search benchmark

Run `bun run bench:search` in `shell/entity-service` before and after a search
change on the same machine. Compare `medianMs` by mode and size. The command
prints one JSON record per case, including all seven timed samples after two
warmups. It checks the top ten matches and fails on unexpected results.

Each case uses fresh temporary databases at 1,000, 10,000, 100,000 or 200,000 entries.
One in 100 entries matches the phrase. Hybrid search uses synthetic
1,536-dimensional vectors and a local query embedder. Timings include the
entity service read and result conversion. Database setup, provider latency
and HTTP are outside the measurement. Allow about 2 GB of temporary disk space.

On a quiet benchmark machine, `bun run bench:search --check` enforces median
budgets of 35 ms for lexical search and 1,200 ms for hybrid search at 200,000
entries. Both modes check the order of all ten results. Hybrid search still
compares the query against every eligible vector, so the time grows with the
number of visible entries and the dimension of the embeddings.

## Basic usage

```typescript
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { Logger } from "@brains/utils";

const logger = Logger.getInstance();
const registry = EntityRegistry.createFresh(logger);

registry.registerEntityType("note", noteSchema, noteAdapter, {
  weight: 1.2,
  embeddable: true,
});

const entityService = EntityService.createFresh({
  embeddingService,
  entityRegistry: registry,
  logger,
  jobQueueService,
  dbConfig: { url: "file:./entities.db" },
  embeddingDbConfig: { url: "file:./embeddings.db" },
  // Optional. Structural contract; does not require importing a concrete message bus here.
  messageBus: eventBus,
});

await entityService.initialize();

const { entityId, jobId } = await entityService.createEntity({
  entity: {
    entityType: "note",
    content: "---\ntitle: My Note\n---\n\nNote content...",
    metadata: { title: "My Note", tags: ["important"] },
  },
});

const note = await entityService.getEntity({
  entityType: "note",
  id: entityId,
});

const results = await entityService.search({
  query: "important notes about AI",
  options: {
    types: ["note"],
    limit: 10,
  },
});

if (note) {
  await entityService.updateEntity({
    entity: {
      ...note,
      content: "Updated content",
    },
  });
}

await entityService.deleteEntity({ entityType: "note", id: entityId });
```

## Hierarchy queries (internal client)

`queryEntityHierarchy()` is available on the existing entity-service client used by
Studio. It projects stored identity, not filesystem placement or composition order:

```typescript
const page = await entityService.queryEntityHierarchy({
  entityType: "book-section",
  prefix: ["book-1"], // null or omitted for the collection root
  visibilityScope: "shared",
  limit: 40,
  offset: 0,
});
// page.folders: [{ path, name, descendantCount }]
// page.entities: [{ entity, path }] — direct children only
// page.totalEntities and page.offset describe the direct-entry page.
```

Visibility defaults to public and is applied before deriving folders and counts.
Optional `filter` supports literal content search, metadata equality and exact visibility
(intersected with the caller scope). Folders are complete and ordered by their segment's
UTF-8 bytes; only direct entries page. Entries default to ID order; `sortFields` uses the
ordinary list sorting rules with an ID tie-breaker.

Set `includeDescendants: true` for a paged recursive result beneath the same prefix.
This mode returns no folder summaries; `totalEntities` counts all matching descendants
before pagination. A null prefix searches the whole collection. Visibility and filters
still apply before counting or returning entries. The default remains immediate children.

The entry limit defaults to 50 and accepts 1–100. More than 1,000 visible matching immediate
folders rejects the query rather than returning an incomplete folder list. Folder grouping
and entry paging run in SQLite. Nested prefixes use the existing ID index, with literal,
case-sensitive bounds supplied by the entity-path codec. No schema migration is needed.

Existing empty or path-like ID segments remain addressable through structured prefixes;
components containing the identity separator are rejected. New-path authoring still uses
the stricter `entityIdPathSchema`. Derived paths are returned outside entity data: neither
stored IDs nor metadata are modified. Filesystem placement remains directory-sync's job.

## Cross-entity persistence validation

`registerPersistValidator` composes validators in registration order rather than replacing the entity owner's constraint. Ordinary create/update paths and projection upserts run them after schema validation and source projection, before persistence. Projection upserts restore adapter-owned fields for validation while retaining the full stored source and row identity. They validate inside the admitted rule transaction: a refusal rolls back all entities, ownership claims, export intents and memo changes in that result. Completed rule reports remain idempotent. Validators may perform read-only lookups but must not mutate entities or trigger external effects. Validation failures retain their original field issues in an `EntityValidationError` with `phase: "persist"`; schema failures retain `phase: "schema"`. Consumers can distinguish a valid document refused by current policy from structurally invalid source. Directory-sync leaves policy-refused files in place for retry instead of quarantining them.

A registered type may also carry its own `actionPolicy` in `EntityTypeConfig`. That is the type's floor: each action uses the stricter of the wildcard default and the type's minimum, with `never` forbidding every caller. This keeps an admin-only type protected without its bundle's rule while preserving stricter instance restrictions. An explicit entry for the type still overrides the result, action by action.

Most schema-invalid stored entities cannot be reconstructed. A control-document adapter can deliberately provide repairable reads instead: Studio retains malformed `grouping-definitions` source for explicit repair, omits invalid sections from the active set and reports their issues. Lookup or publication failures propagate rather than silently admitting stale policy.

Studio uses this boundary for its admin-authored `grouping-definitions` singleton. Labels, contributing types, independent cardinality and optional exact lists share one source. Changes affect the next write, including tool and import writes, without weakening owner schemas or rewriting previously stored content. Reads and startup reprojection retain stray memberships.

## Entity-type classification

Registration accepts plugin-owned `classification: "content" | "system"`, validated before registration and defaulting to `content`. This describes semantic ownership, independently of permissions, embedding/search settings and projection-source policy; it is not per-entity frontmatter or instance configuration. Registration snapshots this value. Public entity packages declare it through `defineEntity`.

`isGroupingContributor(adapter, config)` is the shared eligibility rule: only content types with frontmatter adapters, excluding singletons and binary assets, may participate. Registry validation rejects ineligible contributors atomically; Studio uses the same rule for fields, descriptors and exclusion choices. A changed classification does not rewrite authored source or timestamps; normal grouping reprojection updates only derived membership state.

## Grouping queries (internal client)

A grouping is a declared dimension — Clients, Projects — resolved from one
frontmatter field across a listed set of entity types. Callers never supply a
field name or selector. Without a document source, `registerGrouping({ key,
label, field, types })` records a static declaration; grouping reads resolve it
by key. Once a source is installed, further static registrations are rejected.
Studio rejects competing static declarations before installing its document owner.

A declaration may also carry `multiple` (whether a record may hold several
values) and `values` (the values a closed grouping allows; absent, the grouping
is open). The registry only carries them, for a reader that chooses a value on
a record's behalf; whoever declares the grouping enforces them. Studio
publishes both from its definitions.

## Types that must belong to a grouping

A type registered with `requiresGroupingMembership: true` is held to it on
every create and update: where at least one grouping applies to the type, a
record whose file states a value in none of them is refused with a
`phase: "persist"` validation error that names the groupings. A brain with no
grouping for the type asks nothing more. The placeholder of a generation,
queued or failed (`status: generating` or `failed`), is exempt. A generation
of such a type that states no membership is placed by the runtime: the brain
chooses one grouping and one value, from `values` for a closed grouping or the
values in use for an open one, read at the run's own visibility.

## Types that start narrower than public

A record created with no visibility is stored at its type's
`defaultVisibility`, and `public` when the type names none. The same answer,
`startingVisibility`, is what Studio's form, the drive, `system_create` and the
importer start from. A document leaves `visibility` out for a public record,
except one of a type that starts narrower: there absence means the narrower
level, so a public record states it. Rows such a type stored before it had a
default are brought to that form at startup, at the visibility they have.

## Types with one visibility

A type registered with `fixedVisibility: <visibility>` stores every record at
that visibility: a create or update at any other is refused with a
`phase: "persist"` validation error, which sync retries rather than
quarantines. Studio offers no visibility choice for such a type and creates its
records at it; a shareable type that is always `restricted` can still be kept
for a group. A record stored at another visibility before its type was
pinned is moved to the fixed one at startup by `applyFixedVisibility`, through
an ordinary update, before the initial import; one it cannot move is logged
and keeps refusing saves. The brain character is always `public`, as the brain's public
identity; the grouping definitions are always `shared`. Skills are not pinned:
a skill takes the visibility of the content it was built from.

## Failed generation retention

A private database field records the revision of a newly allocated generation
placeholder. Only a generation failure against that revision starts the 30-day
clock. An ordinary edit or rename clears the evidence. Imported Markdown and
rows predating this policy have none, even if their status is `failed`.

A placeholder that stands for what a person gave, a file or a link's address,
is recorded the same way but never expires. A placeholder of either kind that
has waited an hour without a job is marked `failed` with the reason.

An ordinary write that puts text in an entry that held none takes it over: its
generation status and error go, and it becomes a `draft`, or gets the status
its type starts with. Where that status would publish it, as on a public note,
it stays `failed` until it is saved for fewer readers. Search finds an entry
marked `failed` unless it is still the brain's own placeholder.

Hourly serving maintenance checks up to 50 candidates. Active jobs and saved
chat references are checked separately. The ordinary delete transaction
rechecks the failure, revision, age, sharing, freeze policy and references
across visibility levels. Automatic expiry never cascades to dependents.

## Generations that change their sources

`supersedesSources: [<type>, …]` retains originals under their update policy.
Unchanged sources are marked `superseded: true` after the result is saved.
Their optional `supersededBy` address names the result as `type/id` when its
visibility allows. Search omits superseded entries by default; request
`includeHistory` for superseded and frozen entries. Lists include history unless filtered with
`currentOnly: true`.

A type registered with `consumesSources: [<type>, …]` uses up the sources of
those types that its generation is written from. Once the generated entity is
saved, the runtime deletes them as the run, under the source type's delete
policy. A source it could not delete fails the job, which keeps what it wrote
and names the source. `system_generate` refuses a source of any other type for
such a type, and says in its confirmation what will be removed.

`validateGroupings(next)` preflights a complete replacement set without changing
active schemas. `replaceGroupings(next)` publishes that set and its schema
extensions atomically after validation; failure leaves the old set intact.
Grouping-owned extensions are separate from permanent plugin extensions, so
removing a grouping removes only fields it introduced. Owner and plugin fields,
including their refinements, remain. Both methods are available through the
plugin context's `entities` namespace. Replacement is registry-only: it does not
rewrite content or start database work. It records added type/field pairs in
process-local memory; `{ reprojectExisting: true }` also invalidates retained
pairs when an observer may have missed intermediate changes.

A document owner can install one `registerGroupingSource({ entityType,
ensureCurrent })` callback through the same namespace. Ordinary create/update
validation, projection upsert preparation, entity detail reads, grouping queries
and startup reprojection await it before consulting grouping contracts. The
source's own entity reads skip refresh to avoid recursion. Studio's
type/schema and grouping-route entry points also request refresh. Lookup failures
propagate rather than admit writes under stale policy. Ordinary writes also
capture an in-memory publication revision before preparation and refresh/check
it inside their existing write transaction. A changed definition rejects stale
preparation with an actionable persist-validation issue, including no-op updates;
the caller can retry with current rules. This prevents a delayed old-schema write
from committing unindexed membership after the new definition's scan finishes.

The callback may replace in-memory declarations, but must not mutate persistence
or start reprojection: projection upserts invoke it inside a transaction.
After an ordinary source-document mutation commits, the service refreshes again
and awaits the pending bounded scan. Projection reconciliation does this outside
the projection transaction. A failed scan does not undo or misreport a successful
save: it leaves reads unready and logs the failure for retry.

Readiness and pending work are **ephemeral, per-process state**: no new tables,
durable jobs, checkpoints or completion records. `ensureGroupingsReady()` starts
or joins a local scan and lets Studio return `503 groupings_initializing` while
it runs. Direct service grouping queries await the pass. Concurrent requests
share a pass; additions observed during it are drained before readiness, with a
four-pass budget under repeated definition changes. Restart always rescans source.
Only a source-enabled service schedules these runtime scans; static declarations
retain the explicit startup lifecycle.

`queryGroupingCatalog` returns each distinct value with the number of entities
the caller may read. `queryGroupingMembers` returns one mixed-type page for a
single value, with optional type, content-search and sort filters. Both
intersect the caller's admitted types with the declaration's own, so neither
side can widen the other, and both apply the caller's visibility scope. A value
no readable entity carries does not appear, and a restricted member reveals
nothing through counts, ordering or errors.

Values match exactly as stored: no slugging, case folding or normalisation.
The catalog orders values case-insensitively so related spellings read together,
with the stored bytes breaking ties. Missing, empty or non-array fields mean no
membership rather than a query error, and non-string elements are ignored.

Membership is a projection of authored frontmatter, never an independent store.
Ordinary writes maintain it. `reprojectRegisteredGroupings()` bootstraps rows
whose stored content already carries membership, in keyset pages, writing only
metadata: it leaves `updated`, source Markdown, identities and file paths alone
and emits no events or export intents. Each page prepares at most 200 updates
before taking the writer lock and commits them in one transaction, checking
each row's revision and source again inside it. Conflicts retry independently
against fresh rows with the same four-attempt budget; deleted rows are never
recreated. A failed page rolls back, and unchanged pages perform no writes. Each registered field is validated
against its own schema entry, so frontmatter the entity owner rejects elsewhere
in the document never removes an entity from its collections; a field whose own
value is invalid is left unprojected and unrepaired. Every serving start runs
the bounded pass, including when declarations are unchanged: register-only
writers with grouping disabled and changes to runtime field validators can
otherwise leave a previously completed projection stale. No declaration-only
completion cache or grouping-state migration is included.

## Conditional writes and recovery (internal runtime)

`getEntityWriteSnapshot()` reads the raw entity and its opaque revision together, using
an explicit visibility scope (public-only when omitted). Authorized runtime callers can
pass that revision to `updateEntity()`:

```typescript
const snapshot = await entityService.getEntityWriteSnapshot({
  entityType: "note",
  id: entityId,
  visibilityScope: "public",
});
if (snapshot) {
  await entityService.updateEntity({
    entity: { ...snapshot.entity, content: "Generated replacement" },
    options: {
      conditionalWrite: { expectedRevision: snapshot.revision },
    },
  });
}
```

For `createEntity()`, use an explicit ID and `expectedRevision: null`; conditional creates
cannot deduplicate IDs. A failed precondition throws `EntityWriteConflictError`. The
revision is derived from the stored row's content hash, metadata, and visibility, so any
writer's change is detected, including direct SQL, with no version table or triggers. An
identical state after a revert or recreate is the same revision: it is the state that was
authorized for replacement.

A conditional mutation commits the entity, FTS changes, and projection/export journals in
one SQLite transaction. Nothing records completion: a retry after acknowledgement loss
meets the changed revision and fails with `EntityWriteConflictError`, so a committed write
is never repeated or overwritten. Concurrent attempts can still both call an external
provider before either commits.

Create/update options also accept a runtime `signal`. Cancellation is checked before
validation and immediately before the entity write, including after awaited validation
or asset preparation. Once the write starts, the entity and its journals settle atomically;
late cancellation does not undo a committed entity. Search options accept a runtime
signal for query embedding and result-consumption checkpoints. Signals are not persisted.

Runtime callers may also supply `beforeWrite(entity)`, an asynchronous guard receiving the
final serialized fields after entity/persist validation and immediately before SQL mutation.
A thrown error rolls back the transaction, including projection/export state.
The guard must not mutate entities or perform nested writes. It is not called for no-op
skips. Durable generation uses it to recheck current authority and reject
validator-derived visibility/publication escalation. The hook is runtime-only; it does not
make auth-account changes atomic with the separate entity database.

These primitives do **not** grant authority: runtime callers must enforce current actor,
entity-action, visibility, and operation-access policy. Event publication and embedding
enqueue happen after the transaction and are not guaranteed to replay following
acknowledgement loss.

Revisions are derived from stored rows, so no table, migration, or trigger is added and no
revision data enters Markdown.

## Entity model

All entities extend `BaseEntity`:

```typescript
interface BaseEntity<TMetadata = Record<string, unknown>> {
  id: string;
  entityType: string;
  content: string;
  created: string; // ISO datetime
  updated: string; // ISO datetime
  metadata: TMetadata;
  contentHash: string;
}
```

Creation inputs omit system-managed fields such as `id`, timestamps, and `contentHash`; the service fills them in and computes hashes from serialized markdown.

## Entity registry

```typescript
import { EntityRegistry } from "@brains/entity-service";
import { Logger } from "@brains/utils";

const registry = EntityRegistry.createFresh(Logger.getInstance());

registry.registerEntityType("task", taskSchema, taskAdapter, {
  weight: 0.8,
  embeddable: true,
});

const types = registry.getAllEntityTypes();
const task = registry.validateEntity("task", taskData);
const adapter = registry.getAdapter("task");
```

## Entity adapters

Adapters define how an entity type is serialized to markdown and parsed back from markdown.

```typescript
interface EntityAdapter<
  TEntity extends BaseEntity,
  TMetadata = Record<string, unknown>,
> {
  entityType: string;
  schema: z.ZodSchema<TEntity>;
  toMarkdown(entity: TEntity): string;
  fromMarkdown(markdown: string): Partial<TEntity>;
  extractMetadata(entity: TEntity): TMetadata;
  parseFrontMatter<TFrontmatter>(
    markdown: string,
    schema: z.ZodSchema<TFrontmatter>,
  ): TFrontmatter;
  generateFrontMatter(entity: TEntity): string;
  getBodyTemplate(): string;
}
```

Use `BaseEntityAdapter` for common frontmatter/body behavior.

## Search

```typescript
const results = await entityService.search({
  query: "machine learning concepts",
  options: {
    types: ["note", "article"],
    excludeTypes: ["image"],
    limit: 20,
    offset: 0,
    weight: { article: 1.5, note: 1.0 },
  },
});
```

Search combines vector similarity with an FTS5 keyword boost. Entity type weights are applied inside the SQL score expression.

## Event bus contract

Entity lifecycle events are optional. To avoid coupling this package to a concrete messaging implementation, pass any object that satisfies `EntityEventBus`:

```typescript
interface EntityEventBus {
  send(
    type: string,
    payload: Record<string, unknown>,
    sender: string,
    target?: string,
    metadata?: Record<string, unknown>,
    broadcast?: boolean,
  ): Promise<unknown>;
}
```

Emitted events include:

- `entity:created`
- `entity:updated`
- `entity:deleted`
- `entity:embedding:ready`

## Database schema

### Entities database

```sql
CREATE TABLE entities (
  id TEXT NOT NULL,
  entityType TEXT NOT NULL,
  content TEXT NOT NULL,
  contentHash TEXT NOT NULL,
  metadata TEXT NOT NULL DEFAULT '{}',
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (id, entityType)
);
```

The service also ensures an `entity_fts` FTS5 table for keyword search.

### Embedding database

```sql
CREATE TABLE embeddings (
  entity_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  embedding F32_BLOB(<provider dimensions>) NOT NULL,
  content_hash TEXT NOT NULL,
  PRIMARY KEY (entity_id, entity_type)
);
```

The embedding database is attached to the entity database as `emb` for search queries.

## Frontmatter utilities

```typescript
import {
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
} from "@brains/entity-service";

const parsed = parseMarkdownWithFrontmatter(markdown, frontmatterSchema);
const markdown = generateMarkdownWithFrontmatter("Body", {
  title: "Example",
});
```

## Validation

From this package directory:

```bash
bun run lint
bun run typecheck
bun test
```

## Key exports

- `EntityService`
- `EntityRegistry`
- `BaseEntityAdapter`
- `FallbackEntityAdapter`
- `EmbeddingJobHandler`
- `SingletonEntityService`
- `BaseEntity`, `EntityAdapter`, `SearchOptions`, `ListOptions`, `EntityEventBus`
- `parseMarkdownWithFrontmatter`, `generateMarkdownWithFrontmatter`, `generateFrontmatter`
- Entity and embedding database helpers

## License

AGPL-3.0-only
