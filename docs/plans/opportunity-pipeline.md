# Plan: Opportunity pipeline

## Status

In progress. Phases 1–3 are done (2026-12-10). The `@brains/opportunity` entity (A58)
runs on the board (`foundation`), team (`bv`) and yeehaa (`personal`) brains from
0.2.0-alpha.946. Migrated: 31 records from `foundation-funding-pipeline`, 79 from
`bv-funding-pipeline` and the sales pipeline, 48 from `grants-pipeline`. The board
note was cut to its intro; the three larger notes open with a pointer to the records
and keep their rows as a frozen record of the pipeline when it moved. Sweeps now look
up and update records and keep no separate dead-ends log. Phase 4's column board
(#1388) ran on all three brains from 0.2.0-alpha.981 (2026-12-12); the agenda that
replaces it (4a, #1414) runs on all three from 0.2.0-alpha.983, and 4b, the brain-prepared go/pass suggestions and pass themes (#1419), from 0.2.0-alpha.986 (2026-12-12). Phase 5's first part, hardening email triage
([lead-management.md](./lead-management.md), Part A), is built and waits on the first
real mailbox.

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

const opportunityStatusSchema = z.enum([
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
  status: opportunityStatusSchema,
  applicant: z.string(), // who applies or receives; brain config sets the default
  organization: z.string().optional(),
  url: z.string().url().optional(),
  amount: z.string().optional(), // as written: "€50k", "6–12 months living expenses"
  deadline: calendarDate.optional(), // YYYY-MM-DD; an unquoted YAML date reads as the same day
  decisionBy: calendarDate.optional(),
  submittedAt: calendarDate.optional(),
  passedReason: z.string().optional(),
  nextStep: z.string().optional(),
  applications: z.array(entryAddress).default([]), // entries holding drafts and submissions
  sources: z.array(entryAddress).default([]), // where it came from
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

- **Due** — Dashboard widget `opportunities-due`: `watch | in | drafting` with a
  deadline within 30 days, a missed deadline first and flagged, then soonest first.
- **Waiting** — Dashboard widget `opportunities-waiting`: `submitted`, earliest
  `decisionBy` first, an overdue decision flagged, undated last.
- **Pipeline** — `system_list` of `opportunity`, filtered by `status`. The field is
  named `status` so the shared list filter works on it unchanged.
- **Agenda** — a Studio workspace under Home that answers "what do I act on" in the
  order of acting, replacing the column board (a second kanban gave no overview).
  Mockup: [opportunity-agenda-mockup.html](./opportunity-agenda-mockup.html).
  - _Act now_: open records whose deadline is missed or within 14 days, and submitted
    records whose decision date has passed; each led by its next step, with one action.
  - _Next steps_: every `in` and `drafting` record shown as its `nextStep`, soonest
    deadline first, then largest amount; Done… asks for the next one.
  - _Decide_: `watch` records, newest first, with Go for it and Pass…; Start triage
    walks them one at a time. Email leads arrive here.
  - _Waiting on others_: `submitted`, earliest decision first; one without a decision
    date is flagged to chase, with Set date….
  - _Overview_: how far records get (counts per status, lost and passed), what is in
    play (amounts per stage where the amount reads as a sum, and how many records lack
    an amount or a deadline), and why records were passed.
  - A lens narrows everything to a group of kinds: investments; grants and calls
    (grant, call, fellowship, programme, competition); partners and clients.
  - Moves keep the record rules: Submitted asks for the date sent, Pass for the reason.
- **Passed** — the type's instructions make the agent search `opportunity`, passed
  records included, before creating one; a title already held returns that record.

The widgets are admin-only, because every record is restricted. In chat the
instructions tell the agent how to answer "what is due" and "what are we waiting on"
from the list.

A create request must carry a body: create routes run only for content or a prompt,
and only they apply the default applicant, the `watch` default and the duplicate check.

## Write authority

- The model may create `watch` records and fill factual fields: `organization`, `url`,
  `amount`, `deadline`, `decisionBy`, `sources`.
- Every other status change is a human decision, confirmation-gated.
- The model never sets `won`, `lost`, or `passed` on its own.

## Phased delivery (thin vertical slices, TDD)

1. **Entity and views on the board brain.** `entities/opportunity`
   (`@brains/opportunity`, capability A58) with schema, refinements, create route, and
   the two widgets. Compose it on the board brain (`defaultApplicant: foundation`),
   migrate `foundation-funding-pipeline` into records, and reduce the note to what is
   not an opportunity. _Tests:_ refinement cases, create route, view ordering, the
   30-day boundary, widgets at admin visibility.
2. **Team and yeehaa brains.** Compose on both (`bv` and `personal`); migrate
   `bv-funding-pipeline`, the sales pipeline (as `client` and `partnership` records),
   and `grants-pipeline`. Each migration is verified by counting the note's named
   items against the records created.
3. **Sweep intake.** Saved-post and research sweeps look up existing records,
   including `passed`, before creating; a match is updated or linked, never duplicated.
   The separate dead-ends log goes away.
4. **Agenda.** The column board shipped first (#1388, alpha.981) and is replaced.
   - _4a, the agenda:_ the service plugin is renamed `plugins/opportunity-agenda`
     (`@brains/opportunity-agenda`) and registers the agenda workspace (see Views) in
     place of the board, composed wherever the entity is. Pass offers free text plus
     the most recent reasons. _Tests:_ section membership and order per status and date,
     the lens groups, the overview counts and sums, Done… and Set date… writes, the
     triage walk, Submitted and Pass refusing without their value, admin-only.
   - _4b, prepared decisions:_ for each `watch` record the brain prepares a suggested
     call (go or pass) with a one-line reason, stored on the record and refreshed only
     when the record changes; Decide and the triage walk show it, and pass reasons are
     grouped into themes for the overview and the Pass picker. The model never sets a
     status. _Tests:_ preparation runs on create and update only, never on view; a
     failed preparation leaves the record usable; status untouched.
5. **Email intake.** [lead-management.md](./lead-management.md): first email triage holds
   up on a real mailbox (Part A), then qualifying mail items become or attach to `watch`
   records (Part B), which land in the agenda's Decide section.
6. **Combined view across brains.** Records shared through cross-brain pointers. Gated
   on per-note sharing, because there is no board↔team trust until that lands.
7. **Later, on demand.** Reminders for stale records and scoring.

## Decisions

1. One entity package; no service plugin until intake (phase 3).
2. Status follows the application lifecycle, not a priority bucket.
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
