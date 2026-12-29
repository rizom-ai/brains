---
"@rizom/brain": patch
---

Connecting a private GitHub repository in Studio no longer needs a restart. A brain whose operator approved repositories (`plugins.directory-sync.ownerGit`) now keeps local history from its first start, and sends it to the repository when an admin connects one. Studio shows "Connected" only once the repository holds that history. Changing the interval, replacing the token, pausing, resuming and disconnecting also hold right away, and a disconnected brain goes on with local history. When syncing stops, the connection, **Content sync** and the sync status say why, and local commits go on. When a check of the repository fails, the form says what is wrong with it. Brains with a repository in `plugins.directory-sync.git` are unchanged.
