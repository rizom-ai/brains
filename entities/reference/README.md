# Reference Plugin

`@brains/reference` lets a brain point to what other brains publish, without copying it. A `reference` is one YAML file per referenced entity, read from the author's ATProto record. It is part of the `federation` bundle, which covers both directions: a brain publishes its own records and points to others'. Its first use is `rizom.ai/writing`, which shows members' essays beside the Foundation's own. Content shared privately between brains is a different path: a signed, read-only `shared-copy` over A2A, described in [agent-discovery.md](../../docs/agent-discovery.md).

## Decisions

- **ATProto is the only source, and the `at://` URI is the key.** A record holds every field a pointer shows and survives a slug rename. A curator gives an address; capture resolves it to a record through its `pageUrl` or `canonicalUrl`, and the same record twice returns the existing entry. An entry's id is the author's site and the record key (`yeehaa-io-scale-without-a-center`).
- **Only entities on a member's own brain.** A pointer goes to the entity's page on the author's brain (`pageUrl`, else `canonicalUrl`), never to Substack, Medium or a journal. Any type that publishes a record with a page can be referenced; a member whose brain publishes no records cannot be featured, and capture says so rather than scraping.
- **Selection is the status.** A captured entry is a `draft`; publishing it is the editorial choice. Production renders only published entries whose source is `active`; the preview also shows drafts; a `withdrawn` entry renders in neither. Creating and publishing take the admin level; a brain can let trusted users propose drafts with `entityActions.reference.create: trusted`.
- **The body is never stored.** Capture and recheck drop the record's `body`, and an entry's own body stays empty, so no curator's note on a public entry sits beside the author's words. The record's CID, the last check and failure counts live in runtime state, not in the file.
- **The author's own name.** The byline is the anchor `name` on the author's brain card; the curator cannot override it. Authors are not notified that they are featured: an author leaves the selection by unpublishing the entity, removing their ATProto account, or asking the featuring brain's admins.
- **Newest first.** There is no hand ordering.

## Fields

`sourceUri` (the key, kept as provenance), `address` (the entry's `@brain/type/id`: the domain a `did:web` DID names, or else the host of `url`), `url`, `title`, `summary` (the record's own summary or description, never a generated one), `author`, `authorSite`, `publishedAt`, `series` (optional), `status` (`draft` | `published`) and `sourceState` (`active` | `withdrawn`).

## Capture and recheck

Capture finds the author's repo from the `repoDid` of the agent entry for the address's site, else the site's domain resolved as an ATProto handle, lists its records a few at a time, and writes a draft for the one whose page matches. Nothing is created when the repo or the record cannot be found.

Every day the recheck reads each entry's record and each author's brain card once. The same CID changes nothing; a new CID updates the fields and the byline; a missing record or a deleted, deactivated, taken-down or suspended account marks the entry `withdrawn` and requests one site rebuild for the run; a record that returns makes it `active` again; a network failure changes nothing. Past the Foundation's scale, one `listRecords` per repo would replace the per-entry reads.

The ATProto read path (repo resolution, the safe-endpoint check, `listRecords`) is shared with the atproto plugin, and fetching is injected, so tests pass their own fetch.
