---
"@rizom/brain": patch
---

Three ways the content folder could lose or drop your work are closed. Pasting an image URL or a `coverImageUrl` into a file and continuing to type no longer costs you what you saved while the image was being fetched: the image reference is put into the file as it is then, and a URL you took out again is left alone. Image URLs are now fetched as untrusted addresses: HTTPS only, never a loopback or private host, and no larger than an image may be. A full sync no longer deletes entries that never had a file, such as an image or document still waiting for its bytes (or one whose generation failed) and an entry created in Studio or chat a moment before the scan. And an edit you save right after the brain writes the same file is no longer mistaken for the brain's own write and skipped: the brain recognizes its own write by its content, so anything else in the file is imported.
