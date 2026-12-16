# Rizom / Independent by nature

Opt-in identity primitives for the [Rizom brand book](../../docs/brand.md). **Not a complete site theme.** The existing Rizom theme and site now consume these primitives for a [local running-app review](../../docs/design/rizom-brand-rollout.md); nothing is deployed. The [accepted concept](../../docs/design/rizom-independent-by-nature.html) stays as the visual reference; the [system review](../../docs/design/rizom-brand-system.html) renders the master files directly.

## Contents

- `RIZOM_BRAND_CSS`: scoped palette, light/dark semantic roles, typography, graphic, control, and motion tokens.
- `RIZOM_BRAND_FONTS_CSS`: **optional** embedded WOFF2 faces. Importing the package never fetches or injects fonts.
- `RIZOM_BRAND_ASSETS`: seven SVG source strings; the files are also exported at `@brains/brand-rizom/assets/*`.
- `RIZOM_GLYPHS`: ten pictograms as pairs of SVG path strings (ink, signal), keyed by `RizomGlyph`. Use `viewBox="0 0 24 24"`, `fill="none"`, stroke width `2.25` and butt caps. In one colour both paths take the same ink. The disk-based design studies embed a snapshot in `docs/design/rizom-pictograms.js`; check both paths for each symbol against this export after edits.

The package is private while the implementation is under review. It is bundled into the existing `@rizom/theme-rizom-ai` and `@rizom/site-rizom-ai` at build time, not added as a published runtime dependency. The generic default theme and deployments are unchanged. This kit deliberately does not export a default theme.

## Tokens

Use the existing [semantic token contract](../../docs/theming-guide.md), not the raw palette. The stylesheet requires an explicit attribute on the **document root**:

```html
<html data-brand="rizom" data-theme="light"></html>
```

Set `data-theme="dark"` on that same element for the dark palette. Without `data-brand="rizom"`, the stylesheet changes nothing. Nested brand islands are not supported.

For a standalone review or future brand theme, compose the string with `withThemeBase` from `@brains/theme-base` exactly once. This supplies the existing status palette and shared utilities. The kit itself does not include that base or layer over `theme-default`. The existing Rizom theme keeps its generic component defaults, then activates the shared kit's root selectors when that theme is explicitly selected; this also works for consoles without a site head script.

```ts
import { RIZOM_BRAND_CSS } from "@brains/brand-rizom";
import { withThemeBase } from "@brains/theme-base";

const reviewCSS = withThemeBase(RIZOM_BRAND_CSS);
```

This is an explicit composition step, not a runtime registration API. Site themes and app components still own their layouts, rules, and stylesheet injection. Existing console climates already read the `--color-*` and `--font-*` contract; do not copy these colours into `--console-*` definitions.

### Role guide

| Purpose                    | Tokens                                                                                      | Rule                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Everyday surfaces and type | `--color-bg`, `--color-bg-card`, `--color-text`, `--color-text-muted`, `--color-text-light` | All three text strengths meet 4.5:1 across the page, card, muted, and deep surfaces.                                  |
| Actions and links          | `--color-accent`, `--color-accent-text`, `--color-brand-hover`, `--color-on-accent`         | The vivid vermilion pigment is **not** the small-text or button colour. These use deeper/lightened readable variants. |
| Big graphic fields         | `--rizom-artwork`, `--rizom-on-artwork`                                                     | Vermilion with a darker graphic ink. Carbon itself is not strong enough for small words on vermilion.                 |
| Highlights                 | `--rizom-highlight`, `--rizom-on-highlight`                                                 | Acid with carbon ink; not a success status.                                                                           |
| Status                     | Existing `--color-status-*` from `theme-base`                                               | Success and danger remain semantic, not brand colours.                                                                |
| Typography                 | `--font-display`, `--font-body`, `--font-label`                                             | Bricolage Grotesque / Source Sans 3 / IBM Plex Mono, with local fallbacks.                                            |
| Display character          | `--rizom-display-weight`, `--rizom-display-leading`, `--rizom-display-tracking`             | 600 / 0.98 / −0.055em. Apply deliberately to marketing headlines, not every app heading.                              |
| Controls                   | `--rizom-radius-control`, `--rizom-control-min-height`                                      | 3px / 44px; no card-radius mandate.                                                                                   |
| Motion                     | `--rizom-motion-duration`, `--rizom-motion-easing`                                          | 180ms, becoming 0ms under reduced motion. The tokens themselves create no animation.                                  |

The core pigments remain chalk `#f5f3eb`, carbon `#20231f`, vermilion `#ef4627`, and acid `#daed73` in both modes. Supporting inks are tuned for readable nested surfaces, not required to exactly match a screenshot's one background.

### Fonts and request policy

Loading `fonts.css` is a separate opt-in. Five unmodified Latin WOFF2 faces are embedded as data URLs with `font-display: swap`: Bricolage Grotesque (optical size 12–96, weight 400–800), Source Sans 3 (roman and italic 400–700) and IBM Plex Mono (400 and 500). Other scripts use the system stacks. Each face records its source path relative to `https://fonts.gstatic.com`. Keep the copyright notices and SIL OFL 1.1 at the top of the file when redistributing. These font files are not Apache-licensed.\n\nThe theme ships the same CSS to a site and to Studio without assuming a public filesystem or extra routes. The trade-off is about 222 KiB of CSS before compression, even for faces not used on a page. The configured theme sets `--font-source: embedded` to omit the default console font links. Confirm `font-src` permits `data:` on the target host or use the system stacks. `tokens.css` does not load any fonts.

## SVG masters

| File                   | Use                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `mark.svg`             | Carbon/vermilion open joint for light grounds.                                                                       |
| `mark-inverse.svg`     | Vermilion/acid open joint for carbon grounds.                                                                        |
| `mark-mono.svg`        | Single-colour geometry. `currentColor` inherits when **inlined**; an `<img>` does not inherit the host's CSS colour. |
| `wordmark.svg`         | Carbon symbol and outlined lowercase lettering on light grounds.                                                     |
| `wordmark-inverse.svg` | Chalk symbol and outlined lettering on carbon grounds.                                                               |
| `favicon.svg`          | Fixed carbon tile, readable in either browser appearance. Review at 16px and 32px.                                   |
| `social-card.svg`      | 1200 × 630 vector master. Use the matching `social-card.png` for the rizom.ai site preview.                          |

All seven SVG files are self-contained vectors: no external fonts, images, scripts, or IDs. The open-joint geometry and its gap are identical across masters. Keep it upright in navigation; tilted/cropped treatments belong to large artwork. Keep at least one stroke-width of external clear space and do not squeeze the gap, stretch the symbol, or recolour it as a status indicator.

Use a named image (`alt="Rizom"`) for a standalone brand link. When the mark is beside visible “Rizom” text, use `alt=""` or `aria-hidden="true"` on an inline SVG so it is not announced twice. Choose the positive/inverse asset deliberately; do not invert the coloured files with CSS filters.

The wordmark uses five custom letterforms with a square dot, flat terminals and a rounded-square counter. The same paths appear in both wordmarks and the social card. Distinctiveness and trademark review remain open before a public launch.

### Outline provenance

Bricolage Grotesque is by Mathieu Triay, licensed under the SIL Open Font License 1.1. The [upstream font directory](https://github.com/google/fonts/tree/main/ofl/bricolagegrotesque) contains its license. The outlined artwork is independent of the web fonts in `src/fonts.css`.

The social card’s headline and supporting text were outlined using `@resvg/resvg-wasm` 2.6.2 from static TTF instances supplied by Google Fonts:

| Use                    | Optical size / weight / tracking | TTF SHA-256                                                        |
| ---------------------- | -------------------------------- | ------------------------------------------------------------------ |
| Social headline        | 96 / 600 / −3px at 96px          | `f20792ad96edd72f497707d8f54598e4ad9e04225966d4e6293d307fd44608c2` |
| Social supporting type | 24 / 500 / normal                | `8eed186067a2e3156f29bbf93d0aafa4f52d7d8dbfbabcddfb7aa77c2e4c228b` |

## Validation and next step

From the repository root, run:

```sh
bun run --cwd shared/brand-rizom test
bun run --cwd shared/brand-rizom typecheck
bun run lint --filter=@brains/brand-rizom
```

The root lint runner supplies the repository's TypeScript compatibility loader. Tests cover opt-in scope, reference resolution, unchanged pigments, existing console aliases, readable colour pairs, safe self-contained vectors, and consistent geometry.

Review the contact sheet and the local running implementation, both appearances, fallback fonts, and small icons before any release. Check production font policy, custom lettering distinctiveness, and the social preview on the target host before release. Do not add this package beside the current brand as another permanently competing theme.

## License and trademarks

The files in this package are licensed under Apache-2.0 (see [LICENSE](LICENSE)). The Rizom name and logos remain trademarks of Stichting Rizom Foundation. The license covers the files, not the marks: under section 6 of Apache-2.0 it grants no right to use the name or the logos as trademarks. See [TRADEMARKS.md](../../TRADEMARKS.md) for what is allowed.
