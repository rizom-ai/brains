---
"@brains/document": minor
"@brains/document-plugin": minor
"@brains/entity-placement": minor
"@brains/plugins": minor
"@brains/directory-sync": minor
"@brains/webdav": minor
"@brains/vault-sync": minor
"@brains/obsidian-plugin": minor
"@brains/content-pipeline": minor
"@brains/studio": minor
"@rizom/brain": minor
---

Documents can be EPUBs as well as PDFs. An `.epub` in the `document` folder is taken from Studio's upload, the drive, Obsidian and a synced folder, checked by its bytes (a zip whose first entry is the EPUB media type, with a readable package), and stored with the sections of its spine. A file that is not what its name says is refused with the reason. Studio lists an EPUB with its format and sections and opens it with its table of contents and Download. A post's document attachments stay PDFs.
