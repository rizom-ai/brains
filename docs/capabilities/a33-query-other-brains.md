---
id: A33
theme: Connecting brains to each other
title: Query other brains
canDo: Review the message and recipients in Studio Chat before asking another Brain or several approved Brains, see who answered, or search connected Brains’ public entries from the editor
feature: A2A protocol + `discovered → approved → callable` lifecycle; `network_ask`
packages:
  - "@brains/a2a"
  - "@brains/agent-discovery"
bundles: [core]
docs: [docs/connect-brains, docs/agent-discovery]
maturity: Shipped
note: real links exist, all between Rizom's own brains so far
checkedAt: 0.2.0-alpha.1131 # Network styling does not change peer approval or query review. Agent card review: read-only fields keep their stored value on save. Agent body review: a peer's about and skills stay as its card states them; approval and query review are unchanged.
---
