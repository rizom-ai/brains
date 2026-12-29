---
"@brains/ai-evaluation": patch
---

Evaluation cases can require a tool call to follow exactly one completed prerequisite from an earlier step of the same model generation. Parallel calls and calls without observed step evidence do not satisfy this check.
