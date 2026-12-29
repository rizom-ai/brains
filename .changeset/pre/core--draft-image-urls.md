---
"@brains/core": patch
"@brains/http-host": patch
"@brains/site-builder-plugin": patch
"@brains/site-engine": patch
"@rizom/brain": patch
---

Production sites now publish images with their pages. Draft-only images stay off the live site, and an image used by both a draft and published content stays public until the last published reference is removed and the site is rebuilt. A production site is rebuilt when the brain starts after upgrading, which fills its image directory.
