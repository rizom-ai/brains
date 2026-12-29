---
"@rizom/brain": patch
---

A stored public document is published, so a site visitor's Ask box can quote it, unless it is still rendering or its render failed. Documents uploaded through Studio or Chat were withheld before because their stored status, `draft`, read as unpublished. Entity types can declare the statuses that withhold a record with `withUnpublishedStatuses`.
