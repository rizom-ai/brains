---
"@rizom/brain": patch
---

`@rizom/brain/services` exports `defineRead` and `ReadDefinition`. A service declares what the brain's agent can read about its work, binds it in the new `operations` slot, and the agent is offered it as the tool `<package id>_<name>` at the read's permission, run as the caller.
