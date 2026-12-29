---
"@rizom/brain": patch
"@brains/plugins": patch
"@brains/directory-sync": patch
---

Keep entity types available while the brain stops so directory sync can write pending Markdown files, including newly installed guides, before shutdown finishes. Stop polling unfinished startup imports before closing the database, without reporting them as failed.
