---
"@rizom/brain": patch
---

When the brain's agent asks `workspace_read` or `workspace_run` for a workspace that does not exist, such as "Inbox" instead of `unified-inbox:inbox`, the error names the workspaces the caller may open, so the agent reads the one it meant instead of giving up.
