---
"@rizom/brain": patch
---

Work the brain does in the background after a change is no longer lost or overtaken:

- Search goes by the latest text of an entry, also when you edit, rename or delete it while the brain is still indexing it. A document whose text was read at an unlucky moment is no longer left out of search by meaning until the next start.
- Chat no longer keeps saying that it is getting the knowledge base ready because of one entry that could not be indexed. The brain asks for that entry once more, then goes on without it and says so in the log.
- A cover image or social post image you asked for is still made when the brain was busy or restarted, and is made once. When it cannot be made at all, for example without the image package, the job says so instead of reporting success. The text is saved either way.
- A message interface from another package that fails to stop one of its parts now still stops the others.
