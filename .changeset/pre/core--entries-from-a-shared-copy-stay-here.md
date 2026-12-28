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
"@brains/action-items": patch
"@brains/book": patch
"@brains/comments": patch
"@brains/conflict": patch
"@brains/document-plugin": patch
"@brains/email-workflows": patch
"@brains/forms": patch
"@brains/image-plugin": patch
"@brains/opportunity-agenda": patch
"@brains/paperstage-intake": patch
"@brains/quiz": patch
"@brains/stock-photo": patch
"@brains/web-chat": patch
"@brains/unified-inbox": patch
"@brains/webdav": patch
---

An entry the brain writes from what another brain shared now stays in this brain. This protection follows what the brain reads and writes; it is not a guarantee about text. It covers an entry created, changed or generated after reading a shared copy, a peer's text or a peer's answer, one written from such an entry, a comment or a lost edit that quotes one, and an answer put into an entry from Studio's Ask panel. A write that only sets a link, a flag or a status marks nothing, so a post keeps its place on the site when its cover is made or it is published. Your own people read it as before; other brains, public pages, feeds, published posts and topics do not get it, whatever its visibility. The entry names the brains it came from in its `fromBrains` header, Studio shows them, and an admin can choose Allow sharing for that entry, which the audit log records. Before a public entry would leave the site for this, the approval says so and names the brains; a direct tool call is refused until it passes `keepHere`. Nothing else takes a public entry off the site: a job, a file saved from a drive or any other write that would is refused, writes nothing and says why. Studio and the Inbox ask an Admin before a lost edit that would is applied, and a FAQ kept here is not merged into a public one that asks the same. A site build warns about a section text it leaves out. The brain's own profile, character and site details cannot be written from another brain's content. A tool result that used such content names the brains, and an outside assistant passes them on as `writtenFrom`, which takes contacts of this brain only and needs an Admin on an entry that is public already. Not covered: text a person types or pastes, an answer the brain repeats after the last read has left the conversation's 50 messages, titles, and what a question to another brain says. Entries written before this update are not marked.
