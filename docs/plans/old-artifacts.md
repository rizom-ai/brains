# Plan: Old artifacts

## Status

**Phases 1–5 implemented.** The [Studio Cleanup follow-up](./studio-cleanup.md) replaces the initial read-only list with reviewed actions. Successful renders retire unused versions, Refine keeps originals as history, local application notes stay frozen through the outcome and untouched failed generation placeholders expire after 30 days.

## Original problem

Renders that were replaced, generations that failed, notes a later note overtook and drafts that were sent long ago all stay next to current work. Search hides some failures, but still finds superseded records. An Anchor who wants a clean brain reads every record and deletes by hand.

## Context before implementation

- **A changed source leaves its old render behind.** A rendered document's dedup key ends in the source's content hash (`getDedupKey` in `entities/document/src/create-routes.ts`). Rendering a deck's carousel again after the deck changed therefore creates a second `document`; nothing removes the first. `replace: true` on the attachment route skips the lookup and writes a new document. The job can replace a reference on the requested target, but that does not remove the earlier document or check other targets (`entities/document/src/jobs/generate-document.ts`).
- **A failed generation stays as a stub.** An authorized admin can replace a failed placeholder at the same id (`shell/core/src/system/tool-helpers.ts`). Generic search hides `generating` and `failed` unless `includeUngenerated` is set; it does not hide `superseded` (`shell/entity-service/src/entity-search.ts`).
- **Only decisions and insights can be superseded.** `entities/conversation-memory` gives them `status: active | superseded` and `supersededBy`. A note, refined note or document has no way to record supersession, so "replaced by a later plan" is written into the text by hand.
- **Sent is recorded on the opportunity, not on what was sent.** An opportunity lists its application notes in `applications` and carries the status (`docs/plans/opportunity-pipeline.md`). The notes keep reading as drafts and can be edited after submission.
- **Refining already removes its sources.** After saving the refined note, the runtime removes the named notes (`entities/refined-note/src/generation.ts`). Studio requires delete permission (`plugins/studio/src/editor-refine.ts`). Keeping superseded originals would change the existing replacement, link and confirmation behavior, not just add metadata.

## Review findings

- **A failure is not proof of a stub.** `plugins/content-pipeline/src/publication-queue-service.ts` also sets `status: failed` on finished work, including deliveries with an unknown outcome. Cleanup checks for placeholder content, not status alone. Before automatic removal, require positive evidence of a failed generation and verify the record has not been edited. The inventory is not a deletion queue.
- **A newer render is not proof the old one is unused.** Compare completed files by source type, source id and attachment type, using creation time, not description edits. Never retire a file on a pending or failed replacement. Check references across visibility levels before removal, not just on the render target.
- **The proposed status field collides with existing fields.** Notes and refined notes use `status` for generation, documents for ingestion. Preserve that state and use a typed replacement address for cross-type links such as `note` → `refined-note`. Memory's bare `supersededBy` id only identifies a replacement of the same type.
- **An application can point to another brain.** `applications` contains entry addresses, not necessarily local notes. Define the scope of the freeze before enforcing it. A confirmation alone does not preserve the submitted text after a subsequent edit.

## Goal

Nothing old is found by default, and nothing sent is lost. Derived files and failed runs are removed. Superseded and sent records are kept and marked, and the brain says which record is current.

## Non-goals

- **Deleting on the Anchor's behalf.** Only derived files and failed stubs are ever removed without a person choosing it.
- **Merging overlapping notes.** Finding and merging duplicates is editorial work, not lifecycle.
- **Version history.** The content repository's git history stays the archive.

## Decisions (proposed)

- **Superseded records are for history only.** Search and the agent skip them by default. A question about the past includes them, labeled as superseded and naming the record that replaced them.
- **Sent lives on the opportunity.** An opportunity marked submitted freezes its application notes. A sent thing with no opportunity, such as an email or a post, is marked by the send date the brain already records for it. Notes get no sent state of their own.
- **One supersession contract.** Notes, refined notes and documents use `superseded: true` independently of processing status. `supersededBy` is a `type/id` address, omitted when the replacement is more private. Decisions and insights retain their existing same-type ids and `status: superseded`.
- **Hand-written banners become the field.** A brain that marked superseded notes in their text converts them when the field exists, and the banner text is removed in the same step.

## Flows

- **Derived file** → rendered again → replaces the earlier render of the same source and attachment type. Branch: a saved draft or published post still points at the earlier file → that file is kept and the new one is added beside it. Rendering never rewrites published attachments.
- **Failed generation** → review a verified empty attempt in Cleanup. Remove it explicitly, retry where available or leave it for automatic removal if still untouched and unused 30 days after failure.
- **Superseded record** → marked superseded with a link to its replacement → left out of search and agent answers unless the question is about history → its page links to the current record.
- **Sent thing** → its opportunity is marked submitted → its local application notes are read-only. Make a copy for edits. Branch: no opportunity → the recorded send date marks it.
- **Refined note** → written from named notes → those notes are marked superseded by it in the same step.

## Phases

1. **Cleanup (implemented).** Admins can compare earlier completed renders, review verified empty attempts and confirm removal of eligible items. Only records visible to the viewer are compared. Preserved history stays in the library.
2. **Renders replace (implemented).** After a successful save and any requested linking, compare strictly earlier completed versions of the same source, attachment type and visibility. Keep uploads, fixed-name files, owner descriptions and ambiguous older records. The entity delete transaction checks both revisions, sharing, dependents and literal ID mentions in other records at every visibility. It reserves the local chat and job databases, checks stored messages, attachment cards and active job payloads, and holds both reservations through commit. A reference or an unavailable check leaves the older file in place. Links outside the brain cannot be detected.
3. **Supersession (implemented).** After the result is saved, Refine marks unchanged originals as history without rewriting incoming links. It requires source update and target create permission. The result respects the most private source at read time and any tighter visibility found before saving. Each history update checks the original revision and creation time in its own transaction, even on retry. Edited or recreated notes stay current and are reported separately. Studio opens the replacement when readable. Search and agent listings omit history unless `includeHistory` is requested. Direct reads, library browsing and Cleanup retain access. Existing hand-written banners are not migrated.
4. **Frozen applications (implemented).** A local `note` or `refined-note` in `applications` stays frozen while any linked opportunity is `submitted`, `won` or `lost`. A heading reference covers the whole note. The opportunity add-on declares the policy; the store checks it in the transaction for edits, deletion, folds and renames. Studio shows read-only content. Default search and agent listings skip frozen entries. Direct reads and `includeHistory` still apply normal visibility. The freeze follows live references, not a snapshot: removing the last qualifying link, deleting its opportunity or disabling the add-on lifts it. Other brains, `sources`, and other entry types are out of scope.
5. **Failed stubs (implemented).** The store tracks new generation placeholders privately from allocation through failure. The serving process checks up to 50 candidates hourly, starting 30 days after failure. No backfill: existing failures, imports, uploads, failed publications, edited placeholders and unproven cases stay. The store rechecks the failure marker, age, revision, placeholder shape, sharing, references, dependents and freeze policy at deletion. The same chat and job reservations protect expiry, reviewed removal and Studio retry. Studio Cleanup also offers reviewed removal and limited Refine retry.

## Draft attachments (implemented)

Under **See where used**, an admin can compare both files and confirm **Use newer copy…** for one editable social post draft. This updates only its attachment, keeps both files and never edits queued, failed or published posts. Removal and automatic retirement never substitute a different file.
