---
"@brains/agent-discovery": patch
"@brains/ai-service": patch
"@brains/core": patch
"@brains/mcp-service": patch
"@brains/sdk": patch
"@brains/templates": patch
---

Let the assistant request a shorter tool list when a standalone directory scan finishes or a standalone save is denied. Compound requests keep their tools without spending a step to restore them. A contact lookup by name should report a miss rather than substitute an unrelated search result. Direct tool permissions and approvals are unchanged.
