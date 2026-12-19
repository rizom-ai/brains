---
"@rizom/brain": patch
---

File sync keeps up while notes are being edited and deleted quickly. Deleting a note while its earlier change was being written to files no longer fails the whole sync pass, and a steady stream of edits no longer shows up as a "did not settle" sync failure: the brain carries on in the next pass instead.
