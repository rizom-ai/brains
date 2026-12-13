# Plan: Lead management — email intake into the opportunity pipeline

## Status

**Partial: Part A built and running on the first real mailbox.** This is phase 5 of
[opportunity-pipeline.md](./opportunity-pipeline.md); the `opportunity` entity it writes
runs on the board, team and yeehaa brains. Part A hardened email triage
(`interfaces/email` + `@brains/email-workflows`), which reading its code (2026-12-10)
showed would not hold up on a real mailbox. A1–A5 are merged (#1363, #1365, #1368,
#1369, #1371, plus #1364 keeping prompts out of model-failure logs) and ship in the next
release. The A6 trial on smoke@rizom.ai passed on 2026-12-10: the first run left the
12 emails already in the mailbox alone, a newsletter carrying an open call was kept as a
low-priority bulk `opportunity`, a 2 MB HTML email was classified on about 3,200 input
tokens, and the model dropped it as spam. One finding for Part B: a fellowship interview
invitation was classified `recruiting`, not `opportunity`. Lead intake that reads only
`opportunity` would miss it, so phase 1 of Part B must settle which categories feed lead
candidates. The first real mailbox is the owner's, yeehaa@rizom.ai on the yeehaa brain (yeehaa-io
#135, 2026-12-13); a test email arrived and was classified. Part B, the lead intake
itself, starts once that triage has run on real mail long enough to judge it. A lead is not a separate entity: it is an `opportunity` with status
`watch` whose sources include mail items. The lead service consumes only durable mail
items; it never answers raw `email:inbound`, owns no mailbox cursor, and cannot block
later mail.

## Goal

Turn qualifying derived mail items into `watch` opportunities that consolidate
multiple emails about the same opportunity, remain correctable by an operator, and move
on through the pipeline by confirmation-gated status changes on the same record — never
by copying into a second entity.

## What exists today (fact-check)

- No lead-management service and no `lead` entity exist; none will be added.
- Email triage persists safe derived `mail-item` records before acknowledging inbound
  mail, and ships its own operator surfaces in `@brains/email-workflows` on main. No
  brain in the fleet runs it; only the `unified-inbox` test app does, against the
  smoke@rizom.ai mailbox.
- Triage reads the mailbox strictly in order and moves its cursor only past an
  acknowledged email (`interfaces/email/src/inbound-email.ts`). Today that costs:
  - **A failing email holds back every later one.** A classification that fails (the
    model call, its schema, or the copy check) is retried once per poll, three times,
    before the unclassified fallback is stored, and later mail waits throughout.
  - **Some failures stop intake for good,** with only a warning in the log: IMAP
    configured without `email-workflows` (the request finds no owner and returns
    `unavailable`), a source locator that cannot be recorded, or an item that cannot be
    stored.
  - **The classification call has no time limit,** so one hung model call freezes the
    mailbox.
  - **Health reports "healthy" whenever IMAP is connected** (`email-interface.ts`),
    however long mail has been stuck.
- **A first run reads the whole mailbox history.** With no cursor, intake starts at
  UID 1, so every old email costs a model call and becomes an item.
- **The copy check refuses ordinary summaries** (`lib/source-safety.ts`). It refuses any
  generated field equal to a header value, and any output containing a body fragment of
  eight or more characters; an HTML body splits into short fragments at every tag. A
  summary naming the organization, a place or a date is refused, and so is an
  `organization` equal to the sender's display name — which the item already stores
  as its `senderLabel`. After three refusals the mail is stored as "Unclassified email",
  priority high, needs reply.
- **Newsletters reach the Inbox.** The deterministic filter (`lib/bulk-filter.ts`) needs
  both `List-Unsubscribe` and `Precedence: bulk|list|junk`, and the classifier is told
  to discard only spam.
- **What goes to the model is unbounded:** the full text and the full HTML.
- The `opportunity` entity is built and running (A58, Pilot).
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
13. **The operator surface is the opportunity agenda.** Mail-sourced `watch` records
    land in its Decide section, a row naming the mail it came from (or how many, once
    several attach); this service adds the merge, split, and reassign actions to the
    open record and its Move dialog. No separate lead tool or workspace.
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
not begin until those tests are red for the intended reason. One PR per phase.

### Part A — Email triage holds up on a real mailbox

The fixes live where the behavior does: `interfaces/email` and
`@brains/email-workflows`. The rule they keep: an email moves the cursor only once
something durable stands for it, so no mail is lost.

- **Phase A1 — One email never holds back the rest.** The triage request always
  resolves in bounded time: the classification call gets a time limit, its retries run
  inside the request with a short backoff, and when they are spent the unclassified
  fallback is stored and the email acknowledged. Only a storage failure (the item or
  the source locator cannot be written) holds intake, because then nothing durable
  stands for the email. The email interface refuses to start with IMAP configured and
  no owner for `email:inbound`. Health reports the age of the oldest email intake has
  not got past, and turns unhealthy past a threshold. _Tests first:_ a failing
  classification does not delay the next email; a hung model call times out and falls
  back; a storage failure holds intake and health turns unhealthy; IMAP without
  `email-workflows` fails at start; no mail content in any log.
- **Phase A2 — A first run starts from now.** With no cursor, intake starts at the
  mailbox's next UID. An optional `backfillDays` reads that many days back (IMAP
  `SEARCH SINCE`). _Tests first:_ first run on a full mailbox triages nothing old;
  `backfillDays` triages exactly that window; a new UIDVALIDITY follows the same rule.
- **Phase A3 — The copy check stops copying, not naming.** It refuses runs of eight or
  more consecutive words from the body and exact addresses, message ids and headers.
  Names, places, dates and amounts pass, and so does an `organization` equal to the
  sender's display name. Body fragments are taken from the text after stripping tags,
  not split at every tag. _Tests first:_ the realistic cases from the review (summary
  naming the organization, city and date of an HTML invitation) pass; a copied sentence
  and an exact address still fail.
- **Phase A4 — Bulk mail is recognized.** `List-Unsubscribe`, `List-Id` or
  `Precedence: bulk|list|junk` mark mail as bulk. Bulk mail is kept, not discarded:
  it is classified like any mail (on Phase A5's bounded input), stored with priority
  `low` and no reply needed, marked bulk, and left out of the default Inbox view. Calls
  and open rounds often arrive by newsletter, and lead intake (Part B) must see them.
  _Tests first:_ a Substack-style message (List-Unsubscribe, no Precedence) is bulk; a
  personal reply with no list headers is not; a bulk item is low priority, needs no
  reply and is absent from the default Inbox view; a bulk item classified as
  `opportunity` is still a lead candidate.
- **Phase A5 — Bounded input to the model.** The prompt carries the text part, or the
  HTML converted to text when there is none, cut to a fixed size and marked cut.
  _Tests first:_ a 2 MB HTML newsletter yields a bounded prompt; the cut is stated;
  classification still runs.
- **Phase A6 — Live trial.** The `unified-inbox` test app against smoke@rizom.ai with
  a realistic set (an opportunity, a recruiter, a newsletter, a reply in a thread, an
  oversized marketing mail), then the first brain on its real mailbox.

### Part B — Lead intake

Starts when a brain runs Part A's triage on its real mailbox.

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
- **Phase 3 — Correction.** Typed merge/split/reassign on the opportunity agenda.
  _Tests first:_ permissions; confirmation boundaries; merge source union and status
  preservation; split/reassign membership consistency; affected summaries regenerate;
  no raw mailbox data appears in responses.

## Open questions

1. **Which brain runs triage first (A6),** on which mailbox? Decided after A1–A5 are
   built and the smoke.ai trial passes; nothing before it depends on the answer.

Decided 2026-12-10: bulk mail is kept as low-priority items out of the default Inbox
view (A4), not discarded. A per-sender "always discard" setting waits until a mailbox
shows the volume that needs it.

## Out of scope

- Mail-item UX beyond Part A's fixes —
  [`@brains/email-workflows`](../../plugins/email-workflows/README.md).
- Reply drafting and delivery —
  [`@brains/email-workflows`](../../plugins/email-workflows/README.md).
- Pipeline views, status confirmation, and sweep intake —
  [opportunity-pipeline.md](./opportunity-pipeline.md).
- Treating every sender/domain match as one record.

## Related plans

- [`@brains/email-workflows`](../../plugins/email-workflows/README.md) — shipped,
  hardened in Part A; required durable source records.
- [email-reply-drafts.md](./email-reply-drafts.md) — replies as drafts in the mailbox;
  not needed for lead intake.
- [opportunity-pipeline.md](./opportunity-pipeline.md) — owns the `opportunity` entity,
  its views, and the status lifecycle.
- [`@brains/unified-inbox`](../../plugins/unified-inbox/README.md) — attention remains
  on open mail items to avoid duplicate entries.
