# Plan: Insights from team channels

Last updated: 2026-11-29

## Status

In progress. Capture and the Studio page are built; capture of insights is on trial. In a configured chat space the channel pickup (`entities/conversation-memory/src/lib/channel-pickup`) turns new messages into action items and decisions, and into insights when a brain sets `captureInsights`. The setting is off by default. What remains is a trial on the team brain and the decision it informs: whether insight capture becomes a default.

## The model

A conversation establishes three kinds of thing, each a claim with a source:

- an **action item**: someone committed to do something;
- a **decision**: the group settled something;
- an **insight**: the group learned or concluded something.

All three record the conversation they came from, the people involved, when it was said, and whether it still holds. The summary is not in this family. It restates what was said, which the conversation database already keeps, and it never had a unit that fit: per conversation it grows without end in a channel, and per day or per topic it serves one reader and fails another. Nothing writes summaries; stored ones stay readable.

## What is built

- **The type.** `insight` is a sibling of `decision` (`schemas/conversation-memory.ts`): the fields the two record about their source are defined once, and an insight names who stated it. It is recorded by hand through `system_create` at `shared` or `restricted` visibility, read into the agent's context from the same space, and listed on the Dashboard.
- **Capture.** With `captureInsights` on, the claim extractor (`claim-extractor.ts`) judges every statement that might be a decision or an insight as one of `decision`, `insight`, `guess`, `action-item`, `undecided` or `recorded`, and keeps the first two. With it off the prompt does not mention insights and reads as it did for decisions alone.
- **Ownership.** An insight the pickup wrote and nobody has edited may be superseded by a later finding, as a decision may; one a person has edited is never changed. Undo deletes only one that is still the pickup's own.
- **Evals.** Five insight cases (`evals/test-cases/channel-insight-*.yaml`) beside the nine for decisions: a conclusion reached over several messages, none for chatter or an unconfirmed guess, a decision stays a decision, a task stays a task, and a finding that overturns a recorded insight.

## The trial

1. Turn `captureInsights` on for the team brain, in its conversation-memory configuration.
2. Let it run for two weeks of ordinary use of the team's channels.
3. Review every insight it recorded, and every Undo, with the people in those channels.

The criterion is whether the captured insights are ones a team member would have saved. Three outcomes are possible: capture becomes the default, stays opt-in, or is removed, the type staying for insights recorded by hand.

What to look for:

- insights that restate a decision or an action item the same batch recorded;
- one finding recorded as two insights;
- guesses recorded as findings;
- findings the team relied on that were not recorded.

## Studio

Decisions and insights are two file lists in the Library, read and edited like notes. They get one page, Memory, under Home beside the Board, drawn in [the mockups](./conversation-insights-mockups.html). People open it for two reasons, and the page is built for those two:

- **To catch up.** It opens on what is new since the reader was last there, by channel, with everything earlier below by date.
- **To look something up.** A search answers with what holds now, then how the team got there (what was found in the same conversation, what it replaced, the work that follows), and last what no longer holds.

An entry opens on what was decided and where it came from, not on its frontmatter. Nothing waits for approval: the channel was told when each entry was picked up, and Undo was there. The mockups also draw a review step, in which each picked-up entry is kept or dismissed; it is not built.

The page is a Studio workspace registered by conversation-memory (`lib/studio/memory-workspace.ts`, `section: "home"`, open to trusted members), drawn with the host's blocks as the Board is. It lists decisions and insights by date, filtered by kind, channel and standing, and an entry opens with its text, its people, where it came from, whether it still holds, and what it replaced or was replaced by. It remembers when each member last opened it, in runtime state, and marks and counts what was recorded since; the host tells a loader whether a person opened the page or the navigation is counting its badge (`reading`), and only the first is a visit. A search, a text field the host's query block gained for it, answers with what holds first and what no longer holds last, and offers to carry the question into Chat for what a search cannot answer. A row says what its entry replaced, and an opened entry shows what else the brain picked up from the same stretch of conversation: the decisions and insights that hold and the cards made, within twenty messages. That is read from the ids the pickup writes, which name the conversation and the message, so the pickup stores nothing more for it.

A notice that could not be posted is the one thing about decisions and insights that reaches the Inbox (`lib/channel-pickup/notice-inbox.ts`, source `channel-notices`): the item names the channel, shows what the notice would have said, opens Memory on that channel's entries, and is cleared by posting it. The pickup still retries on the next batch and at startup.

## Open questions

- **Stored summaries on disk.** A summary is read-only through the action tools, but directory sync imports an edited summary file whose body still parses. Whether sync should refuse changes to system-maintained types is undecided.
- **`decision-record` in `team-posture-capabilities.md`.** That parked item describes decision logs with rationale. Whether it is still a separate type now that decisions are picked up and recorded by hand is undecided.
