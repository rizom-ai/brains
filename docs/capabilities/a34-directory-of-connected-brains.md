---
id: A34
theme: Connecting brains to each other
title: Directory of connected brains
canDo: Keep a list of trusted outside brains and what each one is good at, offered when you link to one of their entries from your notes
feature: "`agent` + `skill` entities, public and shared with trusted brains, reviewable second-order discovery; sightings in the Inbox"
packages:
  - "@brains/agent-discovery"
bundles: [core]
docs: [docs/agent-discovery]
maturity: Shipped
note: few real peer brains exist yet
# Ask suggests only relevant public specialists and rechecks contact approvals and the exact list before sending.
checkedAt: 0.2.0-alpha.1214 # Trusted inbound access ends when the contact is deleted or archived by any route, and connecting never approves or restores a saved contact. Connection requests keep the supplied URL path; saving still requires review. Derivation deadlines do not change contact standing. Approving a contact does not approve sending it a message. A new connection needs a clear domain or URL; approving a saved contact is a different action. Skill matching does not modify directory records or approval. Public profiles link approved origins and show advertised skills, not trusted-only skills. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save.
---
