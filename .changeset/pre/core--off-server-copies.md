---
"@rizom/brain": minor
---

`brain backup upload`, `brain backup list` and `brain backup download` keep encrypted recovery points in an S3 bucket such as Cloudflare R2, so a brain can be restored after its server is gone. Each stored object is read back and compared, a point is listed only once it is complete, and an interrupted upload can be run again. The commands never delete or replace anything in the bucket; its own rules decide how long copies are locked and kept. Nothing uploads on its own yet.
