# @brains/paperstage-intake

Paperstage's try-it page, on the forms engine (`@brains/forms`). A brain with the `paperstage` capability adds it as `paperstage-intake`; claim alerts go through `notifications`. The decisions behind it are in [`docs/plans/paperstage.md`](../../docs/plans/paperstage.md).

- `/paperstage/new`: anyone pastes a markdown outline (at most 60,000 characters) and is sent to the new paperstage's page.
- `/paperstage/<key>`: the pasted paperstage, rendered at request time, text only, `noindex`. Its record is a restricted `paperstage` entity (`paperstage-paste-<key>`), so no site build lists it.
- `/paperstage/claim`: a visitor leaves an email to keep their paperstage. The claim is a restricted `paperstage-claim` record, an Inbox to-do that alerts the owner, and the paperstage no longer expires.
- Unclaimed paperstage expire after 30 days; the engine's daily maintenance deletes them.

Two form services: `paperstage-paste` (target `paperstage`, owned by `@brains/paperstage`, so it runs after it) and `paperstage-claims` (owns `paperstage-claim`).

From this package: `bun test` and `bun run typecheck`.

## Answering on stage

A third service, `paperstage-answer` (its own capability): `/paperstage/answer` lets a signed-in presenter (trusted or admin) ask a question during a showing and get one detail screen written from the brain's notes, stored nowhere. Public notes only on a public paperstage; five answers per showing an hour, each charged to the day's spend cap.

## What it may spend

Drawing a piece or a strip, writing an outline and answering on stage are paid model calls. The day's spend cap is the brain's one bound on them: the brain charges each call to its UTC day at a measured cost (`PAID_CALL_COST_MICRO_USD` in `src/spend.ts`: a piece $0.055, a strip $0.045, an outline $0.005, an answer $0.001) and refuses every paid call, as rate-limited, once the day's cap is spent. Each asker also has an hour, so one visitor cannot spend the whole day:

- drawing: six per network an hour;
- writing: six per network an hour;
- answering: five per showing an hour.

Both are kept in the brain's runtime state, so a restart remembers them and every process shares them. The cap is $5 a day unless the owner sets another in `brain.yaml`:

```yaml
plugins:
  paperstage-intake:
    spend:
      dailyCapUsd: 2
```

Answers hold to the cap the intake set that day.
