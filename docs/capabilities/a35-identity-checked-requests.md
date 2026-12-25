---
id: A35
theme: Connecting brains to each other
title: Identity-checked requests between brains
canDo: Have every request between brains cryptographically identity-checked and scoped to a permission level
feature: RFC 9421 request signing, peer-trust grants, task-caller binding
packages:
  - "@brains/http-signatures"
  - "@brains/a2a"
bundles: [core]
docs: [docs/agent-discovery]
maturity: Shipped
note: exercised by the seminar brains
checkedAt: 0.2.0-alpha.1211 # Approved messages retain peer verification and signing. Peer address review: a request to another brain goes only to the address its name was checked public at as the request is sent; signatures and permission levels are unchanged. Request size review: the brain refuses a request larger than its route needs; what this capability offers is unchanged.
---
