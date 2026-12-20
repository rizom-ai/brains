---
"@brains/agent-discovery": patch
---

Archiving a contact now also revokes its trusted inbound A2A access, whether it is archived with `agent_set_standing` or dismissed from the Inbox. The confirmation says so when the peer was trusted. Restoring the contact later does not give that trust back; grant it again with `agent_set_standing` level `trusted`.
