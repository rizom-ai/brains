---
"@rizom/brain": patch
"@brains/utils": patch
"@brains/entity-service": patch
"@brains/plugins": patch
"@brains/sdk": patch
"@brains/core": patch
"@brains/note": patch
"@brains/directory-sync": patch
"@brains/studio": patch
---

Importing a file no longer takes out what its author wrote. A note with a header field the brain does not accept, such as `status: done` from Obsidian, keeps its title and that field; where a type would put its own value there instead, the file is left untouched and an issue names the file and the field. An edit no longer changes what the other header values say (`01234` stays `01234`, not `668`) and keeps the comments above them, a header under a blank first line is read, so its `visibility: restricted` counts, and a private or group note keeps the indentation of its first line.
