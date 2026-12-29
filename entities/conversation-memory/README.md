# Conversation Memory Plugin

`@brains/conversation-memory` reads and evaluates durable team memory entities.

## Model

The package owns four conversation-derived entity types. Three are the records it writes today:

- `decision` — first-class decisions with provenance and status
- `insight` — what a conversation learned or concluded, with provenance and status
- `action-item` — first-class follow-up work with provenance and lifecycle status

The fourth, `summary`, is legacy: narrative memory, one markdown entity per conversation, written by the removed summary projector. It stays registered so stored summaries still read.

In a chat space the brain is configured for, and in the Matrix rooms it keeps for the team and for people groups, the channel pickup turns new messages into action items and decisions, and into insights when `captureInsights` is set: a job per conversation, woken by each stored message, reads the messages past a bookmark in runtime state and writes what it finds under ids derived from the source message. Only what the team says is a source, for records and for proposed comments: the chat interface marks each stored message that is all the team's words (`source.fromTeam`). In a place only the team reads that is everyone's; where guests read too, it goes by each person's own level and not by what the space grants. The pickup neither cites nor shows the model any other message, nor what the brain answered after one, since an answer can repeat it. A message stored without the mark, by an earlier version, counts as the team's when the level it was stored at shows that only the team read along, and else as a guest's. A later message that overturns a decision the pickup wrote and nobody has edited marks it `superseded` and names the decision that replaced it. What a batch added is announced in the space in one notice. On Discord and Slack each line has an Undo for team members: a person linked to the brain at Trusted level or above, or an account the brain's configuration trusts (under `admins`, `anchors` or `trusted`, or by a rule). Writing in a configured space, which trusts everyone there, is not enough; the chat interface checks this and tells anyone else so. A Matrix notice is plain text without one, except that Studio shows the Undo on a project room's notice; elsewhere in Matrix an admin deletes the record in Studio, from the Memory page through Edit, and a card can be dropped on the board. An Undo takes back a card the board has not touched or a decision nobody has edited, and the pickup never writes it again. What it finds in a group's room is restricted and shared with that group. A decision can also be recorded by hand through `system_create`, at `shared` or `restricted` visibility. Nothing writes summaries; stored ones remain available to retrieval, agent context, dashboards, templates and datasources.

`captureInsights` is off by default and on trial on `rizom-team` since 2026-11-28, reviewed after two weeks with the people in its channel. The criterion is whether the recorded insights are ones a team member would have saved, watching for insights that restate a decision or action item, one finding recorded twice, guesses recorded as findings, and findings the team relied on that were not recorded. The review decides whether capture becomes the default, stays opt-in, or is removed, the type staying for insights recorded by hand.

## Memory in Studio

The package registers a Studio page, Memory, under Home beside the Board, open to trusted members. It lists the decisions and insights the reader may see, newest first, those that still hold unless everything is asked for, filtered by kind and channel. An entry opens with its text, who decided or stated it, where it came from, whether it still holds, and what it replaced or was replaced by. A notice the brain could not post in the channel becomes an Inbox item, cleared by posting it; the item opens Memory on that channel, on the notice's first decision or insight. A row says what its entry replaced, and an opened entry shows what else was picked up from the same stretch of conversation (the decisions and insights that hold, and the cards made), read from the ids the pickup writes. A search answers with what holds first, best match first, then what no longer holds, and offers "Ask the brain about this", which opens Chat with the question in the composer. The page remembers when each member last opened it: what was recorded since is marked New and counted beside Memory in the navigation, and stays marked while the member looks around on the same visit.

The agent reads the same with `conversation-memory_list`, trusted members and up: the same filters, search and opened entry, limited to what the caller may see. It marks nothing as seen.

## Records

A decision and an insight are a heading and its text. Their metadata states where they came from (`conversationId`, `channelId`, `channelName`, `interfaceType`, `timeRange`), whether they still hold (`status`: `active` or `superseded`, with `supersededBy` naming what replaced one), and who was involved (`decidedBy` or `statedBy`, and `mentionedBy`). Action item metadata comes from `@brains/action-items`; the `action-board` add-on works the cards.

The plugin's config sets `captureInsights` (default `false`) and `memoryVisibility`, the visibility of what the pickup writes (default `restricted`; `private` reads as `restricted`).

## Legacy summaries

Nothing writes a summary. A stored one is read-only (no create, update, delete, extract or publish), stays out of projections, and is still read by retrieval, agent context, the recent-memory widget, the summary templates and the summary data source. Its body is a list of entries, each with `title`, `summary`, `timeRange.start` / `timeRange.end`, `sourceMessageCount` and `keyPoints`.

## Memory retrieval

`ConversationMemoryRetriever` is the explicit retrieval contract for using conversation memory as context. It accepts a query plus either a conversation id or an interface/channel pair, scopes results to that same conversation space by default, and returns ranked memory with conversation, space, timestamp, and score provenance. Cross-space retrieval is opt-in with `includeOtherSpaces`.

The plugin registers an agent-context provider so relevant same-space decisions, insights, action items and stored summaries can be injected into the agent turn with provenance. Eval handlers expose both layers:

- `retrieveMemory` tests the retrieval contract directly.
- `buildAgentContext` tests the injected agent-context payload.

## Validation

```bash
bun run typecheck
bun test
bun run lint
```
