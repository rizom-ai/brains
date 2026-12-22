# @brains/theme-rizom-ai

## 0.2.0-alpha.249

### Patch Changes

- [#1813](https://github.com/rizom-ai/brains/pull/1813) [`6e9b143`](https://github.com/rizom-ai/brains/commit/6e9b143ef8f5565c9d221343deb3d2cfe4edebe0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The four theme packages no longer ship their `src/` folder. Their exports resolve only to `dist`, so those files could not be imported, and a site build reads a theme only as the CSS string `dist` exports.
- Updated dependencies [[`6e9b143`](https://github.com/rizom-ai/brains/commit/6e9b143ef8f5565c9d221343deb3d2cfe4edebe0)]:
  - @rizom/theme-default@0.2.0-alpha.242

## 0.2.0-alpha.248

### Patch Changes

- [#1805](https://github.com/rizom-ai/brains/pull/1805) [`4e06991`](https://github.com/rizom-ai/brains/commit/4e0699134bf2eab78637ae9deeeb85dda00f9c76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each of these packages now ships a README: what it is, the `brain.yaml` that uses it and its license. Before, their npm pages were empty. `@rizom/theme-books` also links its own README as its homepage instead of the default theme's.
- Updated dependencies [[`4e06991`](https://github.com/rizom-ai/brains/commit/4e0699134bf2eab78637ae9deeeb85dda00f9c76)]:
  - @rizom/theme-default@0.2.0-alpha.241

## 0.2.0-alpha.247

### Patch Changes

- [#1688](https://github.com/rizom-ai/brains/pull/1688) [`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sites and themes now declare `bun >=1.5.0` in `engines`, matching the Bun that Brains need.
- Updated dependencies [[`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf)]:
  - @rizom/theme-default@0.2.0-alpha.240

## 0.2.0-alpha.246

### Patch Changes

- [#1528](https://github.com/rizom-ai/brains/pull/1528) [`a327aae`](https://github.com/rizom-ai/brains/commit/a327aaebb16f57f20f95dde38a3f2843c1375e33) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Rizom theme states the brand's drawings and fields as roles for printed pages: the outlined wordmark, the symbol and the open-joint pictograms as `--brand-wordmark`, `--brand-mark` and `--brand-glyph-<name>` (inverse on dark pages), and acid and vermilion as the highlight and artwork fields. A pamphlet printed by a Rizom brain is signed with the wordmark, sets the symbol beside its title and marks its cards with the pictograms.

## 0.2.0-alpha.245

### Patch Changes

- [#1465](https://github.com/rizom-ai/brains/pull/1465) [`90ac773`](https://github.com/rizom-ai/brains/commit/90ac773dcc8410a0096cafa6d6e1d76b4fa301b8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare the theme's fonts from the brain's own `/fonts` instead of importing them from Google Fonts. The rizom.ai theme leaves out the default theme's self-hosted faces, as it left out its Google imports.
- Updated dependencies [[`90ac773`](https://github.com/rizom-ai/brains/commit/90ac773dcc8410a0096cafa6d6e1d76b4fa301b8)]:
  - @rizom/theme-default@0.2.0-alpha.239

## 0.2.0-alpha.244

### Patch Changes

- [#1434](https://github.com/rizom-ai/brains/pull/1434) [`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Apply the open-joint identity and locally served type to Rizom, Work and the standalone docs site. Give the handover inline illustrations, editable Studio views, alternative replies and an inspectable Markdown worksheet. Keep the Foundation drawing through governance and connect the filterable Writing archive to its essays. Keep the handbook and guides on docs.rizom.ai. The new homepage text and images are separate Brain content.

## 0.2.0-alpha.243

### Patch Changes

- [#1360](https://github.com/rizom-ai/brains/pull/1360) [`ee16357`](https://github.com/rizom-ai/brains/commit/ee1635730fbdd5af35e1a7a41c61a3f935594a09) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A paperstage on any site can play on the rizom stage, rizom.ai's night, by naming `stage: rizom`: the default theme carries it (also as `paperstageStageCSS`), with its own type. rizom.ai still plays every paperstage that names no stage on it.
- Updated dependencies [[`ee16357`](https://github.com/rizom-ai/brains/commit/ee1635730fbdd5af35e1a7a41c61a3f935594a09)]:
  - @rizom/theme-default@0.2.0-alpha.238

## 0.2.0-alpha.242

### Patch Changes

- [#1311](https://github.com/rizom-ai/brains/pull/1311) [`5938265`](https://github.com/rizom-ai/brains/commit/5938265e403262dd6f39f253e8ef0e9576727b72) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The site for paperstage.tech, formerly `@rizom/site-storyfold`: the home page plays "How to use Paperstage". The rizom.ai theme's stage follows the library's rename (`.paperstage`, `ps-` classes).

## 0.2.0-alpha.241

### Patch Changes

- [#1306](https://github.com/rizom-ai/brains/pull/1306) [`a5a4fc2`](https://github.com/rizom-ai/brains/commit/a5a4fc29440e2f6f7ed042d31fbb85981dc46ec8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On rizom.ai in light mode, small words in the Work room's ruby are a slightly deeper ruby, so they are easy to read on every paper background. Ruby buttons, borders and large type keep their ruby. Dark mode and the Foundation room look the same.

  On The Fourth, small words in the red (labels, links) are a deeper red of the same hue, so they are easy to read on the paper and on white. Red buttons, borders and large type keep the red, and a hovered red button turns a lighter red, where its dark words still read.

- [#1302](https://github.com/rizom-ai/brains/pull/1302) [`454aee9`](https://github.com/rizom-ai/brains/commit/454aee97746485f80e31525f1f61c5bce1316be3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On rizom.ai in light mode, small brass words (section labels, links, dates, guide and docs labels, agent names) are a deeper brass, so they are easy to read on the paper backgrounds. Brass buttons, borders, lines and large headings keep their brass. Dark mode looks the same, except that the header row of a table in the docs is now readable.

## 0.2.0-alpha.240

### Patch Changes

- [#1275](https://github.com/rizom-ai/brains/pull/1275) [`1fd0246`](https://github.com/rizom-ai/brains/commit/1fd0246b9ef7af2b5fbb6d27d693687c9fe807c1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small colored text and the words on colored buttons are easier to read, in light and dark mode, and each theme keeps its colors:

  - The default theme's amber is a shade deeper on paper, so tag labels and links in amber read clearly on every paper background.
  - On rizom.ai in light mode, buttons on the plain brass (the public dashboard's Ask, Studio's buttons, forms) set their words in the dark night ink instead of pale ink, and a hovered button keeps its brass. Buttons in the Work and Foundation rooms and on the deep brass keep their pale words. The Foundation's moss is a shade deeper on paper, so moss labels read on every paper surface.
  - The Fourth's site keeps its mint. In Studio and on the public dashboard in the light look, small mint labels use a deeper mint of the same hue that reads on white.

- Updated dependencies [[`1fd0246`](https://github.com/rizom-ai/brains/commit/1fd0246b9ef7af2b5fbb6d27d693687c9fe807c1)]:
  - @rizom/theme-default@0.2.0-alpha.237

## 0.2.0-alpha.239

### Patch Changes

- [#1268](https://github.com/rizom-ai/brains/pull/1268) [`b3672ac`](https://github.com/rizom-ai/brains/commit/b3672aca42f28facd998fd94601dcc1d3ccddff3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small muted text (dates, labels, counts, and on rizom.ai the secondary buttons) is now easy to read on every background these themes draw, in light and dark mode: it meets WCAG AA contrast (4.5:1) where it used to fall to 3.6:1 on the deeper paper tones. Each theme keeps its colors; the muted text is only a shade darker on light backgrounds and a shade brighter on dark ones. A brain's public dashboard, which uses the brain's site theme, gains the same.
- Updated dependencies [[`b3672ac`](https://github.com/rizom-ai/brains/commit/b3672aca42f28facd998fd94601dcc1d3ccddff3)]:
  - @rizom/theme-default@0.2.0-alpha.236

## 0.2.0-alpha.238

### Patch Changes

- [#1241](https://github.com/rizom-ai/brains/pull/1241) [`02c0e78`](https://github.com/rizom-ai/brains/commit/02c0e78709eedc4025ba83107e96211683daea52) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The rizom.ai theme defines the `rizom` storyfold stage, the rizom.ai night (night, cream and brass, Fraunces narration with mono act numbers, the title screen as the site's hero, a lamp, far flats and glowing threads), and makes it its default: a storyfold on a site with this theme that states no stage plays on it.

## 0.2.0-alpha.237

### Patch Changes

- [#1037](https://github.com/rizom-ai/brains/pull/1037) [`8f301c0`](https://github.com/rizom-ai/brains/commit/8f301c03350a716f012169c8eef64e2e08841750) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On screens wider than rizom.ai's page frame the sides no longer read lighter than the middle. The page's background carries a fine texture, and the story pages' chapters column and the bar painted plain background colour over it, so they showed as flat bands with an edge against the textured sides. On the full grid the chapters column now paints nothing and the drawing's wash fades out toward the words instead; below it, where the drawing runs under the words, the backing stays. The theme's fade behind the bar keeps the texture.

## 0.2.0-alpha.236

### Patch Changes

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`eaccaa1`](https://github.com/rizom-ai/brains/commit/eaccaa13fc1d2cd28e794c206a222bd3021031f7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paper-mode text reaches WCAG AA contrast in Studio. rizom.ai's theme darkens its light muted text and stops carrying the dark mode's pale success green into light mode; The Fourth, light in both modes, now uses the light status colors in both, where the base handed its dark mode pale inks.

## 0.2.0-alpha.235

### Patch Changes

- [`51a88ae`](https://github.com/rizom-ai/brains/commit/51a88ae3bd81a31c2cd8519f8f38781966af5b44) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare the shared Rizom button defaults once, in `@rizom/theme-default`.

  Both brand themes restated the full `--rizom-btn-*` vocabulary; 23 of the
  declarations were character-identical. Those now live in the base theme both
  brands compose (same `@layer theme` / `:root` scope), with each brand keeping
  only its genuine deltas. Composed token values are verified unchanged for both
  themes, and sites running the plain default theme now get real button defaults
  instead of relying on per-component fallbacks.

- Updated dependencies [[`51a88ae`](https://github.com/rizom-ai/brains/commit/51a88ae3bd81a31c2cd8519f8f38781966af5b44)]:
  - @rizom/theme-default@0.2.0-alpha.235

## 0.2.0-alpha.234

### Patch Changes

- [`b2e45ab`](https://github.com/rizom-ai/brains/commit/b2e45ab653f68fb995821e84143d3be39e9a8dd5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **LICENSE CHANGE.** The repository has moved from Apache-2.0 to a split licensing model. The SDK and theme packages — `@rizom/site`, `@rizom/site-sections`, `@rizom/theme-default`, `@rizom/theme-signal`, `@rizom/theme-rizom-ai` — remain **Apache-2.0**; the Rizom-owned site packages (`@rizom/site-docs`, `@rizom/site-rizom`, `@rizom/site-rizom-ai`, `@rizom/site-rizom-foundation`, `@rizom/site-rizom-work`) are now **AGPL-3.0-only**. Site packages built against the Apache-licensed interfaces are not considered derivative works of the runtime and may be licensed however their authors choose. Versions published before this release remain available under Apache-2.0.

- Updated dependencies [[`b2e45ab`](https://github.com/rizom-ai/brains/commit/b2e45ab653f68fb995821e84143d3be39e9a8dd5)]:
  - @rizom/theme-default@0.2.0-alpha.234

## 0.2.0-alpha.233

### Patch Changes

- [`76a29f9`](https://github.com/rizom-ai/brains/commit/76a29f93e5b53044d0b59fecf36831fda8aa6a24) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish correct registry metadata for site and theme packages. `postpack: publish-manifest restore` put the authoring manifest back mid-publish, and npm derives the registry packument from the on-disk manifest _after_ postpack — so every release shipped a correct tarball alongside a packument that retained `publishPeerDependencies` and dropped the real `@rizom/brain` peer range (0.2.0-alpha.231 and .232 are affected; the same mechanism caused the earlier `workspace:*` packuments). Restoring is now done once by the release wrapper after the whole publish completes, and a drift-guard test fails if any publishable package reintroduces a mid-publish restore.

- Updated dependencies [[`76a29f9`](https://github.com/rizom-ai/brains/commit/76a29f93e5b53044d0b59fecf36831fda8aa6a24)]:
  - @rizom/theme-default@0.2.0-alpha.233

## 0.2.0-alpha.232

### Patch Changes

- [`8ec2bd7`](https://github.com/rizom-ai/brains/commit/8ec2bd745e2aa25c61f48216e7552c48e6466361) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reject published site/theme manifests that ship unresolved `workspace:` specifiers in any dependency field. The release-time peer-metadata check now guards against the alpha.144/145 packument failure mode (a `workspace:*` range surviving into the registry manifest) in addition to the `@rizom/brain` peer range and authoring-only field checks.

- Updated dependencies [[`8ec2bd7`](https://github.com/rizom-ai/brains/commit/8ec2bd745e2aa25c61f48216e7552c48e6466361)]:
  - @rizom/theme-default@0.2.0-alpha.232

## 0.2.0-alpha.231

### Patch Changes

- [#71](https://github.com/rizom-ai/brains/pull/71) [`c7547f5`](https://github.com/rizom-ai/brains/commit/c7547f5dfa2756cfded40800b7fdb76a8375ef4f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Release site and theme packages independently and publish standard `@rizom/brain` peer compatibility metadata in both npm packuments and tarballs.

- Updated dependencies [[`c7547f5`](https://github.com/rizom-ai/brains/commit/c7547f5dfa2756cfded40800b7fdb76a8375ef4f)]:
  - @rizom/theme-default@0.2.0-alpha.231

## 0.2.0-alpha.230

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.230

## 0.2.0-alpha.229

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.229

## 0.2.0-alpha.228

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.228

## 0.2.0-alpha.227

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.227

## 0.2.0-alpha.226

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.225

## 0.2.0-alpha.224

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.224

## 0.2.0-alpha.223

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.222

## 0.2.0-alpha.221

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.221

## 0.2.0-alpha.220

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.220

## 0.2.0-alpha.219

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.218

## 0.2.0-alpha.217

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.217

## 0.2.0-alpha.216

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.215

## 0.2.0-alpha.214

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.214

## 0.2.0-alpha.213

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.213

## 0.2.0-alpha.212

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.211

## 0.2.0-alpha.210

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.210

## 0.2.0-alpha.209

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.209

## 0.2.0-alpha.208

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.208

## 0.2.0-alpha.207

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.207

## 0.2.0-alpha.206

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.206

## 0.2.0-alpha.205

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.205

## 0.2.0-alpha.204

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.204

## 0.2.0-alpha.203

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.203

## 0.2.0-alpha.202

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.202

## 0.2.0-alpha.201

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.201

## 0.2.0-alpha.200

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.200

## 0.2.0-alpha.199

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.199

## 0.2.0-alpha.198

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.198

## 0.2.0-alpha.197

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.197

## 0.2.0-alpha.196

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.196

## 0.2.0-alpha.195

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.195

## 0.2.0-alpha.194

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.194

## 0.2.0-alpha.193

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.193

## 0.2.0-alpha.192

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.192

## 0.2.0-alpha.191

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.191

## 0.2.0-alpha.190

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.190

## 0.2.0-alpha.189

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.189

## 0.2.0-alpha.188

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.188

## 0.2.0-alpha.187

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.187

## 0.2.0-alpha.186

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.186

## 0.2.0-alpha.185

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.185

## 0.2.0-alpha.184

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.184

## 0.2.0-alpha.183

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.183

## 0.2.0-alpha.182

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.182

## 0.2.0-alpha.181

### Patch Changes

- [`d73368f`](https://github.com/rizom-ai/brains/commit/d73368f4c44dcf473ba78eff5485af723ad8bc75) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The theme now owns its complete font set: the base theme's Google-font imports (Barlow, JetBrains Mono, and a Fraunces slice missing SOFT below 30) are stripped at composition, and theme.css imports Fraunces with the full SOFT 0–100 axis (the brain screens dial SOFT 20) alongside IBM Plex Sans/Mono. Every deployed page loses two dead font-CSS requests. The growth diagram gets a real mobile treatment: filaments and node rings keep their drawn stroke weight at any scale (`vector-effect: non-scaling-stroke`), and below `md` the zone labels enlarge to stay legible while the sub-captions and ticks yield until there is room.

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.181

## 0.2.0-alpha.180

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.180

## 0.2.0-alpha.179

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.179

## 0.2.0-alpha.178

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.178

## 0.2.0-alpha.177

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.177

## 0.2.0-alpha.176

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.176

## 0.2.0-alpha.175

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.175

## 0.2.0-alpha.174

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.174

## 0.2.0-alpha.173

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.173

## 0.2.0-alpha.172

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.172

## 0.2.0-alpha.171

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.171

## 0.2.0-alpha.170

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.170

## 0.2.0-alpha.169

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.169

## 0.2.0-alpha.168

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.168

## 0.2.0-alpha.167

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.167

## 0.2.0-alpha.166

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.166

## 0.2.0-alpha.165

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.165

## 0.2.0-alpha.164

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.164

## 0.2.0-alpha.163

### Patch Changes

- Updated dependencies []:
  - @rizom/theme-default@0.2.0-alpha.163

## 0.2.0-alpha.162

### Patch Changes

- [`457e95f`](https://github.com/rizom-ai/brains/commit/457e95f38476ef5fdc2b676ae83153de6be66599) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Themes become independently published npm packages, completing the
  published-package model for brain.yaml: `@rizom/theme-default` (the editorial
  base) and `@rizom/theme-rizom-ai` (the consolidated rizom.ai theme, depending
  on the base so fixes flow via npm resolution) publish dist-only artifacts with
  their CSS inlined. The brain entrypoint registers `@rizom/theme-default` and
  keeps a `@brains/theme-default` alias for pre-rename brain.yaml files; hosted
  deployments install `@rizom/*` theme refs next to the brain instead of
  requiring themes to be bundled into a brain release.
- Updated dependencies [[`457e95f`](https://github.com/rizom-ai/brains/commit/457e95f38476ef5fdc2b676ae83153de6be66599)]:
  - @rizom/theme-default@0.2.0-alpha.162

## 0.2.0-alpha.161

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- Updated dependencies []:
  - @brains/theme-default@0.2.0-alpha.160
