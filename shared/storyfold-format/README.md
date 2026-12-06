# @brains/storyfold-format

The storyfold format, shared by the storyfold entity package (`@brains/storyfold`) and the try-it intake (`@brains/storyfold-intake`). The format and its decisions are in [`docs/plans/storyfold.md`](../../docs/plans/storyfold.md).

| File                       | What it does                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `src/parse.ts`             | The outline to screens, details, faces, parts and the path. Never throws.           |
| `src/metadata.ts`          | A storyfold's frontmatter.                                                          |
| `src/storyfold-detail.tsx` | The page: a flat outline of every screen, readable without JavaScript and in print. |
| `src/storyfold.boot.js`    | The script that turns the outline into the live storyfold.                          |
| `src/storyfold.css`        | Both modes, from the site's theme variables.                                        |

From this package: `bun test` and `bun run typecheck`.

## Stages

A storyfold's `stage` names how it is dressed. A stage is a stylesheet rule, `.storyfold[data-stage="<name>"]`; the format ships `paper` (also the look of a storyfold that states none), `night` and `site`, and a site's theme may define more: `@rizom/theme-rizom-ai` defines `rizom` and makes it its default. A storyfold that names a stage its site does not define plays on paper, and the script writes one console warning.

A stage rule sets:

| Property                                                                                                                             | What it is                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `--sf-stage`                                                                                                                         | The stage's own name, so the script knows it is defined.                                       |
| `--sf-paper`, `--sf-lamp`, `--sf-paper-edge`, `--sf-room`, `--sf-ink`, `--sf-ink-soft`, `--sf-haze`, `--sf-accent`, `--sf-on-accent` | Colours: the stage's surface, its light, its frame, the text and the accent.                   |
| `--sf-font-heading`, `--sf-font-body`, `--sf-font-mono`                                                                              | Fonts; the site's by default.                                                                  |
| `--sf-motion: smooth`                                                                                                                | Parts move smoothly instead of in stop-motion steps.                                           |
| `--sf-pushed-back: dark`                                                                                                             | A layer behind goes dark where it stands, instead of shrinking and rising.                     |
| `--sf-spotlight: on`                                                                                                                 | A lamp follows what just came on; `--sf-pool`, `--sf-pool-edge` and `--sf-darkness` colour it. |
| `--sf-flats: on`                                                                                                                     | Far flats in depth; `--sf-flat-far-*` and `--sf-flat-middle-*` (`shape`, `fill`, `rim`).       |
| `--sf-thread`, `--sf-thread-straight`, `--sf-thread-glow`, `--sf-thread-straight-glow`                                               | Threads: the colour of a root and of a line of light, and their glow as a `filter`.            |

It may style the page's hooks: `.sf-title-card` (the curtain's words, its `.sf-body` carrying `data-maker`, the storyfold's author), `.sf-heading` (a screen's name; `--sf-act` holds its act number, "01 — "), `.sf-block` (words), `.sf-actor`, `.sf-thread`, `.sf-detail` and `.sf-controls`. The page loads the site's stylesheet, so a theme's stage applies wherever the theme does.
