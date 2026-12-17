---
"@rizom/brain": patch
---

A series keeps what its owner wrote in it. A series body that is not just the generated description section (free prose, an introduction under the title, or an extra section) is now saved as written instead of being replaced by an empty body, and the series projection no longer replaces it with a freshly generated description. Renaming a series by moving all of its members to a new series name now carries the old series' body, cover image and visibility over to the new series before the old one is removed, instead of deleting them and generating a new description.
