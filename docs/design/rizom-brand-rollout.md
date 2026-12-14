# Rizom brand / Local implementation review

## Current direction

Start with the [18-page brand book](rizom-brand-book.pdf) or the [illustrated manuscript](rizom-brand-book.md). Edition 01 is recorded in `rizom-content/BRAND.md` and its [mirror](../brand.md). Update the canonical file first. The six plates show local builds and a Studio fixture, not a deployed release. The structured Brain style guide is a separate content change awaiting approval.

**Independent by nature. Connected by choice.** The local homepage follows a handover from a departing colleague’s notes to a team decision and a question for another Brain. The published homepage is the baseline, not the current local draft.

Open the [four-tab identity study](rizom-independent-by-nature.html) directly from disk. Direction shows the wordmark and ten pictograms. Platform retains the earlier fictional festival study in a three-step scroll diagram. Follow a source to Studio to inspect or edit a fictional note, or open the Foundation essay to compare the private notes and shared summary. The demo resets on reload and sends nothing to a Brain. The [master-asset review](rizom-brand-system.html) also shows the pictograms in two inks or one.

The actual test homepage retains all nine chapters and eight stages. Its editable copy lives in the local test brain, not the mock or the site templates. The Studio and Foundation tabs remain studies. The implementation below is in the actual Rizom theme, Studio components and site packages, not those tabs.

The earlier full-width homepage, rewritten hero, and geometric assembly/parallax replacement have been removed from the application. Their runtime, stylesheet, and motion-specific tests are removed too; there is no parallel or dormant homepage implementation.

## Homepage review

**Friday is their last day. What leaves with them?** The departing colleague is an illustrative situation, not a claim about Rizom’s staff. The visitor can use the resulting questions in a real handover, even without running a Brain.

We supplied passages from [Common Sense](https://rizom.ai/common-sense) and [A Colleague Without Context](https://yeehaa.io/essays/a-colleague-without-context) to the Team Brain over MCP and asked for two short handover questions. [Rizom’s writing page](https://rizom.ai/writing) points to the essay on the author’s own Brain.

**Monday, 9 am.** The new colleague wants to know why the team pays more. We gave the Team Brain the edited fictional handover and asked for an answer and a question that distinguished Saturday replies from an unattended inbox. In a separate conversation we gave the Board Brain that question and two fictional service notices, but not the note. It played the supplier. We carried the two replies back to the Team Brain to compare against the original decision. The quotes are verbatim; the next steps in red are editorial summaries. The reader can see why one change would reopen the decision and the other would not.

This is a controlled exercise, **not** a verified customer handover, independent retrieval, an automated peer call or a test of access controls. No private records were supplied. The self-hosting and licensing material belongs in the ownership chapter, where it can be checked against the [published Foundation page](https://rizom.ai/foundation) and [software licenses](https://github.com/rizom-ai/brains).

- **Opening:** the open joint frames the two halves of the headline. “See how it works” starts at `#why`, where a private doubt in a personal note prompts the handover. The eight reading stages do not require a pinned illustration.
- **`#answers`:** two marked passages gather into one draft. Expand either source to check the original.
- **`#capabilities`:** compare a vague draft with the colleague’s explanation of why Saturday support matters, then see how the same edit looks in Markdown. The three images are cropped captures of the built Studio editor using the repository’s visual fixture server, not a restyled mock or a live session. The supplier, draft and manual edits are illustrative. We typed the revision in the editor and used its M↓ switch; we did not save to an account. The editor gets the full reading space on phones. Native radios switch images inline without JavaScript at every width.
- **`#run`:** Friday’s highlighted reason becomes a team answer on Monday. The new colleague then asks whether the old reason still holds.
- **`#collective`:** compare two alternative replies to the same question. Both point back along the same route; these are alternatives, not successive service updates. Inspecting what stayed private disconnects the route and closes both boundaries. Exploring the example makes no requests to either Brain.
- **`#arc`:** “Neither Brain had the whole answer.” The editable introduction brings the two pieces of knowledge together. Separate current peer calls from the [Foundation’s research goals](https://rizom.ai/common-sense#goals). The ownership chapter links to [why a foundation holds the code](https://rizom.ai/foundation#why).
- **`#yours` and `#quickstart`:** the handover worksheet is both a preview and a Markdown download generated from the same editable prompts. No installation or account is required. The team option explains how to save just the agreed answers in Studio and ask “What would make us reconsider?” in Chat. This assumes a team Brain with Studio and Chat enabled. Teams can open the [team guide](https://docs.rizom.ai/guides/team); operators have the [setup guide](https://docs.rizom.ai/docs/getting-started) and terminal commands on demand.

`brain:capture` has two source `excerpts`. `brain:ask` accepts up to three `views` with a label, caption and `![alt](entity://image/<id>)` reference. Keep the captures the same size (920 × 840 WebP). The three local image entities `studio-handover-draft`, `studio-handover-write` and `studio-handover-markdown` belong with the authored copy, not the shared theme or site package. Before any approved content transfer, check both the images and the copy.

`brain:connect` uses up to four excerpts in order: question, one or two alternative replies, description of what stayed private. The `sender`, `recipient` and short reply `signal` labels travel with the content. Each excerpt can cite one published HTTPS source in `links`. The reply’s `illustration` selects an unattended inbox (`inbox`), a person replying (`staff`), or the unmodified Brain (`none`). It never depends on matching the English text. All text is public even when collapsed. Never put confidential records in these fields. `brain:quickstart` accepts one optional entry in `worksheets` with a title, prompts, a `formatLabel` for inspecting the Markdown and a download label. Shipping the code does not copy the local content into another brain.

## Beyond the homepage

- **Studio:** the configured theme supplies optional mark, selection, panel and heading roles to the built StyleX components. Generic Studio retains the Brain initial and existing styles. The contact sheet and homepage images use the actual built editor with a fictional note on the local fixture server. This does not verify an authenticated production session.
- **Foundation:** the six-stage drawing follows members, their writing and a shared foundation. The empty centre returns at governance. The drawing then scrolls away with the explanation, leaving full reading width for the board and follow links. `/common-sense` uses the body face for long reading.
- **Writing:** the index shows provenance and dates, with native filters for categories that have entries. Check that essays lead back to Writing and that members’ work still links to the original publication.
- **Documentation:** [docs.rizom.ai](https://docs.rizom.ai/) is a separate Brain on `@rizom/site-docs`. Its site title leads to the interactive introduction, Docs opens [the handbook index](https://docs.rizom.ai/docs) and Guides opens [the guides](https://docs.rizom.ai/guides). The opening sheet, active rail, code scrolling and header clearance live in `sites/docs`, not `sites/rizom-ai`. The source-only docs package ships a copy of the favicon, checked against the shared master.
- **Rizom Work:** the seven-stage drawing starts with two people carrying the load. The local Work test app needs `notifications` for its existing contact plugin. Its isolated test profile names Rizom Work instead of the seed’s “Unknown”. Open the form via “Talk to us”; do not submit it for a visual check. No message delivery has been tested.

## What is kept, and why

| Change                                                                              | Purpose                                                                                                                                   |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Shared carbon/chalk/vermilion/acid palette, type system, SVG wordmarks, and favicon | Make Rizom recognisable across its sites and products through one source of brand primitives.                                             |
| Nine-section story with eight reading stages                                        | Preserve the relationship between the message and the animation, rather than substitute decorative movement for narrative.                |
| Open-joint frame, source icons and selective pulses                                 | Keep track of the same Brain, highlight the two files behind the answer, and show one connection receiving a question.                    |
| Full-contrast chapter text                                                          | Keep non-current and off-screen chapters readable. Reading position still controls the figure and thread, not text opacity.               |
| Keyboard-focusable code scroller                                                    | Let keyboard users reach and scroll overflowing setup commands.                                                                           |
| Proper terms/descriptions in the docs statistics list                               | Fix invalid definition-list semantics without changing its visible information.                                                           |
| Visible mobile navigation and clear focus states                                    | Make the site's destinations reachable without relying on the footer.                                                                     |
| Setup variable corrected to `OPENAI_API_KEY`                                        | The currently shipped runtime cannot boot with the old `AI_API_KEY` instruction. This is a factual correction, not a positioning rewrite. |

The generic default theme, deployed sites and deployed configurations remain unchanged. The only app configuration change is the local Work test dependency above. The brand kit is bundled into the existing Rizom site/theme at build time; no competing theme or published private-package dependency is introduced.

## Published baseline and content control

The baseline was fetched from **`https://rizom.ai/`**, not inferred from an old local seed or the current content repository. The draft repository and published page differ—for example, the live quick start has one setup-guide option, not an extra hosted-Brain offer.

For the initial local reset, before the festival study:

- All nine chapter renderings, including link labels and targets, were checked against the captured live HTML before the local updates were applied.
- The baseline drawing's SVG and generated stage CSS matched the published versions before the pictogram changes.
- Only local `brain:hero` and `brain:quickstart` needed content changes. The remaining seven chapters already matched the published copy.
- Local records were backed up before writes. Updates went through the running app's normal pending-confirmation and content-hash flow.
- The sole intentional visible copy difference at reset was the provider-variable correction above.

For study 02, all nine local sections were backed up again, checked against their schemas and updated through the running test app. No canonical content repository or deployed content was written.

The original test app also had three incompatible Foundation records. They were backed up and repaired from the site's current authored starting copy during setup. This is not a Foundation editorial redesign; any comparison of that page's content needs its own published baseline.

## Running the local test site

From `packages/brain-cli`, use the canonical boot path:

```sh
sh scripts/start-test-app.sh rizom-ai
```

Supply `OPENAI_API_KEY` through the normal secret-manager environment. This review resolves only the authorised OpenAI secret from the existing Bitwarden setup, passes it to the local process in memory, and never prints it or writes it into a tracked file. Neither instance's `.env` was edited. A temporary local-development MCP token authorizes the loopback command surface.

Request a rebuild **on the running app**:

```sh
brain build-site --environment preview --remote http://localhost:8080/mcp
```

Supply the local operator token through `BRAIN_REMOTE_TOKEN`, not a literal command-line value. The remote transport exposes `build-site`; `build` is the local CLI alias.

Review at **`http://preview.localhost:8080/`**, served from the app-managed `dist/site-preview` output. This is a local test brain, not deployed preview or production. Its local production output is not promoted. The test content remote keeps external agents withheld.

For docs, start `sh scripts/start-test-app.sh docs-site` from the same directory and request a preview build on that running Brain. Run the two apps sequentially when they share port 8080. The docs test recipe contains a subset of the public documents and guides. Check `/`, `/docs`, `/docs/getting-started`, `/guides` and `/guides/team` on **that preview**. On the separate `rizom-ai` preview check the absolute links, including those in the saved `layout:copy` and `brain:quickstart` records. A site package’s new defaults do not replace the Brain’s saved words.

## Verification

- Site, theme, brand-kit, docs, and sibling Rizom Work unit tests; targeted typechecks, lint, package builds, formatting, and docs checks.
- Published-copy and link comparison for the initial reset; schema round trips and all eight scroll stages for the revised story.
- Running-app checks of the original stage progression, thread navigation, source/drawing timing, phone behaviour, and reduced-motion support under the new theme.
- Light/dark checks of the homepage, docs, Foundation, writing, and existing Studio climates.
- Keyboard-opened excerpts, changing captions, active rail links and column separation across 13 viewport sizes (320–2560px). Direct links to the answer, sharing and setup on desktop and phone; automated accessibility checks with each example expanded.

Public Ask is separately admission-gated in this local configuration: `/ask` on the preview host returns `503 Guest access unavailable`. No guest question or peer call was sent, and admission is not weakened for a visual review. This is **not** evidence of a working guest-chat flow.

## Release preparation / Edition 01

- **Fonts.** Five Latin WOFF2 faces and their OFL notices travel in the configured [brand kit](../../shared/brand-rizom/README.md). Studio and Dashboard omit their default external font links when the theme declares `--font-source: embedded`. Other themes keep their existing defaults. Confirm the target’s font policy permits data URLs; do not relax a host policy just to match a proof.
- **Layout.** On Work, the fallback headline briefly occupied four lines instead of two. Using Arial or Liberation Sans before the system fallback reduced the largest observed layout shift over four 1360px Chrome runs from 0.139 to 0.013. The standalone Docs Brain passed 30 browser checks (five routes at six viewport sizes, 320–1920px), including the active navigation, theme switch and keyboard-operated diagram. These are local lab observations, not field measurements.
- **Delivery.** The homepage ships inline artwork, not a second hidden drawing. Check the generated main and story stylesheets after each rebuild. Embedded fonts avoid another host but increase the render-blocking stylesheet. Verify real compression, caching and cold loads on a phone before launch.
- **Sharing.** The [SVG master](../../shared/brand-rizom/assets/social-card.svg) and [PNG export](../../shared/brand-rizom/assets/social-card.png) carry the full line. The local Brain’s `site-info.ogImageId` is `rizom-independent`. The Open Graph and Twitter image tags resolved to the same byte-verified PNG. Check the final absolute URL and crawler rendering on the approved host. Do not put the rizom.ai address on a Work card.
- **Content gate.** Nine active `brain` sections, the primary navigation and Docs utility in `layout:copy`, the three Studio images, the social PNG, two site-info fields (`description`, `ogImageId`) and the structured style guide are proposed separately from the code. Review the target versions, skip links already updated on the target, load images before references, preserve unrelated settings and leave the unused `close` section alone. Code alone does not ship the story.
- **Launch gate.** Ask a new reader to complete the book’s four tasks. Verify a real onboarding path before promising a hosted trial. Review the wordmark for distinctiveness and trademarks. Test guest access only under approved policy and verify Work notification delivery separately. Obtain permission for content transfer, deployed preview and production independently.

## Gate for further changes

Before changing copy, structure, or interaction, state:

1. **Problem:** what the current experience fails to explain or let someone do.
2. **Intervention:** the smallest coherent change that addresses it; a larger redesign is valid when the problem warrants it.
3. **Evidence:** how we will compare it with this baseline and judge improvement.

Review that change separately from the identity. Independently dressed Paperstage content remains outside this rollout.
