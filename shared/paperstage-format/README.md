# @brains/paperstage-format

The paperstage format in a brain. The format itself (the parser, the outline renderer, the stage script and the stylesheet with its built-in stages) is the [`paperstage`](https://github.com/yeehaa123/paperstage) library on npm, which documents the format and the stage contract. This package re-exports it and adds what a brain needs on top:

- `paperstageMetadataSchema`: a paperstage's frontmatter, as a schema on the brain's own Zod.
- `PaperstageDetail`: the page as a brain template, rendering the library's outline.
- `paperstageScript` and `PAPERSTAGE_SCRIPT_SRC`: the stage script, and where a brain serves it.

A site's theme may define its own stage; `@rizom/theme-rizom-ai` defines `rizom` and makes it its default.
