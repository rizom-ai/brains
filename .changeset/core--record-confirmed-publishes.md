---
"@brains/content-pipeline": patch
---

A confirmed publication can still be marked published when the receipt store fails. Cleanup no longer reports a successful publication as failed. When neither store can record a send, the scheduler keeps it blocked across restarts and asks the owner to check the provider.
