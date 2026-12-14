---
"@brains/webfonts": patch
"@brains/site-builder-plugin": patch
"@brains/paperstage-format": patch
"@brains/paperstage": patch
"@rizom/brain": patch
---

Serve webfonts from the brain's own site. Every site build writes the fonts the default theme and Paperstage's stages set (Barlow, Fraunces, JetBrains Mono, IBM Plex Sans and Mono, and each stage's families) under `/fonts`, with their licenses, so a visitor's browser asks no font host. A Paperstage page loads its stage's typefaces from the site and preloads the ones its first screen sets.
