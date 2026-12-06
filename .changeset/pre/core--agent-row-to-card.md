---
"@brains/a2a": patch
"@brains/dashboard": patch
"@rizom/brain": patch
---

The dashboard's agent row opens the brain's agent card (`/.well-known/agent-card.json`), not `/a2a`, which answers a browser with 405. Its description says so. A plugin whose interaction the dashboard shows no longer has its raw endpoint listed as a second way to connect.
