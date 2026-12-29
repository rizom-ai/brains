---
id: A35
theme: Connecting brains to each other
title: Identity-checked requests between brains
canDo: Verify signed requests between brains and limit access according to the caller’s identity and permissions
feature: RFC 9421 request signing, peer-trust grants, task-caller binding
packages:
  - "@brains/http-signatures"
  - "@brains/a2a"
bundles: [core]
docs: [docs/agent-discovery]
maturity: Shipped
note: Ask consultations deliberately use public, unsigned requests so the visitor cannot inherit the sending Brain’s trusted access.
checkedAt: 0.2.0-alpha.1283 # Declared states review: a signed message delivered twice at once opens one task, and one past its time stays failed; signatures and permission levels are unchanged. Approved messages retain peer verification and signing. Peer address review: a request to another brain goes only to the address its name was checked public at as the request is sent; signatures and permission levels are unchanged. Request size review: the brain refuses a request larger than its route needs; what this capability offers is unchanged. Bounded sign-in review: starting a sign-in through another brain, and reading a sending brain's keys, are limited in how often they may happen; what this capability offers is unchanged. Failed turn review: a turn or approved action that fails says so without the error, which is logged; what this capability offers is unchanged. Entries from a shared copy review: an entry the brain writes from what another brain shared or answered stays in this brain, off public pages and out of published posts, until an admin allows it; what this capability offers is otherwise unchanged.
---
