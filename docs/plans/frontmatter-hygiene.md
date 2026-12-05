# Plan: Frontmatter hygiene

Last updated: 2026-12-05

## Status

Shipped except the agents' contract step. #684 added `retiredFields` and `translatedFields` to the entity service and the rewrite on start, and declared every trim the plan listed: post, conversation memory (decision, summary, action item), agents, newsletter, doc, site-content, link, traffic-snapshot, mail-item and email-reply-draft. An agent's card refresh state lives in the `agent-discovery.card-refresh` runtime state, seeded from the stored fields the first time the refresh loop meets an agent, and is no longer written to the entity. Left: retiring `cardCid`, `cardLastError`, `cardFailureCount`, `cardUnavailableAt` and `cardStaleAfter`, which the agent schema (`entities/agent-discovery/src/schemas/agent.ts`) still declares.

## Rule

Frontmatter carries what a person authors or reads, plus provenance the entity cannot reconstruct. Everything else stays out of the file:

- **Duplicates** of the id, of another field, or of the entity's own `created`/`updated` are not stored.
- **Derivable values** (a hostname from a URL, a date range from an ISO week, a count of body entries) are computed when read.
- **Bookkeeping** that only drives a background loop (refresh state, retry counters, last-checked times) lives in the owning plugin's runtime state, not in the entity.
- **Unread fields** are not written.

A field stays when any reader depends on it and it cannot be derived, even if it looks redundant (see [Kept on purpose](#kept-on-purpose)).

## Mechanism

### Retired fields

`EntityTypeConfig.retiredFields` lists the keys a type no longer owns: a top-level key, or a key one level inside an object as `parent.key` (mail items retire `source.senderKey`). The serializer:

- parses stored frontmatter past them, so strict schemas accept old files;
- never writes them back: `preserveSourceFrontmatter` skips them, and they leave the metadata column;
- leaves files without them byte for byte as before.

A retired field leaves the metadata column too, so registration refuses a type whose metadata schema still declares one.

Creates, updates and projection writes drop retired fields from the content before validation, so a persist validator that parses the file accepts an entity stored before a retirement.

A field whose value moves rather than disappears (an id derived differently, a nested shape flattened) keeps a read-time translation in the owning package, as action items do for `timeRange` → `capturedAt` and nested people. When the old key itself goes, the type lists it in `EntityTypeConfig.translatedFields`: it still reaches the parser, but like a retired field it is never written back and is rewritten on start.

### Rewrite on start

Every serving start, after grouping reprojection, `rewriteRetiredFields` scans the stored rows of each type with retired fields and rewrites those still carrying one. A clean brain pays one scan per such type; a rewritten entity is exported like any other change, so directory sync carries the trim into files. A file imported into a brain whose row is already clean (a brain bootstrapped from its content repository, say) is written back in its stored form when that form drops one of the file's fields; files that differ only in form are left alone. Retired lists stay declared: once stored data is clean they cost nothing, and they keep an old file imported later from turning into an error.

### Runtime state for bookkeeping

Refresh and retry state lives in the plugin's runtime-state namespace (`context.runtimeState`), keyed by entity id. A missing runtime-state record means "never checked"; the background loop rebuilds it on its next pass.

## Kept on purpose

Verified as needed despite looking redundant:

- `slug` on post, deck, project and doc: routes look entities up by slug, and generated ids can differ from it.
- post `canonicalUrl` (ATProto projection, printable provider), `ogImage` and `ogImageId` (both resolved).
- agent `brainName` (the brain's name, distinct from the anchor's `name`), `discoveredAt` (reset on reconnect; sorts the network list), `repoDid`, `brainDid`.
- decision `timeRange` (decisions widget).
- social-post `platform`, `title` (the id derives from it) and `documents`.
- link `capturedAt` (sort key, set after capture) and `source`.
- prompt `target` and `title`.
- contact-request `expiresAt` (the retention promise at receipt; deriving it later would change it).
- anchor-profile `email` and `website` (independent of `socialLinks`).
- email-reply-draft `mailItemId` (the id is a one-way hash of it).
- traffic-snapshot `days` (the source of truth; the body is rendered from it).

## Phases

What remains is the contract step for agents:

- remove the five card state fields from the agent schema and its metadata, and add them to the agent type's `retiredFields`;
- drop the refresh loop's seeding from stored fields, now that every brain has run refresh passes since #684;
- verify in a running test app that an agent stored with the fields imports cleanly and is stored without them after a start.

## Non-goals

- Renaming fields that are inconsistent across types (`coverImageId` vs `ogImageId`, the six source-reference shapes, timestamp names). That is a separate decision with its own migrations.
- Flattening conversation-memory people on decisions and summaries (`decidedBy`, `participants`); they keep their identity shape until a reader needs otherwise.
- Changing what the publishing pipeline writes beyond provider ids nobody reads.
