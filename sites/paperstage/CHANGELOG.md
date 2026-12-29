# @rizom/site-storyfold

## 0.2.0-alpha.30

### Patch Changes

- Updated dependencies [[`ff707c6`](https://github.com/rizom-ai/brains/commit/ff707c6273d39ea61db41e119b9f15220446cbe5)]:
  - @rizom/site@0.2.0-alpha.267

## 0.2.0-alpha.29

### Patch Changes

- Updated dependencies [[`7a6653e`](https://github.com/rizom-ai/brains/commit/7a6653e1a401121be784d355f8705cbbd8c2df7c)]:
  - @rizom/site@0.2.0-alpha.266

## 0.2.0-alpha.28

### Patch Changes

- Updated dependencies [[`5297ef1`](https://github.com/rizom-ai/brains/commit/5297ef1e232e88c940cc038f94185c7dc0719ed5)]:
  - @rizom/site@0.2.0-alpha.265

## 0.2.0-alpha.27

### Patch Changes

- Updated dependencies [[`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8)]:
  - @rizom/site@0.2.0-alpha.264

## 0.2.0-alpha.26

### Patch Changes

- Updated dependencies [[`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504)]:
  - @rizom/site@0.2.0-alpha.263

## 0.2.0-alpha.25

### Patch Changes

- [#1805](https://github.com/rizom-ai/brains/pull/1805) [`4e06991`](https://github.com/rizom-ai/brains/commit/4e0699134bf2eab78637ae9deeeb85dda00f9c76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each of these packages now ships a README: what it is, the `brain.yaml` that uses it and its license. Before, their npm pages were empty. `@rizom/theme-books` also links its own README as its homepage instead of the default theme's.

## 0.2.0-alpha.24

### Patch Changes

- [#1688](https://github.com/rizom-ai/brains/pull/1688) [`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sites and themes now declare `bun >=1.5.0` in `engines`, matching the Bun that Brains need.
- Updated dependencies [[`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf)]:
  - @rizom/site@0.2.0-alpha.262

## 0.2.0-alpha.23

### Patch Changes

- [#1553](https://github.com/rizom-ai/brains/pull/1553) [`b103b32`](https://github.com/rizom-ai/brains/commit/b103b3258057e3268fba0579438e7d142a25b359) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each of these packages from npm carries its license text in a `LICENSE` file: AGPL-3.0 for the site packages, Apache-2.0 for the themes. `@rizom/site-rizom-ai` is also a third of its former download size: it ships the built `dist` its exports resolve to, without the source map and without the `src` files that import packages npm does not have.

## 0.2.0-alpha.22

### Patch Changes

- [#1464](https://github.com/rizom-ai/brains/pull/1464) [`ce8b0e9`](https://github.com/rizom-ai/brains/commit/ce8b0e9e6979f82d0b7d9f8db21034008c86a007) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a privacy page at /privacy, its words kept in the brain, linked in the footer beside Pricing and in the small print under the footer's newsletter signup and the paid waitlist.

## 0.2.0-alpha.21

### Patch Changes

- [#1461](https://github.com/rizom-ai/brains/pull/1461) [`0008a90`](https://github.com/rizom-ai/brains/commit/0008a902859c794a6803696b65cff2ddd72f3e7e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let a site publish no pages for an entity type (`pages: false`) and name a type's index page (`index.title`, `index.description`).

  Publish only Paperstage's own pages: no notes, links, topics, agents, skills, summaries or newsletters. The gallery is titled "Gallery — Paperstage", the home talk offers the gallery, About, Pricing and GitHub under its ⋯, and the footer links the library on npm beside GitHub.

- Updated dependencies [[`0008a90`](https://github.com/rizom-ai/brains/commit/0008a902859c794a6803696b65cff2ddd72f3e7e)]:
  - @rizom/site@0.2.0-alpha.261

## 0.2.0-alpha.20

### Patch Changes

- [#1457](https://github.com/rizom-ai/brains/pull/1457) [`df8ffc6`](https://github.com/rizom-ai/brains/commit/df8ffc6904fdc23f1a5d262f4675e2f2c4d7ae56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Give optional details their own row on small screens so they don't cover playback controls or the page action.

## 0.2.0-alpha.19

### Patch Changes

- [#1432](https://github.com/rizom-ai/brains/pull/1432) [`b48cd5d`](https://github.com/rizom-ai/brains/commit/b48cd5db2d951e7baaea744c8e380f935642fcbf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a touch screen the footer's links and the About page's Ask box take a finger: 44px.

## 0.2.0-alpha.18

### Patch Changes

- Updated dependencies [[`ffd7c90`](https://github.com/rizom-ai/brains/commit/ffd7c90945c1ab9ed22b1d0f4149b3950746f517)]:
  - @rizom/site@0.2.0-alpha.260

## 0.2.0-alpha.17

### Patch Changes

- [#1425](https://github.com/rizom-ai/brains/pull/1425) [`d4323db`](https://github.com/rizom-ai/brains/commit/d4323db8c986e4cb71fa3842dd0401bf3aee9c6b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `entityDisplay` takes a navigation `label`, as a route's navigation does: the name of the type's list in the menu and the installed app's shortcuts. Paperstage names its gallery "Gallery" there, so the installed app's shortcut no longer says "Paperstages".
- Updated dependencies [[`d4323db`](https://github.com/rizom-ai/brains/commit/d4323db8c986e4cb71fa3842dd0401bf3aee9c6b)]:
  - @rizom/site@0.2.0-alpha.259

## 0.2.0-alpha.16

### Patch Changes

- Updated dependencies [[`042f4db`](https://github.com/rizom-ai/brains/commit/042f4db6864da928b83e6937aca9390789d1edbe)]:
  - @rizom/site@0.2.0-alpha.258

## 0.2.0-alpha.15

### Patch Changes

- Updated dependencies [[`89375d2`](https://github.com/rizom-ai/brains/commit/89375d258ea637a3fffea3a60672d6abc8823c2d)]:
  - @rizom/site@0.2.0-alpha.257

## 0.2.0-alpha.14

### Patch Changes

- [#1416](https://github.com/rizom-ai/brains/pull/1416) [`4d1a042`](https://github.com/rizom-ai/brains/commit/4d1a042109d3857d145a6f919e9c279439696b79) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new footer under every site page, in the paper: the mark and what Paperstage is; the site's pages (Gallery, Pricing, About); open source (the library on GitHub, Rizom); and the news signup, its field labelled "Paperstage news" with a secondary Subscribe, so a page keeps its one primary. Then the copyright and the credit. Four columns on a desktop; on a phone the two link groups sit side by side. Its words are the brain's, and a brain that wrote only the credit gets the rest. Pricing, whose waitlist is its one email field, has no signup. Addresses with no page get "Nothing here" under the bar, with a way to the gallery (needs a brain that writes `/404` as `404.html`).

## 0.2.0-alpha.13

### Patch Changes

- [#1412](https://github.com/rizom-ai/brains/pull/1412) [`3112170`](https://github.com/rizom-ai/brains/commit/311217017717338d19959d2092de10795d77f4e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Pricing page at `/pricing`, linked in the footer after About and from About's text: Free and Paid as two cards, a paragraph on Paperstage being open source with links to the library and Rizom, and the waitlist's field with "Tell me when it opens". Its words are the brain's, written once as starting copy.

## 0.2.0-alpha.12

### Patch Changes

- [#1411](https://github.com/rizom-ai/brains/pull/1411) [`7693239`](https://github.com/rizom-ai/brains/commit/7693239b9d46c78b5576012ab04797c2c3a6e1d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's site pages follow the editor's rules: About's Stagehand box is a card with the one field, its suggested questions are plain pills that outline in orange, and nothing on About or in the footer is set in mono; the footer's signup takes the 10px control corner.

## 0.2.0-alpha.11

### Patch Changes

- [#1409](https://github.com/rizom-ai/brains/pull/1409) [`96fa563`](https://github.com/rizom-ai/brains/commit/96fa5632da7c4b0e778a8b752497eb12acbb2fb7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The site draws Paperstage's one top bar from the brain's paperstage plugin instead of a copy of its own, marking the gallery or My paperstages where it is on them, and draws none where a talk plays full screen or in the editor. The footer names the gallery Gallery, beside About.

## 0.2.0-alpha.10

### Patch Changes

- [#1406](https://github.com/rizom-ai/brains/pull/1406) [`077d21b`](https://github.com/rizom-ai/brains/commit/077d21b0a58196f6ca7e5d93cd16a7b976e00704) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One top bar on every page around the editor: the Paperstage mark goes home, then Gallery, My paperstages (Mine on a phone) and Write one, the current page marked. It is drawn with the same rules as the paperstage pages' bar, and keeps all three on a phone. About and the rest of the menu live in the footer.

## 0.2.0-alpha.9

### Patch Changes

- [#1401](https://github.com/rizom-ai/brains/pull/1401) [`8c113a8`](https://github.com/rizom-ai/brains/commit/8c113a87dc54c62f5af2ceb3ea085c2b70ac75b9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A tighter top bar: the name, the menu, and Write one as a button. On a phone it keeps only the name and Write one, and the menu moves to the footer. Newsletters is no longer in the menu: issues go out by email, and the signup is in the footer.

## 0.2.0-alpha.8

### Patch Changes

- [#1395](https://github.com/rizom-ai/brains/pull/1395) [`1359171`](https://github.com/rizom-ai/brains/commit/13591718d9263476b9dc51370463566e99ee58d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask page is now About, at `/about`, opening with what Paperstage is, who makes it and a link to its library on GitHub, in words the brain keeps (`paperstage:intro`); `/ask` belongs to the brain's chat, which sent visitors to a sign-in. The footer holds the brain's newsletter signup when it offers one, and credits the Rizom brain the site is made with, linking to rizom.ai, in words the brain keeps (`paperstage:words`). "Write one" leads to `/write`.

## 0.2.0-alpha.7

### Patch Changes

- [#1386](https://github.com/rizom-ai/brains/pull/1386) [`9c501a6`](https://github.com/rizom-ai/brains/commit/9c501a64f2cc83bf7043c92d338bad5458a1e628) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage has its own icon in place of the brain's lantern: two cut sheets in the riso inks, blue and fluorescent pink, overprinted navy where they meet, on paper.

## 0.2.0-alpha.6

### Patch Changes

- [#1357](https://github.com/rizom-ai/brains/pull/1357) [`587524b`](https://github.com/rizom-ai/brains/commit/587524b56cc36aee55761fa5475227d5bbed4bc8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - paperstage.tech gets an Ask page at /ask, in the menu: the brain's Ask copy over the Ask box, questions to start from, and the published FAQs under "Asked before". rizom.ai's Ask room offers its questions the same way.
- Updated dependencies [[`587524b`](https://github.com/rizom-ai/brains/commit/587524b56cc36aee55761fa5475227d5bbed4bc8)]:
  - @rizom/site@0.2.0-alpha.256

## 0.2.0-alpha.5

### Patch Changes

- [#1325](https://github.com/rizom-ai/brains/pull/1325) [`0d4be68`](https://github.com/rizom-ai/brains/commit/0d4be687020a108079a18c6b220462a220e2a979) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, the Paperstage editor no longer shows the site's bar above its own.

## 0.2.0-alpha.4

### Patch Changes

- Updated dependencies [[`191aeeb`](https://github.com/rizom-ai/brains/commit/191aeeb5a90fe3fefb57c74e91a206d639e6b278)]:
  - @rizom/site@0.2.0-alpha.255

## 0.2.0-alpha.3

### Minor Changes

- [#1311](https://github.com/rizom-ai/brains/pull/1311) [`5938265`](https://github.com/rizom-ai/brains/commit/5938265e403262dd6f39f253e8ef0e9576727b72) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The site for paperstage.tech, formerly `@rizom/site-storyfold`: the home page plays "How to use Paperstage". The rizom.ai theme's stage follows the library's rename (`.paperstage`, `ps-` classes).

## 0.2.0-alpha.2

### Patch Changes

- Updated dependencies [[`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551)]:
  - @rizom/site@0.2.0-alpha.254

## 0.2.0-alpha.1

### Patch Changes

- [#1273](https://github.com/rizom-ai/brains/pull/1273) [`da75717`](https://github.com/rizom-ai/brains/commit/da75717c9e668b18a715e15e7f8a828b5f0c47b9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site for storyfold.tech: the home page plays the brain's storyfold "How to use Storyfold" full screen, every storyfold opens at /storyfolds/<slug>, and the other pages carry the name, the storyfolds in the menu and a way to write one.
