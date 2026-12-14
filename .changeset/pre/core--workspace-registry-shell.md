---
"@rizom/brain": patch
---

Workspaces belong to the brain now, not to Studio. Every brain keeps its workspaces and offers `workspace_read` and `workspace_run`, so a brain without Studio, such as a core-only one, reads and works its Inbox and other workspaces in chat too. Studio, when installed, draws the same workspaces at their URLs.

Like every workspace, the Inbox is read through these tools for a signed-in person. An Admin MCP client that acts for no account, such as stdio on a headless brain, still reads it with `inbox_list`.

A plugin's workspace registration answers its Studio URL only when Studio is installed. The `studio:register-workspace` and `studio:unregister-workspace` bus contracts are removed: a plugin registers through `context.studio`, and Studio reads the brain's workspace registry.
