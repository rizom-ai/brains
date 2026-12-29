---
"@rizom/brain": patch
---

The brain's agent acts on Inbox items with its own tool, `unified-inbox_act`: one of an item's actions, as `unified-inbox_list` lists them, on up to 50 items with one confirmation for the batch. An item that changed since it was confirmed is skipped, and one that fails does not stop the rest. The Inbox no longer appears in `workspace_read` or `workspace_run`.
