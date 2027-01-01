---
"@brains/calendar": patch
"@rizom/brain": patch
---

A repeat rule that no day fits no longer stops the brain. A rule such as `FREQ=DAILY;BYDAY=1MO`, easily written for "every first Monday", made the brain look for the next date forever as soon as someone opened the Calendar, and again after every restart; other rules closed the Calendar for every event, or were saved for an event that then never appeared. The brain now stops looking after a fixed amount of work, whatever the rule says. A rule without dates is refused when it is saved, in chat, in Studio or in a file, with what is wrong and how to write it. An event that already has one is shown on its first day and named on the Calendar page, where it can be corrected. An event of a followed calendar that cannot be read or followed is left out and named, and the rest of that calendar stays.
