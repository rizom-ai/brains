---
"@rizom/brain": patch
"@brains/directory-sync": patch
---

Syncing with a Git repository no longer follows the Git settings of the computer the brain runs on. Settings made for somebody's own work could stop it or change what it kept: signing commits stopped every save from reaching the repository, a personal ignore file left notes out, and a rule against merges stopped every pull. A setting the content needs, such as a proxy, now goes in the content folder's own Git configuration.

An entry that a rule in the repository's `.gitignore` matches is still left out of the repository, as the rule says, and you can now see it: Settings → Sync names every such file, and the assistant lists them when you ask how sync stands.
