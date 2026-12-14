---
"@rizom/brain": patch
"@brains/contracts": patch
"@brains/core": patch
"@brains/http-host": patch
"@brains/forms": patch
"@brains/public-spend": patch
---

Add `system_capacity` (`brain capacity`, admin only): every limit the brain runs under in one list, each with its configured value, current use where known, and where to change it. It covers worker and per-type job slots, the HTTP host, each form's admission policy with this window's use, and the public-spend budget with this month's charge. Plugins report their limits over the new `capacityReportContract`.
