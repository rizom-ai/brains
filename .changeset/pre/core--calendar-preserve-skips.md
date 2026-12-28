---
"@brains/calendar": patch
---

Keep previously skipped days off the calendar when skipping another occurrence. To restore a skipped day through `calendar_act`, read the event with `calendar_list` and supply its current `open.revision` as `removeExclusionsRevision` alongside the updated `excludedDates` list.
