---
"@rizom/brain": patch
"@brains/agent-discovery": patch
"@brains/studio": patch
---

A saved agent's name, kind, organization, brain name and endpoint now come only from that brain's verified card. Studio shows them read-only and `system_update` refuses to set them; the name you show the agent under, its status and your notes stay yours to edit. A Studio save also keeps the stored value of every read-only field, whatever the request carries.
