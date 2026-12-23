# @rizom/site

## 0.2.0-alpha.267

### Patch Changes

- [#1888](https://github.com/rizom-ai/brains/pull/1888) [`ff707c6`](https://github.com/rizom-ai/brains/commit/ff707c6273d39ea61db41e119b9f15220446cbe5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rebuild the Site SDK against the shared runtime that restricts MCP debug access to administrators and reports approval outcomes.

## 0.2.0-alpha.266

### Patch Changes

- [#1887](https://github.com/rizom-ai/brains/pull/1887) [`7a6653e`](https://github.com/rizom-ai/brains/commit/7a6653e1a401121be784d355f8705cbbd8c2df7c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rebuild the Site SDK with the shared connection and operator link contracts used by Brain so both packages can be checked against the same build inputs.

## 0.2.0-alpha.265

### Patch Changes

- [#1886](https://github.com/rizom-ai/brains/pull/1886) [`5297ef1`](https://github.com/rizom-ai/brains/commit/5297ef1e232e88c940cc038f94185c7dc0719ed5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rebuild the Site SDK with the current shared dependencies so the Brain and Site 0.2 release candidates can be verified against the same source.

## 0.2.0-alpha.264

### Patch Changes

- [#1839](https://github.com/rizom-ai/brains/pull/1839) [`4646e0d`](https://github.com/rizom-ai/brains/commit/4646e0d034feb054d1bb72472a33c5d6391599e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let sites specify exact HTTPS replacements for retired guest answer links. Point Rizom's audit, team and setup links at their published destinations and avoid repeated contributor names in saved answers.

## 0.2.0-alpha.263

### Patch Changes

- [#1825](https://github.com/rizom-ai/brains/pull/1825) [`baa9006`](https://github.com/rizom-ai/brains/commit/baa90060913e39ca0e3c22d5fd45ca5cf7ecc504) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow sites to map individual public records to named sections of a page. Rizom's Ask room can cite seven Foundation and Method sections at their actual anchors.

## 0.2.0-alpha.262

### Patch Changes

- [#1688](https://github.com/rizom-ai/brains/pull/1688) [`1d199f9`](https://github.com/rizom-ai/brains/commit/1d199f9a9c43fde18dba1d131c73028c4e59e9bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sites and themes now declare `bun >=1.5.0` in `engines`, matching the Bun that Brains need.

## 0.2.0-alpha.261

### Patch Changes

- [#1461](https://github.com/rizom-ai/brains/pull/1461) [`0008a90`](https://github.com/rizom-ai/brains/commit/0008a902859c794a6803696b65cff2ddd72f3e7e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let a site publish no pages for an entity type (`pages: false`) and name a type's index page (`index.title`, `index.description`).

  Publish only Paperstage's own pages: no notes, links, topics, agents, skills, summaries or newsletters. The gallery is titled "Gallery — Paperstage", the home talk offers the gallery, About, Pricing and GitHub under its ⋯, and the footer links the library on npm beside GitHub.

## 0.2.0-alpha.260

### Patch Changes

- [#1427](https://github.com/rizom-ai/brains/pull/1427) [`ffd7c90`](https://github.com/rizom-ai/brains/commit/ffd7c90945c1ab9ed22b1d0f4149b3950746f517) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish compiled JavaScript and declarations so plain TypeScript can import site types without JSX settings. Reject misspelled local section templates in `defineSite()` and list the available names.

## 0.2.0-alpha.259

### Patch Changes

- [#1425](https://github.com/rizom-ai/brains/pull/1425) [`d4323db`](https://github.com/rizom-ai/brains/commit/d4323db8c986e4cb71fa3842dd0401bf3aee9c6b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `entityDisplay` takes a navigation `label`, as a route's navigation does: the name of the type's list in the menu and the installed app's shortcuts. Paperstage names its gallery "Gallery" there, so the installed app's shortcut no longer says "Paperstages".

## 0.2.0-alpha.258

### Patch Changes

- [#1424](https://github.com/rizom-ai/brains/pull/1424) [`042f4db`](https://github.com/rizom-ai/brains/commit/042f4db6864da928b83e6937aca9390789d1edbe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make `languagePath`, `SOCIAL_LINK_PLATFORM_LABELS` and `SiteDefinitionOverrides` stable. Remove the experimental validators, `NavigationSlots` and `SiteContent*Definition` types from site authoring exports. Migrate site packages to `defineSite`, `defineSection` and `sectionGroup`; existing instance `src/site-content.ts` files continue to load.

## 0.2.0-alpha.257

### Patch Changes

- [#1421](https://github.com/rizom-ai/brains/pull/1421) [`89375d2`](https://github.com/rizom-ai/brains/commit/89375d258ea637a3fffea3a60672d6abc8823c2d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Document the site starter and mark advanced exports `@experimental`. The layout slot, copy, social platform, alternate page and route translation types exposed by stable definitions are now covered by the 0.2 patch guarantee.

## 0.2.0-alpha.256

### Patch Changes

- [#1357](https://github.com/rizom-ai/brains/pull/1357) [`587524b`](https://github.com/rizom-ai/brains/commit/587524b56cc36aee55761fa5475227d5bbed4bc8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - paperstage.tech gets an Ask page at /ask, in the menu: the brain's Ask copy over the Ask box, questions to start from, and the published FAQs under "Asked before". rizom.ai's Ask room offers its questions the same way.

## 0.2.0-alpha.255

### Patch Changes

- [#1317](https://github.com/rizom-ai/brains/pull/1317) [`191aeeb`](https://github.com/rizom-ai/brains/commit/191aeeb5a90fe3fefb57c74e91a206d639e6b278) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `SiteMetadata.ogImageId` names the image a site's links preview with, for a page that has no image of its own.

## 0.2.0-alpha.254

### Patch Changes

- [#1301](https://github.com/rizom-ai/brains/pull/1301) [`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `SiteMetadata.themeMode` accepts `system`: the site follows each visitor's own light or dark preference.

## 0.2.0-alpha.253

### Patch Changes

- [#1238](https://github.com/rizom-ai/brains/pull/1238) [`295e382`](https://github.com/rizom-ai/brains/commit/295e382c05f216c28e6c25e9e60be2792169fa6d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A route no longer opts its words into the brain with `copy: "brain"`: every page's words live there by default, and the setting is deprecated and ignored. The Fourth's, rizom.ai's and rizom.work's pages drop it and need brain 0.2.0-alpha.875 or later.

## 0.2.0-alpha.252

### Patch Changes

- [#1216](https://github.com/rizom-ai/brains/pull/1216) [`e26df4d`](https://github.com/rizom-ai/brains/commit/e26df4db77dbcbe3e1e35f2a7cf70f770da45897) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Fourth's menu and footer words, with each page's name and gloss, live in the brain in English and Chinese, where The Fourth edits them in Studio. The pages look as before. Needs brain 0.2.0-alpha.865 or later.

## 0.2.0-alpha.251

### Patch Changes

- [#1203](https://github.com/rizom-ai/brains/pull/1203) [`a7b9bcb`](https://github.com/rizom-ai/brains/commit/a7b9bcbf3b33566fbbe98aa12ba1afb5681f079a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A route can say `copy: "brain"`: its sections' `content` is written to the brain once, and the page is built from the brain's text alone after that. It needs a brain that knows the option.

## 0.2.0-alpha.250

### Patch Changes

- [#1185](https://github.com/rizom-ai/brains/pull/1185) [`7bf513f`](https://github.com/rizom-ai/brains/commit/7bf513f877b031fa3a685ae501393fa8b294aec5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - rizom.ai offers its newsletter where readers are: each essay ends with "The next essay, by email" and the signup, and every other page carries it in the footer under the site's description. It appears only when the brain has a newsletter configured, in the site's own type and the room's accent, and a signup without the form's script lands on `/subscribe/thanks` or `/subscribe/error`. Site layouts now receive the brain's `slots` in their props, so a layout can place what plugins offer.

## 0.2.0-alpha.249

### Minor Changes

- [#1159](https://github.com/rizom-ai/brains/pull/1159) [`20470e1`](https://github.com/rizom-ai/brains/commit/20470e18a37d7fc60d82f184b414f2bd8f373a27) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A route can name the entry its page shows, `sourceEntityId` beside `sourceEntityType`, so links to that entry by type and id find its page.

## 0.2.0-alpha.248

### Patch Changes

- [#1096](https://github.com/rizom-ai/brains/pull/1096) [`127222c`](https://github.com/rizom-ai/brains/commit/127222c3e8256a3e650355284a87cfe7b7673bc4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site now accepts sections that bring their own drawing per language; until now `defineSite` refused them. The Fourth's homepage gets its Chinese drawing from Sam's design: Act II sets the old copy beside the locked good copy, Act III puts its claim beside a card of the worlds, Act IV titles its cards and hangs each quote under its client, and Chinese pages drop the italics and tight tracking. The header and menu gloss each page in Chinese, and the language switch names the language being read first. Act IV's cards lie on their tilted grid again on every homepage, where the inner pages' stack had flattened them into a column.

## 0.2.0-alpha.247

### Patch Changes

- [#1014](https://github.com/rizom-ai/brains/pull/1014) [`d3c1582`](https://github.com/rizom-ai/brains/commit/d3c158253cce4346b1bb95e17083d2a47e30e725) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `SiteMetadataCTA` has an optional `subtitle`, a line under the call to action's heading, which the site-info record now keeps.

## 0.2.0-alpha.246

### Patch Changes

- [#943](https://github.com/rizom-ai/brains/pull/943) [`a6da1fa`](https://github.com/rizom-ai/brains/commit/a6da1fa75278644cf8217d8ddceedcddb5154003) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site lists the data its sections are drawn from in `dataSources`: fetching sources declared with `defineDataSource` from `@rizom/brain/entities`. A section names one with `dataSource` in its metadata, and what the source answers is the section's content. `defineSite` refuses two sources with one id, a section naming a source the site does not declare, and anything but a fetching source.

## 0.2.0-alpha.245

### Patch Changes

- [#857](https://github.com/rizom-ai/brains/pull/857) [`b48235b`](https://github.com/rizom-ai/brains/commit/b48235b1589bfcfe46398086b35a678ae0ac7863) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site route may name the languages its plugin fills it in per request (`languages`); the site builds the page in each without saved copy, so a form's pages exist in every language it is translated to. The Fourth dresses the brain's forms, the brand test among them, on its paper stage: each step a card, each answer a cut-out that turns mustard when picked, its ink pills for buttons and its red for errors. Deploy with the brain release that serves forms from content.

## 0.2.0-alpha.244

### Patch Changes

- [#851](https://github.com/rizom-ai/brains/pull/851) [`60bd903`](https://github.com/rizom-ai/brains/commit/60bd90309108aaa24bf8597d8245260dbc479e39) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The entity display description sits on `EntityDisplayEntry`, where editors show it, and `SectionDefinitionInput` says what it is: one section placed on a route, by its id, its `namespace:name` template and its content or data query. It had carried the entity display description.

## 0.2.0-alpha.243

### Patch Changes

- [#835](https://github.com/rizom-ai/brains/pull/835) [`804a82c`](https://github.com/rizom-ai/brains/commit/804a82c4759f9301bf3fc38948d4529b7c877251) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `SiteLayoutInfo` carries the anchor's `photo`. The Fourth's footer follows Sam's mockup: the wordmark beside the profiles, stacked, and the email; then the anchor's photo, the places of the privacy, terms and cookie pages, and the language switch as a pill over the copyright and the credit to Rizom.

## 0.2.0-alpha.242

### Patch Changes

- [#832](https://github.com/rizom-ai/brains/pull/832) [`e760242`](https://github.com/rizom-ai/brains/commit/e76024214dbe73dda4eb588cfb487fee6ab190c4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/site` exports `SocialLinkPlatform` and `SOCIAL_LINK_PLATFORM_LABELS`, and a layout's social links can name a podcast. The docs and Rizom sites name their links from that one list.

  The Fourth's homepage follows Sam's one-page design. Act I has one way on, "How it works", and no thread on the key's tag. Act III names each program in bold. Act IV pins the clients' words on paper beside the stories, Rizom's on the right and TWTN's on the left, with no links on the cards. The epilogue introduces the team: each guide's portrait, name, bio and areas of expertise, stacked on a phone, with no button. The footer lists the brain's profiles (each in a new tab) and credits Rizom in place of the city line.

## 0.2.0-alpha.241

### Minor Changes

- [#802](https://github.com/rizom-ai/brains/pull/802) [`86b4c58`](https://github.com/rizom-ai/brains/commit/86b4c582c2cb4982aef3995f38f054e6cea34d70) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Breaking: a route places a schema-first section by its runtime name, `namespace:name` (`home:hero`), the same form every template has. The dotted `home.hero` was rewritten by `defineSite()` only, so a site exported without it rendered nothing for those sections; it is now rejected with the colon spelling to use. `defineSite()` still makes `content.home.hero` the fallback of the section placed as `home:hero`, and validation messages name sections the same way. The bundled sites use the colon form.

## 0.2.0-alpha.240

### Patch Changes

- [#778](https://github.com/rizom-ai/brains/pull/778) [`66de6ee`](https://github.com/rizom-ai/brains/commit/66de6ee6c8c1a29d5b4d9220dcc7375dd5e679b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site can declare the languages it is built in: `defineSite({ languages: ["en", "zh-TW"] })`, the first the default. Language tags are validated, a language declared twice is refused, and so is a route under another language's path. `languagePath(language, defaultLanguage, path)` gives where a page lives in a language: the default keeps the route's own path, every other language puts its lowercased tag in front (`/zh-tw/about`). Layouts receive the page's `language` and its `alternates` (`SiteAlternate`: every language the page is built in, with its path there), for a language switch that offers only what exists. A route can carry its head and navigation label in the other languages (`translations: { "zh-TW": { title, description, navigationLabel } }`), and site metadata its title, description, copyright and call to action (`translations`, `SiteMetadataTranslation`). A section can be drawn another way in another language: `defineSection(schema, Component, { …meta, components: { "zh-TW": ComponentZh } })`; both drawings read the same copy fields.

## 0.2.0-alpha.239

### Patch Changes

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site can render an entity type's pages with a template of its choosing through `entityDisplay.<type>.detailTemplate`. The books site renders topics as theme pages: the theme's summary, a strand showing how many sections of each book stand close to it by year, and its closest passages, all found by stored embeddings without API calls. A section split across several entries counts once. Plugins share one related-entries lookup over stored embeddings, `findRelatedEntities`. Detail pages fall back to the title in an entry's frontmatter before naming it by type and slug. Book pages count one book or section in the singular.

## 0.2.0-alpha.238

### Patch Changes

- [#440](https://github.com/rizom-ai/brains/pull/440) [`170627a`](https://github.com/rizom-ai/brains/commit/170627a74751e592f1818776a8209aa2ef2b21f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Exports `entityDisplaySchema`, the one definition of a site's entity display settings; `EntityDisplayEntry` is derived from it.

## 0.2.0-alpha.237

### Patch Changes

- [#439](https://github.com/rizom-ai/brains/pull/439) [`3d40351`](https://github.com/rizom-ai/brains/commit/3d40351fa5b05ab04d1e7a196a3287a4fda5bf57) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Clarify and test entityDisplay.citable semantics: false always excludes a type from answer citations; any true entries form an explicit selection, otherwise page-bearing entries remain candidates unless excluded. Citation selection does not remove routes or grant access permissions.

## 0.2.0-alpha.236

### Patch Changes

- [#438](https://github.com/rizom-ai/brains/pull/438) [`8df97bf`](https://github.com/rizom-ai/brains/commit/8df97bf413df6bc4d5d0d20e06366b2720a591c6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Entity display entries accept `citable: true`, marking a type as a piece of work a visitor's answer may cite as a source.

## 0.2.0-alpha.235

### Patch Changes

- [#182](https://github.com/rizom-ai/brains/pull/182) [`8b10704`](https://github.com/rizom-ai/brains/commit/8b107040ea95cb3e87d8ae1bebd8dc3876f84c75) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move the prerelease site-authoring contract from Preact to React 19 and React DOM before the stable 0.2.0 compatibility line is frozen.

## 0.2.0-alpha.234

### Patch Changes

- [`81e8f76`](https://github.com/rizom-ai/brains/commit/81e8f767a67e1efcdb585b3929635b35c6519214) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Raise the minimum Zod 4 range to 4.2 so workspace schemas use the Standard Schema JSON conversion required by the MCP v2 runtime.

## 0.2.0-alpha.233

### Patch Changes

- [#92](https://github.com/rizom-ai/brains/pull/92) [`964de88`](https://github.com/rizom-ai/brains/commit/964de8838ad9a2b686a0031d540e6d2756318d2b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the stable `@rizom/site` authoring SDK brand-neutral by moving the Rizom-specific frame, navigation, ecosystem, and footer contracts to `@rizom/site-rizom`.

## 0.2.0-alpha.232

### Minor Changes

- [`e4bd645`](https://github.com/rizom-ai/brains/commit/e4bd6451d4d83efb43b6847c5729b1ad9ef041ae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Require rendered section schemas to produce JSON-native object content. Optional section fields must normalize absence to `null`; schemas that emit `undefined`, primitives, functions, or other non-JSON values now fail typechecking.

  Export shared JSON document types from `@rizom/site` for site-authoring contracts.

## 0.2.0-alpha.231

### Patch Changes

- [`b2e45ab`](https://github.com/rizom-ai/brains/commit/b2e45ab653f68fb995821e84143d3be39e9a8dd5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **LICENSE CHANGE.** The repository has moved from Apache-2.0 to a split licensing model. The SDK and theme packages — `@rizom/site`, `@rizom/site-sections`, `@rizom/theme-default`, `@rizom/theme-signal`, `@rizom/theme-rizom-ai` — remain **Apache-2.0**; the Rizom-owned site packages (`@rizom/site-docs`, `@rizom/site-rizom`, `@rizom/site-rizom-ai`, `@rizom/site-rizom-foundation`, `@rizom/site-rizom-work`) are now **AGPL-3.0-only**. Site packages built against the Apache-licensed interfaces are not considered derivative works of the runtime and may be licensed however their authors choose. Versions published before this release remain available under Apache-2.0.

## 0.2.0-alpha.230

## 0.2.0-alpha.229

## 0.2.0-alpha.228

## 0.2.0-alpha.227

## 0.2.0-alpha.226

## 0.2.0-alpha.225

## 0.2.0-alpha.224

## 0.2.0-alpha.223

## 0.2.0-alpha.222

## 0.2.0-alpha.221

## 0.2.0-alpha.220

## 0.2.0-alpha.219

## 0.2.0-alpha.218

## 0.2.0-alpha.217

## 0.2.0-alpha.216

## 0.2.0-alpha.215

## 0.2.0-alpha.214

## 0.2.0-alpha.213

## 0.2.0-alpha.212

## 0.2.0-alpha.211

## 0.2.0-alpha.210

## 0.2.0-alpha.209

## 0.2.0-alpha.208

## 0.2.0-alpha.207

## 0.2.0-alpha.206

## 0.2.0-alpha.205

## 0.2.0-alpha.204

## 0.2.0-alpha.203

## 0.2.0-alpha.202

## 0.2.0-alpha.201

## 0.2.0-alpha.200

## 0.2.0-alpha.199

## 0.2.0-alpha.198

## 0.2.0-alpha.197

## 0.2.0-alpha.196

## 0.2.0-alpha.195

## 0.2.0-alpha.194

## 0.2.0-alpha.193

## 0.2.0-alpha.192

## 0.2.0-alpha.191

## 0.2.0-alpha.190

## 0.2.0-alpha.189

## 0.2.0-alpha.188

## 0.2.0-alpha.187

## 0.2.0-alpha.186

## 0.2.0-alpha.185

## 0.2.0-alpha.184

## 0.2.0-alpha.183

## 0.2.0-alpha.182

## 0.2.0-alpha.181

## 0.2.0-alpha.180

## 0.2.0-alpha.179

## 0.2.0-alpha.178

## 0.2.0-alpha.177

## 0.2.0-alpha.176

## 0.2.0-alpha.175

## 0.2.0-alpha.174

## 0.2.0-alpha.173

## 0.2.0-alpha.172

## 0.2.0-alpha.171

## 0.2.0-alpha.170

## 0.2.0-alpha.169

## 0.2.0-alpha.168

## 0.2.0-alpha.167

## 0.2.0-alpha.166

## 0.2.0-alpha.165

## 0.2.0-alpha.164

## 0.2.0-alpha.163

## 0.2.0-alpha.162

## 0.2.0-alpha.161

## 0.2.0-alpha.160

### Patch Changes

- [`7a1d3a0`](https://github.com/rizom-ai/brains/commit/7a1d3a0417afba050565948dc3f1e7aadc4eff89) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Schema-first site sections: new `@rizom/site-sections` package authors a content
  section from a single zod schema (`defineSection` ties the component props to
  `z.infer<schema>`; `sectionGroup` bundles a namespace). The brain derives the
  CMS fields and the markdown formatter from the same schema by introspection, so
  there is no hand-written field DSL to keep in sync. `@rizom/site` carries the
  opaque `SiteSectionGroup` contract and `SiteDefinition.sections`;
  `createRizomSite` gains `sections` and `entityDisplay` options, `themeProfile`
  becomes optional (omit it to ship no profile canvas and no
  `data-theme-profile`), and `RizomFrame` gains a `canvas` prop to drop the dead
  canvas mount on profile-less sites.

## 0.2.0-alpha.159

## 0.2.0-alpha.158

## 0.2.0-alpha.157

## 0.2.0-alpha.156

## 0.2.0-alpha.155

## 0.2.0-alpha.154

## 0.2.0-alpha.153

## 0.2.0-alpha.152

## 0.2.0-alpha.151

## 0.2.0-alpha.150

## 0.2.0-alpha.149

## 0.2.0-alpha.148

## 0.2.0-alpha.147

## 0.2.0-alpha.146

## 0.2.0-alpha.145

## 0.2.0-alpha.144

## 0.2.0-alpha.143

## 0.2.0-alpha.142

### Minor Changes

- [`e789ec6`](https://github.com/rizom-ai/brains/commit/e789ec67cd3edc20ff1cf4ac9a7de08de0f415a5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the standalone `@rizom/site` authoring SDK and route the Rizom site packages through it for public route, content, layout, and site definition types.
