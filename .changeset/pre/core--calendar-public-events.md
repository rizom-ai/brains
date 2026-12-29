---
"@brains/calendar": patch
"@rizom/brain": patch
---

An event can be public. A site lists the brain's public events through the `@brains/calendar:events` data source, and anyone can subscribe to them at `/calendar/public.ics`. An event can carry `dateLabel`, how its date reads while it is not fixed. `calendar_act` `add` takes `visibility` in place of `shared`.
