# @rizom/theme-books

## 0.2.0-alpha.7

### Patch Changes

- [#1813](https://github.com/rizom-ai/brains/pull/1813) [`6e9b143`](https://github.com/rizom-ai/brains/commit/6e9b143ef8f5565c9d221343deb3d2cfe4edebe0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The four theme packages no longer ship their `src/` folder. Their exports resolve only to `dist`, so those files could not be imported, and a site build reads a theme only as the CSS string `dist` exports.

## 0.2.0-alpha.6

### Patch Changes

- [#1805](https://github.com/rizom-ai/brains/pull/1805) [`4e06991`](https://github.com/rizom-ai/brains/commit/4e0699134bf2eab78637ae9deeeb85dda00f9c76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each of these packages now ships a README: what it is, the `brain.yaml` that uses it and its license. Before, their npm pages were empty. `@rizom/theme-books` also links its own README as its homepage instead of the default theme's.

## 0.2.0-alpha.5

### Patch Changes

- [#1688](https://github.com/rizom-ai/brains/pull/1688) [`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sites and themes now declare `bun >=1.5.0` in `engines`, matching the Bun that Brains need.

## 0.2.0-alpha.4

### Patch Changes

- [#1553](https://github.com/rizom-ai/brains/pull/1553) [`b103b32`](https://github.com/rizom-ai/brains/commit/b103b3258057e3268fba0579438e7d142a25b359) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each of these packages from npm carries its license text in a `LICENSE` file: AGPL-3.0 for the site packages, Apache-2.0 for the themes. `@rizom/site-rizom-ai` is also a third of its former download size: it ships the built `dist` its exports resolve to, without the source map and without the `src` files that import packages npm does not have.

## 0.2.0-alpha.3

### Patch Changes

- [#1268](https://github.com/rizom-ai/brains/pull/1268) [`b3672ac`](https://github.com/rizom-ai/brains/commit/b3672aca42f28facd998fd94601dcc1d3ccddff3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small muted text (dates, labels, counts, and on rizom.ai the secondary buttons) is now easy to read on every background these themes draw, in light and dark mode: it meets WCAG AA contrast (4.5:1) where it used to fall to 3.6:1 on the deeper paper tones. Each theme keeps its colors; the muted text is only a shade darker on light backgrounds and a shade brighter on dark ones. A brain's public dashboard, which uses the brain's site theme, gains the same.

## 0.2.0-alpha.2

### Patch Changes

- [#1153](https://github.com/rizom-ai/brains/pull/1153) [`06beb9b`](https://github.com/rizom-ai/brains/commit/06beb9bd2da006fa43570e70a89199cf6a3e827e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Headings in the books theme keep their thin strokes on screen. Bodoni Moda picks its optical size from the type size, and at headline sizes its display cut thinned the hairlines until they vanished. Headings now use a smaller optical size and a medium weight.

## 0.2.0-alpha.1

### Minor Changes

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the reading site for book brains: `@rizom/site-books` (the bar with the brain's name and navigation, routes, arrow-key paging) and `@rizom/theme-books` (paper and ink with a red pencil, Didone display, a reading serif and typewriter sigla, dark mode). Book sections render as a reading page with their siglum and place in the book, spaced emphasis as letter-spacing, and their source; generated detail pages take their title from the entry.

### Patch Changes

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Book brains can be asked about their work. The books site has an Ask page: the guest box under the site's name, a rail listing the passages an answer cites by siglum, book and year, each linked to its page, and a note when asking is not open. A section's reading page offers "Ask about AC-2", which starts the question with the siglum. Answers cite book sections only; a book's title entry, its contents, is never a source, and a cited entry is titled by its page title, so a section reads as its siglum. The book plugin tells the agent to search the books first, cite by siglum and book, quote the text verbatim and say when the books do not address a question. Core configures the entity links its answer sources read, so a site-builder bundled apart from core no longer leaves every source uncitable.
