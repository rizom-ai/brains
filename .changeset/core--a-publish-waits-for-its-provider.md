---
"@rizom/brain": patch
"@brains/content-pipeline": patch
---

Scheduled posts keep their times when the brain starts once without the key of the service they publish to, as during a key change. Before, that start forgot every chosen time, and the next one marked the posts Failed. Nothing is sent while the key is missing. A post whose time passed meanwhile goes out at the first start that has the key.
