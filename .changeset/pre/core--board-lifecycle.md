---
"@brains/plugins": minor
"@brains/action-board": patch
"@brains/studio": patch
"@rizom/brain": patch
---

The board declares the lifecycle of action items:

- A lifecycle can name the one entity type it governs, for a workspace that links every type; the shell refuses its steps on any other type.
- A step whose action asks a fixed question carries it, and Studio asks it before taking the step.
- The board declares To do → Doing → Blocked → Done, with Dropped off the path, and its steps as their own actions (start, block, finish, reopen, drop) in place of `move`. A card's moves and drop targets come from the declaration, and an action item's own page in Studio offers the same steps.
- `@rizom/brain/services` exports `entityLifecycleSchema`, `lifecycleStepsFrom` and their types.
