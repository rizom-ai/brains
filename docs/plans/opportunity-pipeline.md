# Plan: Opportunity pipeline

## Status

Proposed. Replaces the August 2026 priority-engine plan. The unmerged
`feat/opportunity-priority-engine` branch (last touched 2026-08-04, thousands of
commits behind main) is dropped; work starts fresh from main.

## Goal

One record per opportunity — grant, fellowship, programme, call, competition, client,
partnership, investment — and the pipeline as a view over those records instead of a
hand-maintained note. "What is due, what are we waiting on, what did we pass on and
why" become queries, not rereads.

## What exists today (fact-check)

- No `opportunity` entity exists on main.
- Pipelines live in long restricted notes: `grants-pipeline` (yeehaa brain),
  `bv-funding-pipeline` and the sales pipeline (team brain),
  `foundation-funding-pipeline` (board brain). Stage is the heading a row sits under,
  deadlines are inline prose, and dead ends and sweep logs share the note with live
  items. Separate application notes repeat the pipeline rows.
- The pipelines were split by applicant on 2026-11-20: B.V. on the team brain,
  Foundation on the board brain, individual opportunities on the yeehaa brain.
- Patterns to copy: `entities/wishlist` (enum status, `ListWidget`) and
  `entities/agent-discovery` (status lifecycle, `BaseEntityDataSource`, list/detail
  templates).

## `opportunity` entity

```ts
const opportunityKindSchema = z.enum([
  "grant",
  "fellowship",
  "programme",
  "call",
  "competition",
  "client",
  "partnership",
  "investment",
  "employment",
  "other",
]);

const opportunityStageSchema = z.enum([
  "watch", // seen, not decided
  "in", // decided to pursue
  "drafting", // application or proposal in progress
  "submitted", // waiting for an answer
  "won",
  "lost",
  "passed", // decided against, or missed; reason required
]);

const opportunityFrontmatterSchema = z.object({
  title: z.string(),
  kind: opportunityKindSchema,
  stage: opportunityStageSchema,
  applicant: z.string(), // who applies or receives; brain config sets the default
  organization: z.string().optional(),
  url: z.string().url().optional(),
  amount: z.string().optional(), // as written: "€50k", "6–12 months living expenses"
  deadline: z.string().optional(), // ISO date
  decisionBy: z.string().optional(), // ISO date
  submittedAt: z.string().optional(), // ISO date
  passedReason: z.string().optional(),
  nextStep: z.string().optional(),
  applications: z.array(entityRefSchema).default([]), // notes holding drafts and submissions
  sources: z.array(entityRefSchema).default([]), // where it came from
});
```

Refinements: `passed` requires `passedReason`; `submitted` requires `submittedAt`.
Every record is `restricted`. The markdown body holds the fit reasoning and history.
Only `won` counts as a yes; `submitted` never does.

`applicant` is a free string, not an organization-specific enum. Each brain configures
its default (for example `personal`, `bv`, `foundation`), so the entity serves any
brain.

```yaml
plugins:
  opportunity:
    defaultApplicant: bv
```

## Views

- **Due** — `watch | in | drafting` with a deadline within 30 days, soonest first.
- **Waiting** — `submitted`, ordered by `decisionBy`; overdue decisions flagged.
- **Pipeline** — open records grouped by stage, filterable by applicant and kind.
- **Passed** — title, organization, reason. The lookup intake runs before creating a
  record.

Each view is a `DataSource` plus template, reachable from chat and from a Studio list.

## Write authority

- The model may create `watch` records and fill factual fields: `organization`, `url`,
  `amount`, `deadline`, `decisionBy`, `sources`.
- Every other stage change is a human decision, confirmation-gated.
- The model never sets `won`, `lost`, or `passed` on its own.

## Phased delivery (thin vertical slices, TDD)

1. **Entity and views on the yeehaa brain.** `entities/opportunity`
   (`@brains/opportunity`) with schema, adapter, refinements, the four views, and a
   Studio list. Compose it on the yeehaa brain, migrate `grants-pipeline` into
   records, and reduce the note to its strategy text (the two pitch lanes). Use it for
   a week. _Tests:_ refinement cases, markdown round-trip, view filters and ordering,
   the 30-day boundary.
2. **Team and board brains.** Compose on both; migrate `bv-funding-pipeline`, the sales
   pipeline (as `client` and `partnership` records), and `foundation-funding-pipeline`.
   Each migration is verified by counting the note's named items against the records
   created.
3. **Sweep intake.** Saved-post and research sweeps look up existing records,
   including `passed`, before creating; a match is updated or linked, never duplicated.
   The separate dead-ends log goes away.
4. **Email intake.** [lead-management.md](./lead-management.md): qualifying mail items
   become or attach to `watch` records.
5. **Combined view across brains.** Records shared through cross-brain pointers. Gated
   on per-note sharing, because there is no board↔team trust until that lands.
6. **Later, on demand.** Reminders for stale records and scoring.

## Decisions

1. One entity package; no service plugin until intake (phase 3).
2. Stages follow the application lifecycle, not a priority bucket.
3. No scoring in phases 1–5.
4. A record lives on the applicant's brain; moving it means changing `applicant` and
   moving the record.
5. The sales pipeline uses the same entity (`client`, `partnership`), not a second one.
6. The old branch is dropped.

## What this is not

Not a CRM (no contact history), not a task manager (`nextStep` is one line), and not a
selector: it never chooses what to pursue.

## Related plans

- [lead-management.md](./lead-management.md) — email intake into `watch` records.
