---
"@brains/content-pipeline": patch
"@brains/directory-sync": patch
"@brains/site-builder-plugin": patch
"@brains/atproto": patch
"@brains/email-workflows": patch
"@rizom/brain": patch
---

Publishing, content sync, site builds and peer discovery recover from a failure in the middle of their work.

- An entry you queued for publishing stays in the queue until its turn has ended. Before, a failure during its turn could leave it marked as queued while nothing would ever publish it.
- A file that could not be imported stays listed until that file is imported or gone. Before, a clean import of other files removed it from the list.
- Connecting an empty repository to a brain that has content carries on after a restart in the middle of it. Before, the brain could not start again until somebody removed the half-made checkout.
- Content sync resumes by itself after the disk was full or unwritable for a while. Before, it refused every change until the brain was restarted.
- Canceling a site build no longer hides that the build before it failed, so the next build renders the site again.
- A brief database failure while listening for other brains no longer stops the brain.
