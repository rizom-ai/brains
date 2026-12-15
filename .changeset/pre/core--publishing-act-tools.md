---
"@rizom/brain": patch
---

The agent works Publishing through `content-pipeline_list` and `content-pipeline_act`, the same declared actions as Studio's Publishing: queue, remove, retry, reorder, schedule, unschedule and publish, which asks first. `publishing_manage` is gone. Trusted callers who may publish a type can now queue and publish it from chat, as they could in Studio.
