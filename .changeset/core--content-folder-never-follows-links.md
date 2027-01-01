---
"@rizom/brain": patch
"@brains/directory-sync": patch
"@brains/utils": patch
"@brains/vault-sync": patch
---

Symbolic links in a brain's content folder are no longer followed. A link committed to the content repository could make the brain import a text file from elsewhere on the server, write or rename files there, and push what it read. The brain now reads, writes, renames and deletes nothing through a link, and an issue under Sync names the link. `brain assets:reconcile` and `brain assets:verify` read no link under `image/` or `document/` either: they name each one and end with a failure.

On Windows, `brain vault` no longer writes an entry named like `D:note.md` to another drive: it lists the entry as an issue. An entry whose name has no place in the folder no longer stops the sync of the others.
