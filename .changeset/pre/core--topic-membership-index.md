---
"@brains/topics": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/runtime-state": patch
---

Studio looks up topic members through a persistent index and checks their latest votes and visibility before counting and paging. Topic scans use an ID cursor, and popular topics no longer copy the whole member list for each new entry.
