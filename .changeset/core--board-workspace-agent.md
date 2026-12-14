---
"@rizom/brain": patch
---

The brain's agent adds and moves Board cards through the Board's own actions, and `action_item_create` and `action_item_update` are removed. The Board's New card takes a due date, picked with a new `date` form control. A card the agent adds in a conversation records that conversation as its origin, and the Board tells the agent which member its caller is, so a card can be assigned to them.

`workspace_read` and `workspace_run` serve every caller at the level the brain gives them, as other tools do: a chat speaker with no linked account and a local MCP stdio client included. An action records such a caller as its doer. `OperatorCaller` gains `ref`, the caller as the brain knows them.

`workspace_run` runs a single item of an action that Studio runs in one click straight away, as Studio does; a batch, or an action that confirms in Studio, still asks first. When a system tool refuses an action its policy never allows, it points to the workspace tools, and the agent's instructions name them.

Eval criteria can name a list item in a tool argument by its index, such as `inputs.0.dueDate`.
