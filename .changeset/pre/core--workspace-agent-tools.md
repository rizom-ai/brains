---
"@rizom/brain": patch
---

The brain's agent reads and works Studio workspaces in chat through two new tools. `workspace_read` lists the workspaces the person may open and returns one workspace's data, its filters and the actions they may run. `workspace_run` runs one action on up to 50 items with a single confirmation that lists every item. Runs go through the workspace's own actions, so its permissions, lifecycle steps and confirmations hold as they do in Studio. An item whose prepared confirmation changed since it was confirmed is skipped, and one that fails does not stop the rest.

A workspace action can be kept from the agent with `agent: false`. The actions whose result is a credential are kept from it: the Matrix recovery key, passkey and invitation setup links, and Matrix account linking. A workspace loader is told `reading: "agent"` when the agent reads it. The Inbox then leaves out an item's original text, and Memory records no visit.

A confirmed tool run now receives whether its caller is the anchor, as the request that asked for it did.

An Inbox action its source confirms no longer runs from a request that leaves out its confirmation: it runs only through the prepared confirmation.
