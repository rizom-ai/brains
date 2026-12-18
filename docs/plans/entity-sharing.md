# Plan: Share a note or document with one person

## Status

**Steps 1–4 implemented.** Studio supports read-only sharing of notes, stored PDFs and EPUBs, and reference pages. **Shared with me** includes keyword and semantic search and, for readers who already have Chat access, a separate private conversation. Checked in the `team` app with four passkey accounts and manual delivery, including file replacement, search isolation and revocation of an open reader, AI replies and summaries. Automated tests cover verified email and Matrix delivery, retries and failures. No new role or visibility level.

## What a person can do

An Admin opens a restricted budget note in Studio, chooses **Share**, selects Alice from the brain's active accounts and confirms **Can read**. Alice signs in and finds the budget under **Shared with me**. Bob has the same role as Alice, but cannot find the budget or open a link she forwards. The budget remains `restricted`.

For someone without an account, **invite first, then share**:

1. The Admin invites the person as Public. The invitation sets up an account, not access to a record. Until the person accepts and registers a passkey, they cannot be selected in **Share**. The invitation and empty **Shared with me** view explain that nothing has been shared yet.
2. Once the account is active, the Admin returns to **Share** and grants access. The recipient gets a notice pointing to **Shared with me**. A `shared` note stays visible to Trusted members; its recipient does not become Trusted. An anonymous guest cannot receive a grant.

The Admin can see who has access and revoke Alice's grant from the same panel. Her next request loses the exception, even in an existing session. Revocation cannot recall a file she already downloaded.

Keep the permission mechanism independent of entity type. Enable each type explicitly: a Markdown note (`note`), a stored PDF or EPUB (`document`), and a Markdown reference page (`doc`) are different records. No edit grants, forwarding of access, anonymous links, groups, folder inheritance or expiry in the first release.

## One read rule

Keep the [existing roles](../architecture/identity-and-trust.md) and [content visibility](../entity-model.md). Today's `permissionToVisibilityScope` in `shell/entity-service/src/visibility.ts` gives every caller at the same level the same view. A read grant is an exception for one person and one record, not a temporary promotion.

Every read must pass the surface's access rules, publication gates and query filters. Then apply the appropriate record check:

- **Ordinary reads:** role-based visibility only. Existing callers keep this behavior.
- **Shared with me:** require a current grant for this person, type, ID and sharing key, even when the record is also readable by role. A stale grant must not list a replacement that happens to be public.
- **Private chat:** keep regular Chat on ordinary visibility. Use an isolated conversation inside **Shared with me** for individually granted records. Require existing Chat access and a current grant for each source, including those used indirectly through history.

### Grant boundaries

- A grant is useful for a record the recipient cannot read by role: a `shared` or `restricted` record for a Public account, a `restricted` record for a Trusted account. The **Share** panel offers only people who cannot already read the record.
- Widening visibility can make a grant redundant. Keep it visible and revocable in **Share**. Revoking the grant does not revoke access the person's role already gives them.
- Every Studio editor must know when edits can reach additional readers. For example, a Trusted member editing a `shared` note granted to a Public account sees **Shared beyond the team · Your edits will be visible to additional readers**. Only Admins see names or counts. The warning grants no access to the sharing panel.
- **Tightening visibility ends all existing grants.** Before an Admin narrows an audience in Studio, show the named readers, including redundant grants, and require confirmation that their exceptions will end. Cancel changes nothing. After saving, the Admin can explicitly re-share. Other write paths apply the same reset without needing Studio. A Public reader of a `shared` note never silently gains access to its `restricted` version.
- Only a verified, active local account in a private context can use a read grant. An anonymous visitor and a signed-in Public user are not interchangeable. Deny suspended accounts before considering grants. Missing identity, uncertain audience or an unavailable grant lookup confers no extra access.
- A grant never widens a tool, workspace or channel permission. It does not authorize an update, delete, publish, extraction, visibility change or another grant. Mutation handlers must load the **existing** record under ordinary scope, check the entity action policy and validate the proposed visibility separately. Checking only the destination would let a Trusted editor turn a restricted note into a shared one.
- A grant covers the record and its own file bytes, not other records it links to, embeds or was generated from. Check each referenced record separately. Do not give site builds, exports, background derivations, peers or shared conversations the requester's grants. MCP and WebDAV stay on ordinary scope.

## Ownership and storage

**Auth owns read grants.** Extend [auth-service](../../shell/auth-service/README.md) with a Drizzle migration in private `auth.db`: an `entity_read_grants` table with one active row per `(person_id, entity_type, entity_id, sharing_key)`, a unique grant ID, the granting user and a timestamp. Re-sharing after revocation issues a new grant ID; it cannot revive history tied to an old grant. Reference `auth_people` with `onDelete: cascade`; deleting a suspended account removes its person row, so its grants go with it. Index both person lookup and the Admin's per-record listing. Use the local person, never an email, display name or platform handle. Keep grants out of Markdown, synced content and model-visible tools. Read grants are separate from interface-principal grants, which map a channel subject to a role.

**Entity service owns the sharing key.** The primary key `(entityType, id)` can be reused and a content hash changes on ordinary edits. Add a nullable `entities.sharing_key` through Drizzle. Existing and new records start with `NULL`; no backfill, triggers or identity table. Atomically mint a random key when an Admin first prepares to share a record. Concurrent preparations return the same key. Keep it out of ordinary reads, revisions, Markdown and file metadata. The key alone grants nothing.

- Keep the key on ordinary in-place edits, visibility widening and unchanged sync scans. Readers see subsequent edits.
- Clear the key in the **same write** that tightens visibility, changes identity or replaces a file, including projection writes. Deletion removes it with the record. Even an identical recreation starts unshared. Only a new sharing operation can mint a fresh key.
- Directory sync can upsert a different file at the same path without observing a delete (`plugins/directory-sync/src/lib/import-persistence.ts`). A path match alone is not continuity. Treat changed content imported without proof of continuity as a replacement, including an offline overwrite. This can require re-sharing after an external edit. An identical file with no observed deletion is indistinguishable from an unchanged scan. A rebuild without the original keys also requires re-sharing.

**The shell connects the two.** Resolve the current instance from the entity store before granting. The Admin operation must target the instance shown for confirmation. Check that key again in the read query: a stale grant in a separate database is harmless even if cleanup lags. Do not depend on an asynchronous delete event to protect a replacement.

### Grant, revoke and retry

Expose typed, Zod-validated list, grant and revoke operations through the existing Admin boundary. Require an active Admin, enforce same-origin mutations and validate the recipient and target on the server. Revocation must remain available for suspended recipients. Recipients never receive the roster of other readers.

- Generate an operation ID for each confirmed action and reuse it on retries. Bind it to the actor, action and exact target. Reject reuse with different input. In one `auth.db` transaction, persist the operation receipt, any grant change and its content-free audit event.
- Keep receipts independently of live grants. Retrying a completed grant after revocation must not create another grant. Return the original outcome and refresh the current reader list. Concurrent grants for the same person and instance produce just one grant, audit event and notification.
- Revoke the **grant ID** the Admin saw, not whichever grant now matches the person and record. A stale revoke cannot remove a later re-share. A deliberate re-share requires a fresh operation ID and creates a fresh grant ID.

### Invitations and notices

- Allow `public` for ordinary invitations across `shared/contracts/src/auth-access.ts`, the Admin endpoint, invitation store, service, delivery channels and onboarding email in `shell/auth-service`, and `plugins/admin/src/invitations-workspace.ts`. Give the ordinary and peer forms distinct role options in `plugins/admin/src/setup-forms.ts`. Peer-first invitations remain Admin or Trusted: reject Public both on the peer operation and on an ordinary invitation carrying `peerId`.
- The Public onboarding email explains passkey setup and links to **Shared with me** under the configured Studio path. Omit chat, Library and AI tools. Never put a record title, ID, excerpt or access token in a sharing notice.
- After a new grant commits, send a generic notice through the recipient's verified private delivery channel with the grant ID as the delivery deduplication key. Recheck the grant before a delayed send. Never fall back to the brain's default recipient. Missing delivery or a failed send leaves access intact: tell the Admin **Shared, not notified** and offer the sign-in link to pass on. The link itself grants nothing.
- Keep the Admin's active-account picker separate from work assignment. In `shared/contracts/src/auth-access.ts`, make `assignableMembers()` exclude Public accounts, both invited and active. Preserve invited and active Trusted and Admin collaborators. Apply the same rule to assignment validation, not just the Studio and Board pickers.

See the [identity and trust decision](../architecture/identity-and-trust.md) for the boundary between role-based visibility and an individual read grant.

## Implementation order

Each step has automated tests and was checked in the `team` test app (`bun start:team` from `packages/brain-cli`) with one Admin, two Trusted users (Alice and Bob) and one Public account. The four steps are reviewed together because they enforce the same read and revocation rules.

### 1. Share one note and open it

- Add the read-grant and operation receipt tables, Admin operations, Public invitations and post-grant notices above.
- Apply the lazy sharing-key lifecycle to every writer, including directory sync. Test migration of an existing database and confirm that preparing a key leaves its content and export journal untouched.
- Define a server-only read context with the ordinary scope and the person's read grants. The shell resolves it from the verified principal and audience for each request and loads the person's grants once. Do not accept grant references as client filters, put them in long-lived tokens or make entity-service depend on auth-service.
- Expose a separate read-only lookup for one granted record. Match the authorized type, ID and non-null sharing key in the entity query. Do not widen `getEntity` or `getEntityRaw` in `shell/entity-service/src/entityService.ts`, `getEntityWriteSnapshot` in `entity-queries.ts`, or Studio's `readEditorEntity` and `readMedia` helpers. Write paths use those reads too. General lists, counts, folders and search stay on ordinary scope.
- Add dedicated authenticated GET routes for **Shared with me** and its read-only viewer in `plugins/studio/src/editor-routes.ts`. Use `requireAccess` plus the grant-only lookup, never an ID alone. List only grants that still resolve. Return the same 404 for missing and ungranted records, mark responses `no-store` and clear client data on account changes or revocation. Leave `requireTrustedAccess` on existing Library, palette, editor and media routes.
- In Studio, add **Share** on notes (list readers, add, revoke) and explain which edits readers will see. A Public recipient opens **Shared with me** from Account without unlocking the rest of Studio.
- For an editor already authorized by role, return only whether current grants extend the record's audience. Check on open and again before save. If sharing expanded while the editor was open, preserve the draft and require acknowledgement before saving. If the audience cannot be verified, warn rather than implying the note is team-only. Keep the indicator out of synced content.
- Document the supported surfaces and revocation behavior in `plugins/studio/README.md`.

Checks:

- Grant Alice a restricted note. She sees the Admin's edits, but direct requests to edit, re-share, delete or change visibility to `shared` fail. Bob cannot infer the note through a copied URL, title, folder or count. No grant appears in synced content.
- Invite and resend to a Public user. No record is promised or granted. Reject sharing before activation and Public invitations through either peer path. After passkey setup, the account is selectable for sharing but not assignment. Test direct assignment as well as both pickers; invited Trusted collaborators remain assignable.
- Grant the Public user a `shared` note. One private notice links to **Shared with me** without identifying the note. It opens from Account; Library and editor remain closed. Anonymous access is unchanged. Test missing delivery, provider failure and revocation before delivery. No notice goes to a default address.
- Have Bob open a team note, then grant it to a Public reader. His next save pauses with the draft intact and no recipient names or counts in the response. Reopen and check the warning. Revoke the last additional reader and verify it clears.
- Cancel a visibility tightening, then confirm it: only confirmation ends the grant. Widen and narrow again; the old grant never returns. Repeat the tightening through sync.
- Revoke while Alice stays signed in and retry the same URL. Repeat with suspension, account deletion and a missing grant backend. A restart preserves valid grants.
- Submit concurrent grants, revoke, restart and replay the original grant operation. Access stays revoked. Re-share, then replay the old revoke: the new grant survives. Reject changed input under an old operation ID. Check for duplicate audit events and notices.
- Race a grant with deletion and recreation at the same ID. Test an observed sync deletion, an offline overwrite between scans and an unchanged rescan. Only the unchanged record keeps its grant. A replacement readable by role still does not appear in **Shared with me**.

### 2. Share files and reference pages

- Enable `document` on the dedicated read-only routes. Recheck the parent record's grant on every preview, download, range request and EPUB contents read before serving bytes. Reuse the file rendering in `plugins/studio/src/editor-document-details.ts` only after authorization. An asset digest or copied URL is not authority. Keep the existing Trusted-only document routes and metadata writes unchanged.
- Choose visibility before uploading in Documents. Directory sync preserves non-public visibility in the file’s `.meta.json` sidecar so a fresh import does not make it public. The sidecar never carries grants or sharing keys. An unreadable sidecar blocks import rather than defaulting to public.
- Enable `doc` separately using the note viewer's read-only path. Share one reference page, not its section, sibling pages, linked records or site route.

Check: Alice and a Public recipient can preview and download a granted PDF and read an EPUB's contents. Bob gets the same 404 as for a missing file. Revocation or replacing the PDF at the same path invalidates the old URL in the same session. A metadata update through the editor gains no permission. Grant one `doc` and verify its restricted sibling and site output remain unchanged.

### 3. Search within shared records

- **Shared with me** accepts a same-origin POST with a query and search mode, never a person, grant list or visibility scope. Only the recipient’s current grants contribute candidates. General search stays on ordinary scope.
- Search the title and visible body or extracted file text. The general index includes hidden frontmatter, so semantic search uses the configured embedding provider on reader-visible text instead. Memoize only a bounded set of vectors keyed by the projected content, never access decisions or queries.
- Recheck the session, grants and record versions before returning ranked snippets. The client revalidates displayed results without resubmitting the query. Keep terms out of URLs and browser storage.

Check: Alice finds her shared note by meaning and a PDF by its extracted text. Bob gets no title, snippet or count. A Public reader can search only their grants. Revoking during a search, replacing the file or closing the session suppresses the result. Re-sharing never revives a pending result under the old grant ID.

### 4. Enable private chat

The ordinary agent has tools, memory consumers and browser history that Admins can inspect. Keep `shell/core/src/system/entity-read-tools.ts`, `shell/ai-service/src/conversation-messages.ts` and `interfaces/web-chat/src/message-handlers.ts` on ordinary scope. No grant-dependent text enters those paths.

- `plugins/studio/src/shared-chat.ts` handles a separate same-origin POST for Trusted or Admin readers. Require a configured Chat route and deployment encryption key. Resolve the active person from the session, never from a conversation ID, room or caller-supplied transcript.
- Send only selected reader-visible text, the question and up to eight verified exchanges to the configured writing model. No tools, shared memory, provider continuation IDs, public content, message broadcasts or external actions. Render inert text only.
- Store one encrypted thread per person and account in Studio’s private runtime state. Stamp each question and reply together with `userPermissionLevel` and the union of the original grant IDs behind all source reads and input exchanges. A text summary is a downloadable reply inside that same envelope, not a separate record. The dependencies survive even when the original question leaves the history window.
- Check the current role, grant IDs and record instances for browser history, model input, final delivery and summary downloads. Do not stream an answer before checking. Reject stale tabs and concurrent writes; a late response cannot undo **Clear conversation**. The browser rechecks open history without sending another question and clears it on page hide or session change.

Check: read a granted note privately, then ask for a paraphrase without another retrieval. Revoke, reopen and ask a follow-up. Neither answer, nor a summary or artifact derived from them, may appear in browser history or model input. Repeat with two source grants and revoke only one. Re-sharing must not restore earlier answers. A shared room never receives the personal grant.
