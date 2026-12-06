# @brains/storyfold-intake

Storyfold's try-it page, on the forms engine (`@brains/forms`). A brain with the `storyfold` capability adds it as `storyfold-intake`; claim alerts go through `notifications`. The decisions behind it are in [`docs/plans/storyfold.md`](../../docs/plans/storyfold.md).

- `/storyfold/new`: anyone pastes a markdown outline (at most 60,000 characters) and is sent to the new storyfold's page.
- `/storyfold/<key>`: the pasted storyfold, rendered at request time, text only, `noindex`. Its record is a restricted `storyfold` entity (`storyfold-paste-<key>`), so no site build lists it.
- `/storyfold/claim`: a visitor leaves an email to keep their storyfold. The claim is a restricted `storyfold-claim` record, an Inbox to-do that alerts the owner, and the storyfold no longer expires.
- Unclaimed storyfold expire after 30 days; the engine's daily maintenance deletes them.

Two form services: `storyfold-paste` (target `storyfold`, owned by `@brains/storyfold`, so it runs after it) and `storyfold-claims` (owns `storyfold-claim`).

From this package: `bun test` and `bun run typecheck`.

## Answering on stage

A third service, `storyfold-answer` (its own capability): `/storyfold/answer` lets a signed-in presenter (trusted or admin) ask a question during a showing and get one detail screen written from the brain's notes, stored nowhere. Public notes only on a public storyfold; five answers per showing an hour, forty an hour in all.
