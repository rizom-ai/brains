---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

The backup before a deploy no longer asks GitHub about a repository the owner connected in Studio: only the running brain has its token. The backup still holds the content, its full Git history and what is not committed yet.
