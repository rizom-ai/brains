---
"@rizom/brain": patch
"@brains/plugins": patch
"@brains/sdk": patch
"@brains/chat": patch
---

Suspending a person now also works in message interfaces made with `defineMessageInterface`. Their account there counts as Public at once, whatever `brain.yaml` grants it. Before, only Discord, Slack and Matrix asked People who an account belongs to. Any other interface looked at the configuration alone, so a suspended person kept their access, and an account an Admin had attached to a person gave them nothing. Their messages are now also recorded as that person's.
