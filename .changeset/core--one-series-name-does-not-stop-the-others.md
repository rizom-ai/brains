---
"@rizom/brain": patch
"@brains/blog": patch
"@brains/series": patch
---

A series whose name has no letters no longer stops every other series. When one post named its series with an emoji alone, the brain made and updated no series at all, and asked the model again for all of them at every change. Such a series now gets its own page like any other, and its posts link to it. A series that two posts spell in two ways, as "My Series" and "my series", is no longer written anew at every change: it keeps the spelling it has.
