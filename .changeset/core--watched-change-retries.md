---
"@brains/directory-sync": patch
"@brains/utils": patch
---

A failed status update no longer drops a watched file change or queues it twice. When two requests share a retry key, a late failure from the older request no longer replaces the newer retry.
