---
"@brains/deploy-support": patch
"@rizom/brain": patch
"@rizom/ops": patch
---

Operators can rehearse recovery of a stopped, standard local brain with `brain backup` and `brain restore`. The encrypted point includes five durable databases, local files, configuration and any self-contained Git history. Restore checks the domain, software version, keys and file integrity before publishing a new directory. It never starts the brain. This local drill does not replace off-server backups or change deployment policy.
