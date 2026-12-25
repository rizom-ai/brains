---
"@rizom/brain": patch
"@brains/sdk": patch
"@brains/a2a": patch
"@brains/agent-discovery": patch
"@brains/ai-service": patch
"@brains/atproto": patch
"@brains/content-pipeline": patch
"@brains/content-service": patch
"@brains/contracts": patch
"@brains/conversation-service": patch
"@brains/core": patch
"@brains/directory-sync": patch
"@brains/entity-service": patch
"@brains/job-queue": patch
"@brains/mcp-service": patch
"@brains/messaging-service": patch
"@brains/operation-context": patch
"@brains/plugins": patch
"@brains/studio": patch
---

An entry the brain writes from what another brain shared now stays in this brain. That covers an entry created, changed or generated after reading a shared copy, a peer's text or a peer's answer, and one written from such an entry. Your own people read it as before; other brains, public pages, feeds, published posts and topics do not get it, whatever its visibility. The entry names the brains it came from in its `fromBrains` header, Studio shows them, and an admin can choose Allow sharing for that entry, which the audit log records. Entries written before this update are not marked.
