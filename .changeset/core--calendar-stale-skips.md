---
"@brains/calendar": patch
---

A skipped day you put back stays back. Before, the assistant could skip another day from an older copy of the event and cancel yours again. Callers changing `excludedDates` through `calendar_act` now read the event with `calendar_list` and send `open.revision` as `addExclusionsRevision` to skip days or `removeExclusionsRevision` to put them back, one direction at a time. To cancel an event on a given date, the assistant looks it up on that day in the calendar rather than by a text search.
