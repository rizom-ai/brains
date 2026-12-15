---
"@rizom/brain": patch
---

`@rizom/brain/services` exports `defineAction`, `workspaceActionOf` and `ActionDefinition`. A service declares what the brain's agent can do to its work, one item at a time, and binds it in the `operations` slot beside its reads. Its actions together are the agent's tool `<package id>_act`: one action on up to 50 items, with one confirmation for the batch, offering each caller only the actions their permission allows. A Studio page offers the same action with `workspaceActionOf`. A workspace action's `execute` now learns `confirmed`, and a `conditional` prepared confirmation runs without a token when none is brought, with `confirmed` false, instead of reading the action's input.
