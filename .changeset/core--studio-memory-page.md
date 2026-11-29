---
"@brains/conversation-memory": patch
"@rizom/brain": patch
---

Studio gets a Memory page under Home, beside the Board, for trusted members. It lists what the brain's channels decided and found out, newest first, filtered by kind, channel and whether it still holds. An entry opens with its text, who decided or stated it, where it came from, and what it replaced or was replaced by. The page marks what was recorded since each member was last there and counts it in the navigation.

An entry shows how the team got there: what it replaced, and the insights, decisions and cards picked up from the same stretch of conversation.

A pickup notice that could not be posted in its channel becomes an Inbox item, cleared by posting it.

Memory can be searched: the answer leads with what holds and ends with what no longer does. A Studio workspace's query block takes an optional `search`, one text field written to the query when the person submits it.

A Studio workspace's loader is told why its data is read (`reading`: `"page"` when a person opened the workspace, `"navigation"` when the host counts its badge or lists its attention), so a workspace that remembers a visit records one only for the page.
