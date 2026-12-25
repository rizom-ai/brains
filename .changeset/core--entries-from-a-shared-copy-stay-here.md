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
"@brains/conversation-memory": patch
"@brains/faq": patch
"@brains/reference": patch
"@brains/seminar": patch
"@brains/playbooks": patch
"@brains/site-info": patch
"@brains/site-builder-plugin": patch
---

An entry the brain writes from what another brain shared now stays in this brain. That covers an entry created, changed or generated after reading a shared copy, a peer's text or a peer's answer, and one written from such an entry. Your own people read it as before; other brains, public pages, feeds, published posts and topics do not get it, whatever its visibility. The entry names the brains it came from in its `fromBrains` header, Studio shows them, and an admin can choose Allow sharing for that entry, which the audit log records. Before a public entry would leave the site for this, the approval says so and names the brains; a direct tool call is refused until it passes `keepHere`. A site build warns about a section text it leaves out. The brain's own profile, character and site details cannot be written from another brain's content. A tool result that used such content names the brains, and an outside assistant passes them on as `writtenFrom`. Entries written before this update are not marked.
