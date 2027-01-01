---
"@rizom/brain": patch
"@brains/directory-sync": patch
"@brains/utils": patch
"@brains/vault-sync": patch
---

Symbolic links in a brain's content folder are no longer followed. A link committed to the content repository could make the brain import a text file from elsewhere on the server, write or rename files there, and push what it read. The brain now reads, writes, renames and deletes nothing through a link, and an issue under Sync names the link. `brain vault` no longer follows links inside its folder either, and names each one as not synced: put the file or folder itself in the place of the link.
