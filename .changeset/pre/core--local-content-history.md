---
"@rizom/brain": patch
---

A brain without a content repository now keeps the history of its content. What you save, change or delete is committed to a Git checkout on the brain's own server, with no token and no network. The sync tool's `history` action reads earlier versions, and backups include them. Take `plugins.directory-sync.git` out of `brain.yaml` and the brain goes on committing in the same checkout without contacting the former repository. Add the setting again and the local commits are merged, then pushed with the next change; a repository with other content is refused until you choose which side to keep. The brain runs one more process for this, and a deleted entry's earlier versions stay in the history. `history` also finds notes now: it looked for them in a folder they are not kept in. A Git lock file left by a killed Git process no longer blocks the brain's commits after the Git process is replaced.
