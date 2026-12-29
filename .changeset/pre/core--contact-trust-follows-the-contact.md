---
"@rizom/brain": patch
"@brains/agent-discovery": patch
---

A peer's trusted inbound access now ends with its contact, whichever way the contact goes: deleted, archived by a tool, the Inbox, an edited file or an expired card, or given another address. Contacts that went while the brain was stopped are caught up at the next start, so upgrading revokes the access of any peer that no longer has a contact. An archived contact cannot be granted trusted access.

If that access cannot be revoked, archiving a contact now stops, says so and leaves the contact as it was.

`agent_connect` no longer approves a discovered contact or restores an archived one. An admin does that with `agent_set_standing`.

The daily check of what trusted peers show this brain no longer forgets peers saved as shared or restricted.
