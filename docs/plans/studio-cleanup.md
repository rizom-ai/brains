# Studio Cleanup: show what can go and what stays

**Approved and implemented for review.** Open the [interactive mockup](./studio-cleanup-mockup.html) in a browser. All examples are fictional. In Studio, Compare opens both documents for inspection. Saved conversations block removal without exposing private conversation details.

## The change

Replace the list of internal reasons with decisions. When I open **Brain → Upkeep → Cleanup**, I should know what I can remove, what I will keep and why. I shouldn't need to understand how the brain stores a document.

| What I see                                                    | What I can do                                                             | What stays                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Older copies with a newer file and no known use in this brain | Compare dates and contents, select some or all, review and remove         | The newer file, source and every unselected copy                |
| Failed attempts that produced nothing                         | Retry one if available, or remove its empty entry after confirmation      | Original input, completed work and any attempt we cannot verify |
| Older copies still in use                                     | See readable uses and review a newer attachment for one social post draft | Both files, published posts and all other references            |

Don't include superseded notes, decisions, insights or submitted applications. They belong in the library and history. Omit empty sections. If nothing needs attention, say so, even if protected copies remain. If checks are incomplete, say **“We couldn't check every file”**, not **“Nothing to clean up.”**

## Review the mockup

1. Compare an old PDF with the one that will stay. Select two files, choose **Review removal**, then cancel. Nothing changes. Confirm instead to see an itemized result.
2. Choose **Sample data → New link during removal**, select both files and confirm. The first selected copy is now linked from a draft. Show what was removed and what was kept, with a way to see why. Don't silently substitute a different file.
3. Review failed attempts. Try retrying one and removing the other. Open **See where used**. The mockup shows the original read-only list. In Studio, **Use newer copy…** also lets you review a draft attachment. Cancel to keep it as is or confirm **Update draft**.
4. Choose **Sample data → Nothing to clean up** or reset the examples. The menu is for this prototype only.

## Safeguards

- **Nothing selected on entry.** Select all means only the eligible files shown on this page. Show the exact names, dates and count again before permanent removal. Never use a blanket “delete everything matching this filter” command. Warn that links outside the brain cannot be checked. Don't promise undo or disk savings.
- **Protect more than the viewer can see.** Only show accessible entries, comparisons and uses. Check all visibility scopes, including saved chats and shares. A hidden reference blocks deletion without revealing a private title, count or address. If a check fails, keep the file. Recheck admin access and per-record authority at action time.
- **An old date is not evidence.** Reuse the automatic retirement rules: verify generated version provenance, matching source, format and visibility, a strictly newer completed replacement and both revisions. Protect uploads, fixed names, authored descriptions, shares, groups, dependents, frozen records and ambiguous cases. Never rewrite links during removal. Existing automatic retirement means this list may often be empty, e.g. until a previously referenced file loses its last link.
- **Replacement is separate from removal.** Require an editable social post draft with one matching attachment and no publication markers. Compare both files and name the draft before confirmation. Recheck access and audience, then check the draft and both files’ revisions and creation times in the write transaction. Keep attachment order, text, other links and both files. Queued, failed and published posts are read-only here.
- **A failure is not evidence either.** Require private proof that a generation created an empty entry, failed and was never edited. Never remove a failed delivery, publication, upload, completed file or unverified legacy failure. Require no active retry. Offer retry only when the original command is authorized and replayable; disclose cost and confirm before starting it. Report “Retry queued”, not success.
- **Approved:** an admin may remove an eligible empty attempt before day 30. Manual removal waives only the waiting period. Automatic expiry stays at 30 days from failure.

## Implementation

**See where used** lists five readable entries at a time for each file. **Show more uses** resumes after the last entry by ID and type. The server rechecks the admin, access and both file versions on each page. Only readable entries determine whether another page is available. A continuation can be retried but cannot authorize a change.

The server issues single-use action tickets that expire after ten minutes. Retry is limited to the original user’s recent Studio note refinements with a verifiable stored request and readable, current sources. Other failures do not provide enough information for safe replay. The generation command asks for fresh approval and checks the failed entry again.

The entity transaction checks record references, edits and dependents. Before deleting, it reserves the local chat and job databases in that order and rechecks saved messages, attachment cards and pending or processing job payloads. The reservations prevent writes until the entity transaction commits or rolls back. They are released before notifying subscribers. If either check cannot be secured, the item stays. This protects references saved before deletion, not links created afterward or outside the brain.

1. **Read model.** Replace the heuristic inventory in `plugins/studio/src/cleanup-workspace.ts` with a permission-filtered, paged assessment from the service layer. Factor common checks from document retirement, entity deletion and generation retention. Return friendly names, dates, readable previews and opaque review references. Keep raw markers and private blockers server-side. No unrestricted entity delete route.
2. **Actions.** Add typed, bounded, actor-bound review and confirmation requests. Bind each to the reviewed IDs and revisions. Use the guarded deletion path per item, with a fresh transactional entity check. Hold the chat and job checks through commit for both removal and retry. Make repeat submissions harmless. Report removed, kept and unverified results separately; on a timeout refresh before retrying.
3. **Studio.** Use the existing shell, permissions, theme and confirmation components. Preserve selection on cancel, clear stale selections after a result and announce the outcome. On phones keep each file's two dates together; never hide what stays. Connect retry separately from removal. Update the Studio guide when shipped.
4. **Acceptance.** Test inaccessible references, edited files, changed replacements, active retries, unknown failures, partial results, loss of permission, double submission and an unavailable check. Check keyboard navigation, screen-reader labels, mobile layout and both Studio themes. Use disposable fixtures; no removal tests on live brains.

Related: [original artifact lifecycle and automatic safeguards](./old-artifacts.md).
