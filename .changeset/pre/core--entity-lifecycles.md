---
"@brains/plugins": minor
"@brains/content-pipeline": patch
"@brains/studio": patch
"@rizom/brain": patch
---

Entity types declare their lifecycle:

- A Studio workspace declares `lifecycle`: its entity types' states in path order and the steps its actions take between them. It replaces `publishesEntityTypes`.
- The shell runs the declaration as a state machine (xstate) and refuses a step the entry's current state does not allow, before the action runs.
- content-pipeline declares draft → queued → published, with failed off the path; its own per-action status checks are gone.
- Studio draws the path on the entry, with the steps open from where it stands, and asks first for a step whose action needs a confirmation.
