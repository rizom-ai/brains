---
"@rizom/brain": patch
---

A failed AI call no longer writes its prompt to the brain's logs. Before, the log line for a failed text, structured or image generation carried the full request (your notes, a conversation, or an incoming email) and sometimes the model's own reply; now it names only the kind of failure and the provider's status code.
