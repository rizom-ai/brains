---
"@rizom/brain": patch
---

A replaced image now shows on the site: an image at its own address (`/images/<name>.png`) is cached like a page, for an hour, instead of for a year, so a new picture under the same name reaches visitors after the next build. Resized copies, which are named by their content, are still cached for good.
