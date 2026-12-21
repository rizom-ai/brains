---
"@rizom/brain": patch
"@brains/playbooks": patch
---

Playbook steps that finish with a chat reply now check only the outcomes under “Done when”. Advice about how to help no longer adds hidden requirements, and the assistant no longer sees an automatic step change as an action to take. When a guide calls for a choice after the result, the assistant is prompted to offer it once, separately from the work.
