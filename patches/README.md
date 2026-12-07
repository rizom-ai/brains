# Release-tooling policy patch

`@changesets/assemble-release-plan@7.0.0` intentionally changed peer-dependent bumps. This repository retains its reviewed Changesets 2 policy: a minor or major peer release causes a major dependent bump unless the existing `onlyUpdatePeerDependentsWhenOutOfRange` option excludes it. Patch releases retain their normal range-based behavior.

The version-pinned Bun patch restores only that predicate; it is not a vulnerability suppression or a runtime dependency patch. Both the repository planner and the actual Node CLI must load the patched package. Any tooling upgrade must reassess/rebase this patch, run the peer-policy controls in `scripts/release-lane.test.ts`, and validate a clean frozen installation.

Prerelease history is migrated separately by `packages/build-tools/src/prerelease-history.ts`. Checks are read-only. A version operation validates existing history, exclusively moves consumed Markdown into `.changeset/pre/`, and atomically commits the new `pre.json` shape last. Failures roll back moved files without overwriting existing data. The transition accepts the repository's current legacy state only to perform this one-time data migration; it does not restore the removed Changesets config API.

Core/site queues remain separate. Stable exit remains one coordinated core operation, with the site version operation deferred. Local fixture tests do not establish publication, registry authentication, live runtime behavior, or deployment safety.

# Matrix adapter direct-room patch

`@beeper/chat-adapter-matrix@0.2.0` has no `isDM`, which the Chat SDK asks synchronously to route a message to its direct-message handlers, and it does not record a room it joins from an invite marked `is_direct` in the bot's `m.direct` account data, as Matrix clients do. Together they made every direct message from a person reach the brain as an unmentioned room message, which the routing policy ignores.

The version-pinned Bun patch adds both, and one hook: joining a direct invite records the room under the inviter in `m.direct` and in an in-memory set, so a message that arrives before the account data syncs back is already known, and `isDM` answers from that set and the cached `m.direct`. `inviteAutoJoin.accept` decides each invite in place of the fixed inviter allowlist, so `@brains/chat` can accept a trusted peer's bot without a restart. The lockfile and the version-keyed patch hold the adapter at 0.2.0. An upgrade must rebase or drop this patch and keep the direct-message tests in `interfaces/chat/test/matrix.test.ts` and a live direct message against a homeserver passing.

The patch also adds an `encryption` option: a function the adapter calls when it initializes, after the brain has answered with the bot's credentials, returning the device for this start and the recovery key of the bot's encryption. The adapter is built before those arrive. When the function answers, the adapter turns encryption on with its crypto store in memory, and logs in as that device. A session kept for another device is not reused: its device would come back with new keys, which Matrix apps reject. Since the device is fresh each start, the adapter keeps no session for it and removes one kept before, so no live access token sits in the brain's state. An upgrade must keep the encrypted-chat test in `interfaces/chat/test/matrix.test.ts`, the saved-session tests in `interfaces/chat/test/matrix-adapter-session.test.ts` and an encrypted direct message against a homeserver passing.

# StyleX media-query tokenizer end-of-input patch

`@stylexjs/babel-plugin@0.19.0` parses media query keys with a token list that asks the tokenizer `endOfFile()` before taking the next token. Under Bun 1.4's optimizing JIT, after enough parses in one process, `endOfFile()` can answer false where the next token is already the tokenizer's EOF token. The parser then rejects a valid query such as `@media (min-width: 901px)`, and the plugin reports "Invalid media query syntax" for whichever file it compiles next. Which test file fails depends on how many queries ran before it, and the tests pass with `BUN_JSC_useFTLJIT=0`.

The version-pinned Bun patch treats an EOF token as the end of input in the token list's `consumeNextToken` and `peek`, in both the Node and browser bundles. Where `endOfFile()` answers correctly an EOF token never reaches those paths, so the patch changes nothing there. An upgrade of StyleX or Bun must rebase or drop this patch and run Studio's test files one at a time.
