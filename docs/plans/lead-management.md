# Plan: Lead management — email intake into the opportunity pipeline

## Status

**Proposed, gated on the shipped
[`@brains/email-workflows`](../../plugins/email-workflows/README.md) and on the
`opportunity` entity from [opportunity-pipeline.md](./opportunity-pipeline.md)
(phase 1).** This is that plan's phase 4. A lead is not a separate entity: it is an
`opportunity` with status `watch` whose sources include mail items. This plugin
consumes only durable mail items; it never answers raw `email:inbound`, owns no
mailbox cursor, and cannot block later mail.

## Goal

Turn qualifying derived mail items into `watch` opportunities that consolidate
multiple emails about the same opportunity, remain correctable by an operator, and move
on through the pipeline by confirmation-gated status changes on the same record — never
by copying into a second entity.

## What exists today (fact-check)

- No lead-management service and no `lead` entity exist; none will be added.
- Email triage persists safe derived `mail-item` records before acknowledging inbound
  mail, and ships its own operator surfaces in `@brains/email-workflows` on main.
- The `opportunity` entity is specified in
  [opportunity-pipeline.md](./opportunity-pipeline.md) and not yet built.
- Entity plugins own schemas/adapters but no CRUD tools. Service plugins own background
  jobs, orchestration, narrow tools, and Studio workspaces.
- `context.ai.generateObject(prompt, schema)` supports bounded structured decisions.

## Core decisions

1. **One entity, one intake service.** `entities/opportunity` (`@brains/opportunity`)
   owns the durable entity and the pipeline views. `plugins/lead-management`
   (`@brains/lead-management`) owns email intake, semantic consolidation, and
   correction. It depends only on the entity package.
2. **A lead is an opportunity in `status=watch`.** There is no promotion copy, no
   back-pointer, and no second record: moving on is a status change on the same entity,
   and its sources and history stay attached for the opportunity's whole life.
   `applicant` comes from the brain's configured default.
3. **Only configured mail categories are candidates.** Defaults are `opportunity` and
   `recruiting`; operators may narrow or extend the list in `brain.yaml`. Other mail
   remains useful in Email Triage and can be routed manually without changing the
   generic triage contract.
4. **Processing starts from durable state.** New qualifying mail items enqueue
   persistent processing jobs. Startup reconciliation can backfill qualifying items not
   referenced by any opportunity. Job retries never affect the mailbox cursor.
5. **Many sources consolidate into one record; email is only the automatic one.** The
   entity keeps an ordered list of source entry addresses (`mail-item/<id>`, or
   `@brain/type/id` for another brain). The schema does not know about email; this
   service enforces as policy that automatically attached sources are `mail-item`
   addresses. The record never copies a
   mail body, exact subject, address, header, or message identifier.
6. **AI resolves semantic continuity.** Deterministic thread/sender/person/domain facts
   build a bounded candidate set. One structured call per qualifying mail item sees
   only the new derived mail item and candidate summaries, then returns either `create`
   or `attach` plus the updated derived fields. Same sender is not enough by itself;
   when uncertain, create separately. Manually created records enter the candidate set
   through organization matches, so an expected email attaches to the record the
   operator already opened.
7. **Model-selected IDs are constrained.** An `attach` target must be one of the
   supplied candidate IDs. Unknown IDs, invalid output, and failed generation reject
   the job and retry; the model cannot address arbitrary entities.
8. **Matching indexes are operational, not content.** Rebuildable thread/sender lookup
   maps may live in scoped runtime state and are reconstructed from durable mail items
   and opportunities. Hashes do not inflate frontmatter.
9. **The status gates write authority.** While `status=watch`, this service may update
   `title`, `kind`, `organization`, `url`, `amount`, `deadline`, `decisionBy`, and the
   body. Once the record leaves `watch`, its writes shrink to appending sources. In
   every status it never writes `status`, `applicant`, `passedReason`, `submittedAt`, or
   `nextStep`.
10. **Attach candidacy follows status.** `watch`, `in`, `drafting`, and `submitted`
    records are attach candidates — new mail on a live opportunity lands on it. `won`,
    `lost`, and `passed` records are excluded; later qualifying mail creates a fresh
    `watch` record whose sources include the earlier opportunity, so the history is one
    link away without reopening a decided record.
11. **Consolidation is reversible.** Admin actions can merge records, split selected
    sources into a new record, or reassign a source. Each operation validates source
    IDs, prevents duplicate membership, regenerates affected summaries, and is
    confirmation-gated outside the Studio typed workflow. Merging into a record past
    `watch` keeps that record's status.
12. **Qualification is a status change.** Pursuing is `watch → in`; declining is
    `watch → passed` with a reason. Both are operator decisions through the entity's
    confirmation; neither is ever taken by this service's model calls.
13. **The operator surface is the pipeline's Studio list.** Mail-sourced `watch`
    records appear there with source-item links; this service adds the merge, split,
    and reassign actions. No separate lead tool or workspace.
14. **No duplicate attention item.** Email Triage's mail item remains the unified-inbox
    source. Lead management does not register the same arrival again.
15. **No automatic push or external action.** Creating and consolidating restricted
    `watch` records is internal and automatic. Reply sending and status changes remain
    explicit, separately permissioned workflows.

## Entity

The `opportunity` schema is owned by
[opportunity-pipeline.md](./opportunity-pipeline.md). This plan adds no fields; it is a
consumer with a defined write set (decision 9).

## Configuration

```yaml
add: [email-workflows, opportunity, lead-management]

plugins:
  lead-management:
    candidateCategories:
      - opportunity
      - recruiting
    qualificationGuidance: |
      Prefer work aligned with the organization’s declared services and values.
      Treat a concrete decision process and timing as stronger evidence.
```

Guidance and candidate categories are ordinary explicit plugin configuration. The
capability enters the canonical catalog but no fixed bundle and no generated instance.

## Phased delivery (thin vertical slices, strict TDD)

A phase starts with its behavior matrix committed as failing tests. Implementation does
not begin until those tests are red for the intended reason. Every phase is gated on
the `entities/opportunity` package landing first.

- **Phase 0 — Service skeleton + membership helpers.** Add `@brains/lead-management`
  with candidate-category config, stable source-membership helpers, and catalog entry.
  _Tests first:_ category gate defaults and overrides; membership helpers reject
  duplicate and non-`mail-item` automatic sources; capability activation requires the
  entity package.
- **Phase 1 — Durable intake jobs.** Observe qualifying created mail items, enqueue
  persistent processing, reconcile historical unreferenced candidates, and guarantee
  idempotent membership. _Tests first:_ non-candidates enqueue nothing; replay creates
  no duplicate job effect; restart reconciliation backfills once; processing failure
  cannot affect inbound acknowledgement.
- **Phase 2 — Candidate resolution + consolidation.** Build bounded candidates and use
  an injected structured resolver to create or attach. Update only status-permitted
  fields and append membership atomically from the service's perspective. _Tests
  first:_ same opportunity with a new subject attaches; same sender with unrelated work
  creates; multiple contacts at one organization may attach; common/public domains do
  not force a merge; a manually created record is a candidate via organization and
  receives the expected mail; an `in|drafting|submitted` record attaches new mail
  without field rewrites; `won|lost|passed` records never enter the candidate set and
  are linked from the fresh record; unknown model-selected IDs reject; uncertain output
  creates separately; model failure retries; `status`, `applicant`, `passedReason`,
  `submittedAt`, and `nextStep` survive every service write; source content never
  enters persistence or logs.
- **Phase 3 — Correction.** Typed merge/split/reassign on the pipeline's Studio list.
  _Tests first:_ permissions; confirmation boundaries; merge source union and status
  preservation; split/reassign membership consistency; affected summaries regenerate;
  no raw mailbox data appears in responses.

## Out of scope

- Raw email intake, classification, acknowledgement, and mail-item UX —
  [`@brains/email-workflows`](../../plugins/email-workflows/README.md).
- Reply drafting and delivery —
  [`@brains/email-workflows`](../../plugins/email-workflows/README.md).
- Pipeline views, status confirmation, and sweep intake —
  [opportunity-pipeline.md](./opportunity-pipeline.md).
- Treating every sender/domain match as one record.

## Related plans

- [`@brains/email-workflows`](../../plugins/email-workflows/README.md) — shipped;
  required durable source records, and owns the per-mail-item draft and confirmed send
  workflow.
- [opportunity-pipeline.md](./opportunity-pipeline.md) — owns the `opportunity` entity,
  its views, and the status lifecycle.
- [`@brains/unified-inbox`](../../plugins/unified-inbox/README.md) — attention remains
  on open mail items to avoid duplicate entries.
