---
"@rizom/brain": patch
---

`brain backup` no longer refuses a brain that ran `brain assets:migrate`: the run record `data/binary-asset-migration.json` is part of the backup. Directory sync skips an empty `.yaml` file, as it does an empty `.md` file, instead of quarantining it. An empty save over an image, a PDF or an EPUB on the WebDAV drive keeps the file and is answered as saved, so a client that empties a file before it writes it can go on. A client that creates a file empty before it writes it can save a new image, PDF, EPUB or document that way too: the empty file is taken and shown to that client, and the save that follows creates the entity.
