# @brains/paperstage

Presentations in layers. A paperstage is a markdown outline whose screens keep their place, turn over and hold detail behind them, with cut-outs that move on beats. The format and its decisions are in [`docs/plans/paperstage.md`](../../docs/plans/paperstage.md).

A brain adds it as the `paperstage` capability (`add: [paperstage]` in `brain.yaml`). Each paperstage gets a full-screen page at `/paperstages/<slug>`, listed at `/paperstages`.

The format itself (the parser, the frontmatter, the outline page and its script) is [`@brains/paperstage-format`](../../shared/paperstage-format), which the try-it intake shares. This package is the entity: written against the public authoring surface (`@brains/sdk/entities`, `@rizom/brain-ui`) and the format.

| File                                | What it does                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------- |
| `src/paperstage.ts`                 | The `paperstage` type and its list and full-screen detail templates.                |
| `src/index.ts`                      | The package and its data source: the list, and each paperstage parsed for its page. |
| `src/lib/paperstage-markdown.ts`    | Frontmatter is metadata; a missing title or slug comes from the first heading.      |
| `src/lib/cutouts.ts`                | Reads the image entities actors name, as data URLs.                                 |
| `src/templates/paperstage-list.tsx` | The list page.                                                                      |

It is generated with `system_generate` (`src/lib/generation.ts`, evals in `evals/`), made from text or converted from a deck with `system_create` (`src/lib/create.ts`, `src/lib/deck-to-paperstage.ts`), and has a social card (`src/templates/paperstage-og-image.tsx`).
