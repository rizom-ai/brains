---
"@brains/paperstage-format": patch
"@brains/paperstage": patch
"@rizom/brain": patch
---

The storyfold format comes from the `storyfold` library on npm (Apache-2.0): its parser, outline renderer, stage script and stylesheet. `@brains/storyfold-format` keeps only the brain's side: the frontmatter schema, the page template and where the script is served. Markdown in a storyfold is now rendered with raw HTML escaped and unsafe links dropped, and the stage script plays on in a frame without an address.
