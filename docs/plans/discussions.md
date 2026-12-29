# Plan: Discussions

## Status

Phases 1 and 2 built: `@brains/discussions` and `@brains/hacker-news`, catalog-only. Not yet enabled on any brain. Phases 3–5 not started.

A brain does not know when people discuss its work elsewhere. A Show HN for paperstage.tech, a Reddit thread about a yeehaa.io essay, comments under a LinkedIn post: the Anchor finds them by checking each site by hand, or not at all. Studio's traffic view shows `news.ycombinator.com` as a referrer, but not which thread, what it says, or whether someone asked a question.

## Context

- **Nothing listens today.** No plugin reads HN, Reddit, webmentions or social replies. `entities/social-media/src/lib/linkedin-client.ts` only publishes. `plugins/linkedin-import` imports the owner's own profile. The atproto Jetstream consumer only refreshes peer agent cards; other inbound content is open in `docs/plans/atproto-integration.md`.
- **The Inbox aggregates, it does not store.** `plugins/unified-inbox` keeps no store of its own. Plugins register an `InboxSource` (`runtime.inboxSource`) that lists their open items, with optional `resolveDetail` for bounded plain text read on demand and `act` for actions such as Done. Studio, the Dashboard widget, `inbox_list` and the daily digest read from these sources.
- **Email is the precedent for inbound content.** `interfaces/email` polls IMAP and sends the `email:inbound` bus command (`shared/contracts/src/inbound-email.ts`). `plugins/email-workflows` answers it, writes a restricted `mail-item` entity, and lists it in its Inbox source. The message body is read live in `resolveDetail` and never persisted.
- **Platforms already have homes.** LinkedIn lives in `entities/social-media` (client and token). Anything that reads LinkedIn comments belongs there, not in a second LinkedIn client.
- **Scheduling.** Recurring checks run at most daily (`RecurringCheckCadence = "daily" | "weekly"`). Sub-daily work uses the scheduler backend's `scheduleInterval`, started in `ready` and stopped in `onCleanup`, as `plugins/content-pipeline` does. `context.runtimeState` holds cursors.
- **HN's APIs are read-only.** Algolia HN Search (`hn.algolia.com/api/v1`, no key) finds stories by URL (`search_by_date?query=<domain>&restrictSearchableAttributes=url&tags=story`), comments by text (`tags=comment`, each hit carrying `story_id`), filters by time (`numericFilters=created_at_i>…`), and returns a whole thread with `items/<id>`. HN has no API for posting or replying.

## Goal

When a thread somewhere discusses one of the brain's domains, it appears in the Anchor's Inbox within about fifteen minutes: where it is, its title, points and comment count, and what is new since the Anchor last looked. Opening it shows the thread's comments. Marking it Done quiets it until new comments arrive. Sources are added per platform without changing the core.

## Non-goals

- **Replying from the brain.** Posting stays on the platform. Drafting replies from the brain's notes is a later phase, building on `docs/plans/email-reply-drafts.md`.
- **Keyword listening.** Phase 1 matches the brain's domains, not arbitrary words or names. Matching a product name (for example "Paperstage" without a link) is an open question.
- **Storing third-party comments.** Comment text is read live, as email bodies are (see Decisions).
- **Analytics.** Points and comment counts are shown, not charted.

## Decisions (proposed)

- **`discussions` owns the capability.** A compound package `plugins/discussions` (entity under `src/entity/`, service beside it): the `discussion` entity, the Inbox source, and the answer to the `discussion:observed` contract. It knows no platform.
- **Sources push through a bus contract.** `shared/contracts/src/discussion.ts` defines `discussion:observed` (request, one owner): `{ source, sourceName, externalId, url, title, author?, matchedUrl, createdAt, points?, commentCount, latestCommentAt? }`, plus `discussion:detail` (collect), which `discussions` asks of every source when the Anchor opens a thread; the thread's own source answers with its comments and the others with none. A source polls on its own schedule and sends an observation for every new or changed thread. `discussions` answers, upserts the entity, and decides whether it is Inbox-worthy. Same shape as `email:inbound`.
- **Each platform contributes its source from its own home.** HN has no home, so a small `plugins/hacker-news` package owns the Algolia client and the HN source. Reddit later gets its own package. LinkedIn comments, if LinkedIn allows reading them, come from `entities/social-media`, next to its client.
- **The entity holds the thread, not its comments.** `discussion` stores source, external id, url, title, author, matched url, created, points, comment count, latest comment time, and `seenCommentCount` (what the Anchor has seen). Visibility is private: it is the Anchor's attention list, not public content. Comment text is fetched through `discussion:detail` when the thread is opened and is not persisted.
- **Inbox semantics.** A thread is open when it is new, or when `commentCount > seenCommentCount`. Title: "<source>: <thread title>". Summary: points, comments, "N new". Actions: **Done** sets `seenCommentCount` to the current count; **Dismiss** mutes the thread permanently. Detail lists the newest comments (author, time, text), bounded as the Inbox requires.
- **HN source behavior.** Every 15 minutes: search stories whose URL contains a configured domain, and comments that mention one, newer than the cursor in `runtimeState`. A match is kept only if its URL's host is the domain or a subdomain (Algolia's URL search is a token match). A comment hit reports its story (`story_id`). Threads younger than seven days are refreshed every tick through `items/<id>` (points, comment count, latest comment), so a live Show HN updates while it matters. Older threads are refreshed daily for another three weeks, then left alone.
- **Configuration.** `hacker-news: { domains: [...], intervalMinutes: 15 }`. The brain's own domain is included by default; `domains` adds others (yeehaa.io adds `paperstage.tech` and `rizom.ai`). Both packages are catalog-only, enabled per brain with `add:`.

## Phases

1. **Walking skeleton: HN stories in the Inbox.** The `discussion:observed` contract; `discussions` with entity, answer, and Inbox source (Done and Dismiss); `hacker-news` with story search by domain on an interval and the cursor. Catalog entries in `packages/brain-cli/src/model/canonical-brain.ts`. Enabled on yeehaa.io for `yeehaa.io`, `paperstage.tech` and `rizom.ai`. Done when a story linking one of those domains appears in yeehaa.io's Inbox.
2. **Live threads.** Refresh of young threads (points, comment count, "N new"), comment mentions that point to a story, and `discussion:detail` so opening a thread shows its newest comments.
3. **Reddit.** A `reddit` package as the second source, which tests that the contract is platform-free.
4. **LinkedIn comments.** First confirm whether reading comments on the member's own posts is possible with the `social-media` app's scopes; it likely needs a restricted permission (`r_member_social`) granted only to approved partners. If it is not possible, record that and stop.
5. **Answering.** Draft a reply from the brain's notes for a thread, building on the reply-drafts plan. Posting stays manual.

## Open questions

- **Name matches without a link.** Also match a product name ("Paperstage") in titles and comments? It catches more discussion and more noise. Proposed: domains only in phase 1; decide after a week of real data.
- **Digest.** Should new threads also reach the daily digest, or only the Inbox? Proposed: the Inbox source is enough; the digest already reads it.
- **Own submissions.** Threads the Anchor posted (the Show HN) are listed like any other, since their comments are what need answering. Confirm that is wanted.

## Validation

- Unit, `hacker-news`: host matching (domain, subdomain, lookalike rejected), cursor advance, comment hit resolving to its story, refresh window, Algolia failure leaves the cursor unchanged. Fetch is injected and mocked.
- Unit, `discussions`: upsert by `(source, externalId)`, open/closed by `seenCommentCount`, Done and Dismiss, detail bounded and requested from the right source.
- Contract test: a fake source sends `discussion:observed` and the item appears in `inbox_list`.
- On a test app: point `hacker-news` at a domain with known HN threads (for example `github.com/hakimel/reveal.js`) and see them in the Studio Inbox with points, comments and detail.
- On yeehaa.io: the Paperstage Show HN appears in the Inbox and its comment count follows the live thread.
