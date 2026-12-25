---
"@rizom/brain": patch
"@brains/a2a": patch
"@brains/agent-discovery": patch
"@brains/ai-service": patch
"@brains/contracts": patch
"@brains/mcp-service": patch
---

This brain's approval to contact a peer now ends when the contact is deleted or archived, by whichever route. A contact saved again under the same domain has to be approved again. Approvals whose contact is already gone or archived are removed at the next start.

Only an admin can delete a contact, also in a brain whose `entityActions` let others delete by default. Name `agent` there to decide otherwise.

`network_ask` picks among every contact the asker may see. A contact saved as Shared can now be asked for a trusted or admin asker, and one saved as Restricted for an admin. Nobody else is told of them.
