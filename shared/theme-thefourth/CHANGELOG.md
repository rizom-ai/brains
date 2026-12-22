# @rizom/theme-thefourth

## 0.2.0-alpha.10

### Patch Changes

- [#1813](https://github.com/rizom-ai/brains/pull/1813) [`6e9b143`](https://github.com/rizom-ai/brains/commit/6e9b143ef8f5565c9d221343deb3d2cfe4edebe0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The four theme packages no longer ship their `src/` folder. Their exports resolve only to `dist`, so those files could not be imported, and a site build reads a theme only as the CSS string `dist` exports.

## 0.2.0-alpha.9

### Patch Changes

- [#1805](https://github.com/rizom-ai/brains/pull/1805) [`4e06991`](https://github.com/rizom-ai/brains/commit/4e0699134bf2eab78637ae9deeeb85dda00f9c76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each of these packages now ships a README: what it is, the `brain.yaml` that uses it and its license. Before, their npm pages were empty. `@rizom/theme-books` also links its own README as its homepage instead of the default theme's.

## 0.2.0-alpha.8

### Patch Changes

- [#1688](https://github.com/rizom-ai/brains/pull/1688) [`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sites and themes now declare `bun >=1.5.0` in `engines`, matching the Bun that Brains need.

## 0.2.0-alpha.7

### Patch Changes

- [#1553](https://github.com/rizom-ai/brains/pull/1553) [`b103b32`](https://github.com/rizom-ai/brains/commit/b103b3258057e3268fba0579438e7d142a25b359) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each of these packages from npm carries its license text in a `LICENSE` file: AGPL-3.0 for the site packages, Apache-2.0 for the themes. `@rizom/site-rizom-ai` is also a third of its former download size: it ships the built `dist` its exports resolve to, without the source map and without the `src` files that import packages npm does not have.

## 0.2.0-alpha.6

### Patch Changes

- [#1306](https://github.com/rizom-ai/brains/pull/1306) [`a5a4fc2`](https://github.com/rizom-ai/brains/commit/a5a4fc29440e2f6f7ed042d31fbb85981dc46ec8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On rizom.ai in light mode, small words in the Work room's ruby are a slightly deeper ruby, so they are easy to read on every paper background. Ruby buttons, borders and large type keep their ruby. Dark mode and the Foundation room look the same.

  On The Fourth, small words in the red (labels, links) are a deeper red of the same hue, so they are easy to read on the paper and on white. Red buttons, borders and large type keep the red, and a hovered red button turns a lighter red, where its dark words still read.

## 0.2.0-alpha.5

### Patch Changes

- [#1289](https://github.com/rizom-ai/brains/pull/1289) [`7a19f30`](https://github.com/rizom-ai/brains/commit/7a19f3084838b1361370435e536bb7aa756b15eb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Fourth's site keeps its mint for marks. A name set in the secondary color on a site map, such as a constellation or a topic territory, uses the deeper mint of the same hue that reads on paper.

## 0.2.0-alpha.4

### Patch Changes

- [#1275](https://github.com/rizom-ai/brains/pull/1275) [`1fd0246`](https://github.com/rizom-ai/brains/commit/1fd0246b9ef7af2b5fbb6d27d693687c9fe807c1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small colored text and the words on colored buttons are easier to read, in light and dark mode, and each theme keeps its colors:

  - The default theme's amber is a shade deeper on paper, so tag labels and links in amber read clearly on every paper background.
  - On rizom.ai in light mode, buttons on the plain brass (the public dashboard's Ask, Studio's buttons, forms) set their words in the dark night ink instead of pale ink, and a hovered button keeps its brass. Buttons in the Work and Foundation rooms and on the deep brass keep their pale words. The Foundation's moss is a shade deeper on paper, so moss labels read on every paper surface.
  - The Fourth's site keeps its mint. In Studio and on the public dashboard in the light look, small mint labels use a deeper mint of the same hue that reads on white.

## 0.2.0-alpha.3

### Patch Changes

- [#1194](https://github.com/rizom-ai/brains/pull/1194) [`43a81b0`](https://github.com/rizom-ai/brains/commit/43a81b07617dc291b51478a4bcdb3830823e0806) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's climate toggle now works on a brain that uses The Fourth theme. The theme gave light and dark the same paper colors, so switching Studio to its dark climate changed nothing. Studio's dark climate now shows ink with paper text and a lighter red that stays readable on ink. The public site keeps its single paper look in both modes.

## 0.2.0-alpha.2

### Patch Changes

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`eaccaa1`](https://github.com/rizom-ai/brains/commit/eaccaa13fc1d2cd28e794c206a222bd3021031f7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paper-mode text reaches WCAG AA contrast in Studio. rizom.ai's theme darkens its light muted text and stops carrying the dark mode's pale success green into light mode; The Fourth, light in both modes, now uses the light status colors in both, where the base handed its dark mode pale inks.

## 0.2.0-alpha.1

### Patch Changes

- [#759](https://github.com/rizom-ai/brains/pull/759) [`0a1cd98`](https://github.com/rizom-ai/brains/commit/0a1cd98a36c3ffc8a2b6314932c8d2f856eefd88) Thanks [@yeehaa123](https://github.com/yeehaa123)! - New site and theme for The Fourth, a brand consultancy in Taipei: the homepage opens on a paper stage between two curtains, with a red keyhole the visitor steps through as they scroll, under a header with the logo and the site's call to action and a footer with the sign-off and the email. The theme carries the paper, the ink, the stage lights and the type.
