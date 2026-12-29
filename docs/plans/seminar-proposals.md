# Plan: Seminar proposals — a visitor proposes a question, the owner holds the seminar

## Status

Proposed 2026-11-30; shape, availability and the button decided with the owner the same day. Nothing is built.

## Goal

A visitor to a brain that holds seminars can propose a question for one. The proposal lands in the owner's Inbox. Nothing is asked of the peers and nothing is published until the owner accepts, and then the seminar is held as the owner holds any other: a draft the owner reads and publishes.

## Non-goals

- Seminars started by visitors. The owner starts every seminar; a proposal is a request, never a trigger.
- Every question asked on the Ask page becoming a proposal. A proposal is the visitor's explicit act.
- Any guest write through chat. The guest turn keeps its read-only tools and its answers carry no actions ([web-chat README](../../interfaces/web-chat/README.md)).
- Telling the visitor what became of a proposal. A seminar that is held and published appears among the seminars.
- Proposing where public Ask is closed. The button exists only while the guest box is served.
- A page of its own or a field to fill in. The visitor proposes the question just asked, with one click.
- Checking a proposal against the recorded conversation. The page sends the question's text; a proposal nobody asked costs nothing until the owner accepts it.

## What exists today (fact-check)

- **Guest answers.** The guest box renders an answer's text, its sources and an "asked before" marker, and nothing else: only bounded source projections cross to a visitor, "never actions, approvals, attachments or raw provenance" (`interfaces/web-chat/src/guest-http.ts`). A guest turn may call four read tools and none that writes (`shell/ai-service/src/guest-execution.ts`).
- **Public writes.** The forms engine (`@brains/forms`, run by `@brains/contact` and `@brains/quiz`) is the one guarded public write: origin and same-site checks, bounded bodies, a honeypot, per-network and global limits, single-use tokens and retry deduplication. A submission becomes an admin-only entity of its target's type, stored by the package that owns the type.
- **Inbox.** The Inbox is a registry of sources that are listed on demand; nothing pushes an item into it. A service plugin registers one with `runtime.inboxSource`, whose items carry up to ten actions and whose `act` runs with the plugin's own runtime. The forms engine's own source offers a single "Done" action (`shared/forms/src/inbox.ts`).
- **Holding a seminar.** `seminar_hold` is the owner's tool; it queues the `seminar:hold` job with a question and a language, tried once (`entities/seminar/src/tools/seminar-hold.ts`).
- **Whether Ask is open.** Web Chat records whether it serves the guest box in the shared state `askBoxAvailabilityState`; the seminar site's Ask page reads it through `homepageChatAvailable` and says "not open yet" while it is closed.

## Flow

1. A visitor asks a question on the Ask page and reads the answer.
2. Under the answer a button appears: "Propose this as a seminar". The page shows it when the box reports a finished answer, and it carries the question the visitor asked.
   - While public Ask is closed there is no box, no button, and the route it posts to answers 404.
3. One click posts the question through the forms engine: the form is the guarded way in, never a page the visitor sees.
   - A submission that is empty, too long, over the form's limits, or made while the brain already holds its cap of open proposals is refused, and the button's place says so plainly.
   - An accepted submission turns the button into: "Proposed. If it is taken up, it will appear among the seminars."
4. The submission is stored as a `seminar-proposal`: restricted, not searchable, never model input, holding the question, when it came and `status: new`.
5. The Inbox lists open proposals from a source of the seminar plugin, each with two actions.
   - **Hold it** queues `seminar:hold` with the proposal's question and the brain's language, as the owner, and removes the proposal. The seminar is a draft; the owner reads and publishes it as today. A seminar that fails to hold leaves no proposal behind: the owner holds it again with `seminar_hold`.
   - **Decline** asks to confirm, then deletes the proposal.
6. The visitor hears nothing further.

## Decisions

- Explicit proposals only, offered on the Ask page (owner, 2026-11-30).
- Proposing follows public Ask: no form and no link while the guest box is not served (owner, 2026-11-30).
- A button under the answer, no separate page; the page sends the question's text and the server does not look it up in the conversation (owner, 2026-11-30).
- No notice to the visitor. (Not yet confirmed with the owner.)
- At most 50 open proposals; the seminar is held in the language the brain's seminars are held in. (Not yet confirmed with the owner.)

## Phases

### Phase 1 — a proposal reaches the Inbox and becomes a seminar

- `seminar-proposal` type in `@brains/seminar`, with its stored-form fixtures
- the form on the forms engine, as a route that takes the post and renders no page, served only while `askBoxAvailabilityState` says the guest box is served
- the Inbox source with Hold it and Decline
- run on the `seminar` test app with the local guest preset: post a proposal to the route, hold it from the Inbox, decline another

### Phase 2 — the door

- the button under a finished answer on the seminar site's Ask page, and what it says once pressed or refused
- `suspicion.rizom.ai` once its owner opens public Ask

## Risks

- A queue of proposals is a public surface for abuse text. The cap, the forms engine's limits and the record's restricted, non-searchable storage bound it; a proposal's text reaches a model only when the owner chooses Hold it.
- An accepted proposal spends what a seminar spends. Only the owner accepts.
