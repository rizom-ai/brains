---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

Syncing with a Git repository no longer follows the Git settings of the computer the brain runs on. Settings made for somebody's own work could stop it or change what it kept: signing commits stopped every save from reaching the repository, a personal ignore file left notes out, and a rule against merges stopped every pull. A content folder that belongs to another account than the one running the brain, as a mounted folder often does, now syncs as well.

**If you run a brain yourself and gave Git a setting for your whole account or computer to reach the repository, move it before you upgrade:** a proxy or certificate (`http.proxy`, `http.sslCAInfo` and every other `http.*`), `core.sshCommand`, an `insteadOf` rule, or Git LFS (`filter.lfs.*`). Set it in the content folder instead, for example `git config --file brain-data/.git/config http.proxy http://proxy.example.org:3128`. Settings → Sync names any such setting that is no longer used. A brain deployed with the standard image has none and needs no change.

An entry that a rule in the repository's `.gitignore` matches is still left out of the repository, as the rule says, and you can now see it: Settings → Sync names every such file, and the assistant lists them when you ask how sync stands.
