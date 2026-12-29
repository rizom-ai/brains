---
id: A34
# Ask review at alpha.1215: only relevant public specialists qualify. Recheck contact approvals and the exact list before sending.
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
checkedAt: 0.2.0-alpha.1283 # Declared states review: an approval ends when its entry is set back to discovered; the list and its skills are unchanged. Trusted inbound access ends when the contact is deleted or archived by any route, and connecting never approves or restores a saved contact. Connection requests keep the supplied URL path; saving still requires review. Derivation deadlines do not change contact standing. Approving a contact does not approve sending it a message. A new connection needs a clear domain or URL; approving a saved contact is a different action. Skill matching does not modify directory records or approval. Public profiles link approved origins and show advertised skills, not trusted-only skills. Agent card review: read-only fields keep their stored value on save. Agent card body review: read-only body fields keep their stored value on save. Entries from a shared copy review: an entry the brain writes from what another brain shared or answered stays in this brain, off public pages and out of published posts, until an admin allows it; what this capability offers is otherwise unchanged. The assistant can summarize a scan without repeating it or suggesting unrelated contacts.
---
