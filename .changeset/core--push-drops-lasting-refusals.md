---
"@rizom/brain": patch
"@brains/studio": patch
---

Studio no longer keeps a browser's notification subscription forever when its push service refuses every delivery with a status other than 404 or 410. A subscription refused five times in a row over at least a day is dropped, as a gone one already was; a delivery accepted in between starts the count again. The count survives a restart and is kept apart from the browser registrations, which an earlier release still reads unchanged. A push service that is briefly unavailable (408, 429 or a 5xx answer) never drops a subscription.
