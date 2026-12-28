---
"@rizom/brain": patch
---

Back up a deployed brain that has received an upload. `brain backup --live --runtime` refused it as unsupported storage. Uploads are temporary: the backup leaves them out and says how many, as it does for a local brain.
