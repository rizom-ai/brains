---
"@brains/studio": patch
"@brains/document": patch
"@brains/document-plugin": patch
"@brains/plugins": patch
"@brains/core": patch
"@brains/mcp-service": patch
"@brains/contracts": patch
"@brains/entity-service": patch
---

Admins can compare older generated files in Studio → Brain → Operations → Cleanup, confirm removal of selected unused copies and see why other files are kept. Cleanup rechecks each file before removal and leaves draft and published links alone.

Remove verified empty generation attempts without waiting 30 days, or retry eligible recent Studio refinements after a fresh confirmation. Saved history and submitted work no longer appear in Cleanup.
