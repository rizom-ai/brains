---
"@rizom/brain": patch
---

The Board's New card takes a due date, picked with a new `date` form control. A card the brain's agent adds in a conversation through the Board records that conversation as its origin, and the Board tells the agent which member its caller is, so a card can be assigned to them.

`workspace_run` runs a single item of an action that Studio runs in one click straight away, as Studio does; a batch, or an action that confirms in Studio, still asks first. When a system tool refuses an action its policy never allows, it points to the workspace tools, and the agent's instructions name them.

Eval criteria can name a list item in a tool argument by its index, such as `inputs.0.dueDate`.
