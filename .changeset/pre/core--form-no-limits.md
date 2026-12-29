---
"@rizom/brain": patch
---

A form no longer sets its own admission limits. How often a form may be opened or submitted is an operating setting of the package that serves it (its `intake` settings in `brain.yaml`), so a form holds only what it asks and says. A form file that still names `limits` is refused when saved, with the reason.
