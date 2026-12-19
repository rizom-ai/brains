# Plan: Share any content record with one person

## Status

**Proposed — generalize the shipped reader.** Studio already shares notes, reference pages, stored PDFs and EPUBs. [Studio's guide](../../plugins/studio/README.md) describes what works today. The grant is already per person and per record instance. The limitation is that `plugins/studio/src/record-sharing.ts` enumerates entity types and mixes their names with file formats. That is why **Share** appears on a note but not a refined note.

**Acceptance test:** install a new ordinary Markdown content plugin with no sharing code. An Admin can share a saved record. Its intended reader can open it, find it by keyword and meaning, and, with existing Chat permission, ask about it privately. Another person cannot. Revoking it removes all those paths in the current session. No change to Studio, search, chat or auth is needed to pass this test.

## What people should experience

An Admin opens a restricted refined note, chooses **Share**, reviews what the reader will see and grants Alice **Can read**. Alice sees the title, summary and formatted text in **Library → Shared with me**. She can read later edits but cannot open a source record, see private fields or follow an embed into another restricted record. Words copied into the note itself are part of the note; show that distinction before confirmation.

The same action works on a saved link, post, Board card, opportunity, image or future content record. A card opens as one read-only card, not the Board. A draft stays a draft. **Share** does not publish, change visibility, assign work, grant editing rights or grant access to a workspace. A public record needs no new grant. Existing redundant grants remain revocable.

A Public account's Library also shows the brain's published public content, read-only, next to what was shared with it.

Mockup: [entity-sharing-mockup.html](./entity-sharing-mockup.html).

## Architecture

Keep three decisions separate. **Authorization** answers who may read this instance. **Representation** answers what the record itself says. **Presentation** answers how to show it. None of the three needs a list of entity names.

| Owner                                                                                           | Responsibility                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Entity definitions](../../shell/plugins/src/entity/entity-definition-contract.ts) and adapters | Describe the reader-visible content of one record. Supply safe defaults for ordinary content and explicit field or media descriptions where needed. No principal, grant queries or UI.                                     |
| Entity service and auth service                                                                 | Keep the existing instance key in `brain.db` and grants, audit and retry receipts in private `auth.db`. A representation is never proof of access.                                                                         |
| [Shell sharing bridge](../../shell/plugins/src/service/entity-sharing.ts)                       | Resolve eligibility and current authority, bind the Admin's preview to the confirmed operation, and return only authorized reader data to consumer code. Keep raw entities and asset locators inside the trusted resolver. |
| Studio                                                                                          | Provide one Share action, audience warnings, the reader Library and one read-only reader view. Search and private chat consume the same reader data, not the editor or a second projection.                                |

### One reader contract

Expose a typed, Zod-validated reader contract through the entity SDK and the existing shape registry. Define it alongside the Markdown codec, `hasBody`, `displayTitle` and `readText`, not as a second plugin registry. A type can describe **content**, never decide **authorization**.

- **Default:** ordinary authored Markdown content gets a safe title and its own visible body. Use the codec to separate frontmatter and body. Prefer an authored heading or safe title field; never fall back to an internal ID, an arbitrary display function or raw serialized content. A standard plugin needs no new declaration.
- **Structured content:** allow a declaration of named reader fields and their labels, including for bodyless types. Validate field values against the registered schema. No metadata spread, object dumps or automatic exposure of newly added fields. A custom codec can project one record, not load other entities or call services.
- **Media:** describe the record's own stored file separately from its text. A trusted handler validates ownership, format and permitted operations. The browser receives capabilities such as preview and download, not an asset path, digest or arbitrary URL to fetch. Keep format-specific rendering here, not in access policy.
- **Exceptions:** system records, credentials, internal state and private conversation-derived memory are not ordinary authored content. `classification` defaults to `content` today; it is not evidence of a safe body. Audit existing registrations, explicitly mark sensitive exceptions at their definitions and require a reason. Reject malformed, unknown or unsupported representations rather than exposing raw storage. Make missing representations visible to plugin authors in validation.

Produce a title, an ordered set of labeled values, optional body and optional media descriptor. Keep the human type label separate from the rendering format. Derive list summaries, plain text and snippets from this one view. A list must not read every file. Materialize file text or bytes only on demand and only from the authorized file. Render formatting, but never fetch, embed or follow: do not expand transclusions, run HTML, load images or resolve linked records.

Examples to test, **not** a routing table:

| Record                       | Include                                                               | Do not follow or expose                                |
| ---------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------ |
| Note, refined note, post     | Title, body, declared summary                                         | Source records, generation inputs, publishing controls |
| Saved link                   | Title, summary and intended visible URL                               | Scrape data, credentials, automatic fetches            |
| Board card, opportunity      | Title, description and declared business fields                       | Parent board, member directory, private provenance     |
| Reference page, book section | This page's title and text                                            | Siblings, containing collection, inherited access      |
| Stored document or image     | Declared preview, file text where available, explicitly offered bytes | Other attachments, source records, storage references  |

### One enforceable read path

1. Resolve the active session. For management require Admin, same-origin JSON and ordinary authority over the saved record. Validate the requested type against the installed registry, not just a nonempty string. Determine eligibility on the server for both preparation and confirmation. A client capability flag only controls presentation.
2. Prepare from the current instance and show the actual reader fields, file capabilities and later-edit behavior. Bind confirmation to the actor, instance, revision and reader contract. Reject stale confirmations after a title, metadata, file or policy change. Reuse existing idempotent grant, audit and verified private notice semantics.
3. On recipient reads resolve the exact original grant ID for the signed-in person and match the current instance key. Apply the current reader policy before projecting. Never select by client-supplied person, type, entity ID or asset digest. An unknown, replaced, disabled or ungranted item reveals no title, count or existence. Keep management and revocation possible when a projection fails.
4. Replace `shareableTypes`, `kindOf` and the parallel text extraction branches in Studio with the shared resolver. Use it for lists, detail, previews, byte ranges, downloads, [search](../../plugins/studio/src/shared-search.ts), [private chat](../../plugins/studio/src/shared-chat.ts), history and summaries. Recheck the session, original grant, instance and applicable revision around async work, before each provider batch and before delivery. Keep ordinary Library, tools, Chat, indexes, site builds, exports and sync on their existing scope.

### One Library for readers

- **Shared shelf.** **Library → Shared with me** lists the reader's current grants across types, newest edit first, with type and **Can read**, never an ID or path. It holds the grant-only keyword and meaning search and **Private chat**. A shared record never appears under its type's shelf or in ordinary Library search. Notices and onboarding emails point here; the Account section goes away.
- **Public shelves.** A Public account's Library shows the shared shelf first, then the ordinary content shelves limited to `public` records that pass their type's publish gate (`publishedOnly`), the records a production site build may read. Visibility defaults to `public`, so without the gate unpublished drafts would appear. `system` types and other visibilities never appear. Serve these shelves through dedicated read-only routes on Public scope; the Trusted-only Library, editor, media and palette routes stay closed. A Public account gets no Home, Publish, Chat, Brain or global search.
- **Reader view.** Shared and public records open in the same read-only view, built from the reader contract. It formats Markdown like the editor preview: headings, lists, emphasis, quotes, tables and code. An image shows its alt text, a wikilink keeps its label as plain text, an external link shows its address and opens in a new tab, and raw HTML is not rendered. The view takes its data from the grant resolver or the Public-scope read, never from the editor.

### One Studio action and write boundary

Mount the same **Share** control in the common saved-record header and expose it to specialized workspaces through a record action slot. Board, opportunity and media views supply a stable record reference, not a sharing implementation. Hide it for non-Admins, explain unavailable states, and require unsaved edits to be saved first. Keep **Can read**, reader management, notice outcome and revocation consistent on desktop and mobile.

Inventory every write surface for newly shareable records, including Board actions, metadata forms and media replacement. Move the per-record serialization and audience check from `record-sharing.ts` into the [shell sharing bridge](../../shell/plugins/src/service/entity-sharing.ts) as one helper for interactive writers: Studio editors, Board actions and grant creation. Warn editors before disclosing changes to additional readers, preserve drafts on a changed audience, and show reader identities only to Admins. MCP tools, agent actions, directory sync and other non-interactive writers cannot acknowledge a warning. They keep today's behavior: the entity store clears the sharing key in the same write that tightens visibility or replaces the record, and ordinary edits reach readers. Revocation must not wait for notification delivery. Preserve transactional key invalidation on tightening, replacement, rename, deletion and recreation; unchanged scans and ordinary edits keep the grant.

## Delivery order and exit checks

1. **Inventory and reader contract.** Enumerate installed types, codecs, owned files, sensitive exceptions and write surfaces across canonical recipes. Add registry tests for an unmodified future Markdown plugin, structured fields, a bodyless record and a private derived record. No new roles or visibility levels.
2. **Move existing readers first.** Route current notes, reference pages, PDFs and EPUBs through the resolver. Compare old and new reader output using fixtures. No grants exist outside test apps, so existing grants, notices and private chat history need no migration or redirect.
3. **Enable ordinary content by default.** Remove the Studio type lists and type-specific wording. Exercise refined notes, posts, links and a newly registered plugin end to end. Add the common action and preview. Move **Shared with me** into Library with the reader view and point notices and onboarding emails there. Assert hidden markers never occur in responses, search snippets, embedding requests, model inputs or downloaded summaries.
4. **Cover structured and media surfaces.** Wire Board cards, opportunities, images and other specialized editors into the shared action and write checks. Verify each authorized file request, including ranges and thumbnails. An embedded asset stays inaccessible without its own authority. Explain when sharing original bytes includes embedded file metadata and that downloads cannot be recalled.
5. **Public Library.** Add the Public shelves on their read-only routes. A Public account sees its grants and published public records, never drafts, `system` types, or `shared` or `restricted` records without a grant. Trusted-only routes still reject it, and file previews and downloads on these shelves pass the same publish gate.
6. **Release gate.** Run focused entity, shell, Studio and affected workspace tests, typechecks, lint, architecture and docs checks. Run the canonical local `team` app with Admin, Trusted Alice and Bob, and a Public reader. Use a publishing fixture for types absent from Team. Rebuild preview on the running app and scan output and synced files for private markers. Update Studio guidance, the capability catalog and the read-grant decision in [identity and trust](../architecture/identity-and-trust.md). Deployment and live recipient testing are separate operator decisions.

At each step test direct API requests as well as UI behavior. Race a grant against a save, revoke during search and chat, suspend the reader, replace a file, change policy and re-share. Verify forwarded links fail, Public readers never acquire Chat or assignment rights, and old selectors and transitive replies never return. The release is not complete if adding a normal content type still requires touching a sharing consumer.
