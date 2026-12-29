---
"@rizom/brain": patch
---

The brain's agent reads the Inbox with its own tool, `unified-inbox_list`: the open and high-urgency counts per source and a page of items, each with its source and item ids and the actions its source offers, never an item's original text. Asked for the Inbox, the agent no longer has to find it among the Studio workspaces first.

A tool called over MCP or by the brain's agent now parses its input once: a transform in a tool's input schema no longer runs twice.
