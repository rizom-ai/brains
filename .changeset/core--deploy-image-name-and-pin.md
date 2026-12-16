---
"@rizom/brain": patch
"@rizom/ops": patch
---

A brain deployed from a GitHub repository whose owner or name has capitals (such as `MyOrg/Brain`) now deploys. The image was pushed to GHCR under its lowercase name, but the deploy asked for the capitalized one, which GHCR refuses. The scaffolded deploy config and the fleet's image scripts now always name the image in lowercase; existing projects pick this up by running `brain init <dir> --deploy --regen`.
