# Plan: Stage — presentations in layers

## Status

Proposed 2026-12-04. Nothing built.

## Goal

A presentation tool anyone can use without an account: paste markdown, get a stage with a link to present or send. A brain is the backend: every stage is a `stage` entity in it, and a brain owner's stages are written from their own notes.

A stage works like a set of sliding screens rather than a stack of slides. The model is dōgugaeshi, the scene changes of the Awaji puppet theater: painted screens stand one behind the other and slide aside, lift or turn over until the scene at the back opens. A slide replaces the one before it; a stage keeps what is on it and moves its parts.

What a stage does that slides cannot:

1. **Keep.** A screen stays on stage, folded to the side, while the next ones come in. The problem stays visible while the answers arrive.
2. **Go deeper on demand.** A screen holds detail screens behind it. They open only when asked for and close again, so one stage serves three minutes or thirty, and a reader on their own opens what they need.
3. **Contrast.** A screen turns over to show the other side, and a kept screen can be pulled back in front to compare.
4. **Answer** (later phase). A question nobody prepared for brings in a new screen written from the brain's own notes.

A screen states its role in the argument, not an animation. The renderer chooses the motion from the role, so the motion carries meaning, and a writer, human or brain, only has to know the argument.

## Non-goals

- Replacing `decks`. Decks stay as they are; a stage is a second presentation type. Converting a deck into a stage is a phase of this plan, not a migration.
- A visual editor. The markdown is the source; Studio and the try-it page edit it as text.
- Free-form canvases, zooming and arbitrary positioning (Prezi, Miro). A stage has depth and order, not coordinates.
- Video, audio and embedded sites.
- Accounts, teams and billing on the try-it page. Keeping a stage beyond its expiry means moving to a brain of one's own.

## What exists today (fact-check)

- `entities/decks` (`@brains/decks`) defines one entity type, `deck`: frontmatter (`title`, `slug`, `description`, `author`, `status`, `publishedAt`, `event`, cover and social images) and a body split into slides by `---` lines (`lib/slides.ts`, `lib/deck-markdown.ts`). It has generation from a prompt, a carousel and social-card attachments, ATProto projection, site templates for list and detail, and evals.
- Its detail template renders through `PresentationLayout` in `packages/ui/src/PresentationLayout.tsx`: reveal.js 5.1.0 from jsDelivr, full screen, one `<section>` per slide.
- Slide options are HTML comments, `<!-- .slide: key="value" bare -->`, parsed by `parseSlideDirectives` in `packages/ui/src/presentation-utils.ts`; `<!-- .break -->` splits columns. Comments keep the markdown readable in any editor and invisible when rendered as plain markdown.
- Entity packages are declarative (`defineEntity`, `defineEntityPackage`). The public authoring API (`@rizom/brain/entities`, `docs/public-release/AUTHORING_API_0.2.md`) lets an outside package declare entity types, data sources and templates whose `renderers.web` is a React component the site builder mounts. Whether a public template can take over the full screen, as the internal deck layout does, is not established.
- `@brains/forms` (`shared/forms`, merged in #857) runs a brain site's public forms: admission with tokens, per-network limits and a honeypot, bounded bodies, request-time rendering, a thanks page, owner notification. It stores nothing itself: a submission becomes an entity of its target's type, stored by the package that implements `FormTarget` for that type. `@brains/contact` and `@brains/quiz` are targets. Fields include `longText` with a `maxLength`.
- The canonical Rizom pitch is markdown: `rizom-pitch-deck.md` in rizom-content, the rizom.ai brain's content repository. The funder decks are adaptations of it.

## Decisions

### Two packages: the format, and the intake

- **`stage`, an entity package** (`@brains/stage`): the type, its markdown, its templates and the renderer. Written against the public authoring API only, so the format and renderer can be released outside this monorepo. A capability it needs that is internal only (full-screen layout) is recorded as a gap in the authoring API plan, not worked around with an internal import.
- **The try-it intake**, a service package in this monorepo: a `FormTarget` for `stage` on `@brains/forms`, so public input gets the engine's admission, limits and bounds instead of new ones. This package depends on internal code and stays in the monorepo.

### The markdown

The body reads as an ordinary outline. Anyone opening the file sees a document; the stage is how it is shown.

```markdown
---
title: How a brain works
status: draft
---

# How a brain works

What you know, as plain files, working for you.

## Your knowledge, as files you own

<!-- .screen: role="context" -->

Notes, essays and decisions in markdown, on your own server.

## A brain reads them

It answers, publishes and represents you, in your own voice.

### What runs underneath

MCP for your own agents, A2A for other brains, any model, including local ones.

## Rented, or owned

<!-- .screen: role="counter" -->

A platform keeps your knowledge, and you rent access to it.

<!-- .back -->

Your files stay yours. Move them, read them, run them anywhere.
```

The rules:

| Markdown                     | Meaning                                                                                                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Body before the first `##`   | The front curtain: title and opening line.                                                                                                                                                                                                        |
| `##` heading                 | A screen on the main path, in front-to-back order: the first is what the audience sees first.                                                                                                                                                     |
| `###` heading under a screen | A detail screen behind it, off the main path. Opened on request, closed back to its parent.                                                                                                                                                       |
| `role="claim"`               | The default. The screen opens to reveal the next one and leaves.                                                                                                                                                                                  |
| `role="context"`             | The screen stays on stage, folded at the edge, after it opens. It can be pulled back in front.                                                                                                                                                    |
| `role="counter"`             | The screen turns over. `<!-- .back -->` separates its front from its back.                                                                                                                                                                        |
| `move="…"`                   | Optional override of the motion a role implies: `open` (parts from the middle), `slide-left`, `slide-right`, `lift`, `turn`.                                                                                                                      |
| `id="…"`                     | The screen's name. Without it, a screen is named after its heading (`#a-brain-reads-them`), the name the address uses. A stated id survives a changed heading.                                                                                    |
| `<!-- .recall: name -->`     | At this point in the path, the named screen returns to the front with its own content, and leaves again on the next step. A screen is written once and brought back as often as needed. A name that matches no screen is skipped, never an error. |
| `> note:` blockquote         | Speaker notes, never shown on stage or in reading mode.                                                                                                                                                                                           |
| Anything else                | Ignored by the renderer, never an error, so a hand-written file always shows. Directives use the existing `<!-- .slide: … -->` parser's form.                                                                                                     |

Frontmatter mirrors the deck's (`title`, `slug`, `description`, `author`, `status`, `publishedAt`, `event`, `coverImageId`, `ogImageId`).

### The renderer

- Plain DOM, CSS 3D transforms and a small script; no reveal.js, no framework at runtime.
- **Presenting mode**: → and space advance, ← goes back, ↓ opens the current screen's detail, ↑ or Esc closes it, number keys jump along the main path; a click on a kept screen pulls it forward. Touch: swipe left and right, swipe up for detail.
- **Reading mode**, the default for a shared link: the same stage paced by the reader, with visible controls for detail screens and turned sides, and every role readable without knowing a key.
- The address carries the current screen (`#a-brain-reads-them`), so a link opens the stage where it was shared.
- `prefers-reduced-motion`: every motion becomes a short cross-fade.
- Print and PDF render the outline flat: one page per screen, detail screens after their parent, back sides after their front, notes left out.
- Colors and type come from the site's theme variables, as the deck layout's do.

### The try-it page

1. A visitor pastes markdown into a form on the site (a `longText` field; works without JavaScript). The page shows the format's rules and an example to start from.
2. The submission passes the forms engine's admission and limits, then the stage parser. A file that does not parse is refused with the line and the reason, and the text stays in the form. A `recall` that names no screen is not a refusal: the page lists it with its line, and the stage skips it.
3. It becomes a `stage` entity, kept off every list on the site, with an unguessable id.
4. The visitor gets the stage's link, opens it in presenting or reading mode, and can send it.
5. The stage expires after a fixed period unless it is claimed. An expired link says it expired.
6. Claiming is leaving an email address. The claimed stage stays and can be edited; from there the visitor can ask for a brain of their own, where stages are written from their own notes.

### Generation

`system_generate` for a stage writes the markdown from a prompt, with the same voice and style guide as decks. It is given the format's rules and the roles, and its output is validated by the same parser the renderer uses. In a brain, a prompt can name notes to draw on, so a stage is written from the owner's own material.

## Phases

Each phase ends with something a person can open and use.

1. **Prototype, outside the brain.** One HTML page that renders a stage from markdown: the parser, the roles and their motions, detail screens, back sides, recall, presenting and reading mode, keyboard and touch. Two contents:
   - **Showcase: "How a brain works."** Written for the form, using all four strengths: knowledge as files stays at the back, the brain, team and network layers slide over it, a counter screen turns from rented to owned, and each layer has a technical detail screen.
   - **Yardstick: the Rizom pitch** from `rizom-pitch-deck.md`, as a stage, next to the same text as a rendered deck. The owner presents both. If the stage does not make the argument clearer, the plan stops here.
2. **The entity.** The `stage` package: schema, markdown adapter, list and detail templates, site routes, the Phase 1 renderer in the detail template. Runs in the `publishing` test app; a stage written in the vault shows on the preview site. Settles the full-screen question for public templates.
3. **Try it.** The intake package: the `FormTarget`, the unlisted link, expiry and claiming. A visitor without an account pastes markdown on the running test app's site and gets a working link.
4. **Writing and generating.** Generation from a prompt and from the brain's notes, evals for it, Studio list columns, the social card. Conversion of an existing deck into a stage as a create route, splitting at `##`.
5. **Answer on stage.** A signed-in presenter types a question during the presentation; the brain searches its notes and writes one detail screen behind the current screen, for this showing only. Needs the presenter's session, a cost bound per showing, and the public-ask rules for what may appear on a public stage.

## Open questions

1. **Name.** "Stage" is the working name for the type and packages. The product name is the owner's choice.
2. **Ownership and repository.** Whether the `stage` package lives here or in its own repository, and who holds its copyright, is the owner's decision. The intake package stays here because it runs on the forms engine.
3. **Expiry and limits.** How long an unclaimed stage lives, and how large a pasted stage may be.
4. **Unlisted entities.** Whether a brain can already serve an entity at its link while keeping it off lists, sitemaps and search, or whether `stage` needs that as a rule of its own. Settled in Phase 3.
5. **The thanks page.** The forms engine's thanks page shows the owner's copy and, for quizzes, results. Showing the new stage's link there may need a change in the engine. Settled in Phase 3.
6. **Kept screens at phone width.** A folded screen at the edge needs room; on a phone kept screens may collapse into a tab bar. Decided in Phase 1, from the prototype.
7. **Presenter view.** Phase 1 has the two modes. A separate presenter window with notes and the path ahead is likely needed by Phase 4.

## Verification

- Phase 1: both contents render at desktop and phone width, in light and dark, with reduced motion on; every role plays forward and back without losing state; reading mode works without a keyboard.
- Phase 2: parser and adapter unit tests (round trip, unknown directives ignored, detail screens attached to their parent, back sides split at `<!-- .back -->`, names from headings and from `id`, a `recall` returning the named screen and skipping an unknown name); a stage created over MCP on the running test app shows on the preview site after a rebuild.
- Phase 3: the intake's tests on the forms engine's harness (admission, a refused parse keeping the text, expiry, claiming); a visitor's paste on the running test app produces a link that opens and stays off every list.
- Phase 4: generation evals in the package, like the deck's.
- Phase 5: the cost bound and visibility rules have their own tests before any public showing.
