# @brains/storyfold

Presentations in layers. A storyfold is a markdown outline whose screens keep their place, turn over and hold detail behind them, with cut-outs that move on beats. The format and its decisions are in [`docs/plans/storyfold.md`](../../docs/plans/storyfold.md).

A brain adds it as the `storyfold` capability (`add: [storyfold]` in `brain.yaml`). Each storyfold gets a full-screen page at `/storyfolds/<slug>`, listed at `/storyfolds`.

The format itself (the parser, the frontmatter, the outline page and its script) is [`@brains/storyfold-format`](../../shared/storyfold-format), which the try-it intake shares. This package is the entity: written against the public authoring surface (`@brains/sdk/entities`, `@rizom/brain-ui`) and the format.

| File                               | What it does                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------------- |
| `src/storyfold.ts`                 | The `storyfold` type and its list and full-screen detail templates.                |
| `src/index.ts`                     | The package and its data source: the list, and each storyfold parsed for its page. |
| `src/lib/storyfold-markdown.ts`    | Frontmatter is metadata; a missing title or slug comes from the first heading.     |
| `src/lib/cutouts.ts`               | Reads the image entities actors name, as data URLs.                                |
| `src/templates/storyfold-list.tsx` | The list page.                                                                     |

It is generated with `system_generate` (`src/lib/generation.ts`, evals in `evals/`), made from text or converted from a deck with `system_create` (`src/lib/create.ts`, `src/lib/deck-to-storyfold.ts`), and has a social card (`src/templates/storyfold-og-image.tsx`).
