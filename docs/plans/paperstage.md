# Plan: Paperstage — presentations in layers

## Status

Proposed 2026-12-04. Phase 1 prototype in `prototypes/paperstage/` (run `bun prototypes/paperstage/serve.js`). Phase 2 built on the owner's go-ahead before the yardstick: `@brains/paperstage` in `entities/paperstage`, the add-on capability `paperstage` (in no bundle; a brain adds it), added in the `publishing` test app. Phase 3 built: `@brains/paperstage-intake` in `plugins/paperstage-intake`, the add-on capability `paperstage-intake`, on provisional defaults the owner may change (see the try-it page). Phases 4 and 5 built (see Generation and Answering on stage); the layer model replaced whole-screen motion after two rounds with the owner (see Layers). **Phase 6, the Rizom theatre** (see that section): the owner judged the earlier look off-brand and not yet a theatre, and approved a new direction on 2026-12-05. Its prototype is built (`?src=showcase.md`, now on `stage: rizom`, telling the brand's roots, trunks and constellations) and the owner judged it "perfect" on 2026-12-05, and it is ported into the brain (`@brains/paperstage-format`, the data source, generation; changeset `paperstage-rizom-stage`). Stages are open since 2026-12-06: `rizom` is defined by `@rizom/theme-rizom-ai` and is its default (see Stages from outside). The yardstick (the pitch presented as a paperstage and as a deck) was dropped by the owner on 2026-12-06: Phases 2 to 6 were built on the owner's go-ahead, so it gates nothing. A colleague taking over starts at Handover, at the end. The format itself (parser, frontmatter, outline page and script) moved to `@brains/paperstage-format` in `shared/paperstage-format`, since a plugin may not import an entity package; both packages import it.

## Goal

A presentation tool anyone can use without an account: paste markdown, get a paperstage with a link to present or send. A brain is the backend: every paperstage is a `paperstage` entity in it, and a brain owner's paperstages are written from their own notes.

A paperstage works like a set of sliding screens rather than a stack of slides. The model is dōgugaeshi, the scene changes of the Awaji puppet theater: painted screens stand one behind the other and slide aside, lift or turn over until the scene at the back opens. A slide replaces the one before it; a paperstage keeps what is on it and moves its parts.

The name: a paperstage is a story folded in layers, the whole presentation; its parts are screens. It was called fusuma until 2026-12-06, after the painted sliding screens (襖) that dōgugaeshi slides (see open question 1).

What a paperstage does that slides cannot:

1. **Keep.** A screen stays on stage, folded to the side, while the next ones come in. The problem stays visible while the answers arrive.
2. **Go deeper on demand.** A screen holds detail screens behind it. They open only when asked for and close again, so one paperstage serves three minutes or thirty, and a reader on their own opens what they need.
3. **Contrast.** A screen turns over to show the other side, and a kept screen can be pulled back in front to compare.
4. **Answer** (later phase). A question nobody prepared for brings in a new screen written from the brain's own notes.

A screen states its role in the argument, not an animation. The renderer chooses the motion from the role, so the motion carries meaning, and a writer, human or brain, only has to know the argument.

Inside a screen, a paperstage can also be played like cut-out animation in the manner of Terry Gilliam: paper figures drop in, hinge open, stomp and get squashed. These parts, called actors, carry motion the writer chooses from a fixed set of moves. Roles still decide how whole screens move; actors only move what is on a screen.

## Non-goals

- Replacing `decks`. Decks stay as they are; a paperstage is a second presentation type. Converting a deck into a paperstage is a phase of this plan, not a migration.
- A visual editor. The markdown is the source; Studio and the try-it page edit it as text.
- Free-form canvases, zooming and arbitrary positioning (Prezi, Miro). A paperstage has depth, order and named anchors, not coordinates.
- Video, audio and embedded sites.
- Accounts, teams and billing on the try-it page. Keeping a paperstage beyond its expiry means moving to a brain of one's own.

## What exists today (fact-check)

- `entities/decks` (`@brains/decks`) defines one entity type, `deck`: frontmatter (`title`, `slug`, `description`, `author`, `status`, `publishedAt`, `event`, cover and social images) and a body split into slides by `---` lines (`lib/slides.ts`, `lib/deck-markdown.ts`). It has generation from a prompt, a carousel and social-card attachments, ATProto projection, site templates for list and detail, and evals.
- Its detail template renders through `PresentationLayout` in `packages/ui/src/PresentationLayout.tsx`: reveal.js 5.1.0 from jsDelivr, full screen, one `<section>` per slide.
- Slide options are HTML comments, `<!-- .slide: key="value" bare -->`, parsed by `parseSlideDirectives` in `packages/ui/src/presentation-utils.ts`; `<!-- .break -->` splits columns. Comments keep the markdown readable in any editor and invisible when rendered as plain markdown.
- Entity packages are declarative (`defineEntity`, `defineEntityPackage`). The public authoring API (`@rizom/brain/entities`, `docs/public-release/AUTHORING_API_0.2.md`) lets an outside package declare entity types, data sources and templates whose `renderers.web` is a React component the site builder mounts. Whether a public template can take over the full screen, as the internal deck layout does, is not established.
- `@brains/forms` (`shared/forms`, merged in #857) runs a brain site's public forms: admission with tokens, per-network limits and a honeypot, bounded bodies, request-time rendering, a thanks page, owner notification. It stores nothing itself: a submission becomes an entity of its target's type, stored by the package that implements `FormTarget` for that type. `@brains/contact` and `@brains/quiz` are targets. Fields include `longText` with a `maxLength`.
- The canonical Rizom pitch is markdown: `rizom-pitch-deck.md` in rizom-content, the rizom.ai brain's content repository. The funder decks are adaptations of it.

## Decisions

### Two packages: the format, and the intake

- **`paperstage`, an entity package** (`@brains/paperstage`): the type, its markdown, its templates and the renderer. Since Phase 3 the format and renderer are `@brains/paperstage-format` (`shared/`), which the entity package and the intake both import; releasing outside this monorepo then means releasing the two together. Written against the public authoring API only, so the format and renderer can be released outside this monorepo. A capability it needs that is internal only (full-screen layout) is recorded as a gap in the authoring API plan, not worked around with an internal import.
- **The try-it intake**, a service package in this monorepo: a `FormTarget` for `paperstage` on `@brains/forms`, so public input gets the engine's admission, limits and bounds instead of new ones. This package depends on internal code and stays in the monorepo.

### The markdown

The body reads as an ordinary outline. Anyone opening the file sees a document; the paperstage is how it is shown.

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
| `role="context"`             | Every layer of the screen is kept: it stays on stage when the screen moves on, until removed or cleared.                                                                                                                                          |
| `role="counter"`             | The screen turns over. `<!-- .back -->` separates its front from its back.                                                                                                                                                                        |
| `move="…"`                   | Kept for files written before layers; `stay` and `fold` keep the screen's layers like `context`, the others are read past.                                                                                                                        |
| `id="…"`                     | The screen's name. Without it, a screen is named after its heading (`#a-brain-reads-them`), the name the address uses. A stated id survives a changed heading.                                                                                    |
| `<!-- .recall: name -->`     | At this point in the path, the named screen returns to the front with its own content, and leaves again on the next step. A screen is written once and brought back as often as needed. A name that matches no screen is skipped, never an error. |
| `keep` on a layer            | `<!-- .place: left keep -->` or `<!-- .actor: … keep -->`: this layer stays on stage when its screen moves on.                                                                                                                                    |
| `clear`                      | On arrival, every kept layer from earlier screens comes off.                                                                                                                                                                                      |
| `heading="…"`                | Where the screen's heading sits: a named anchor, or `hidden`.                                                                                                                                                                                     |
| `> note:` blockquote         | Speaker notes, never shown on stage or in reading mode.                                                                                                                                                                                           |
| Anything else                | Ignored by the renderer, never an error, so a hand-written file always shows. Directives use the existing `<!-- .slide: … -->` parser's form.                                                                                                     |

### Anchors, actors and beats

Screens are transparent; only their parts are filled. What stays on stage behind shows through the empty areas, as the open areas of painted screens do in dōgugaeshi.

```markdown
## Rented, or owned

<!-- .screen: role="counter" heading="top-left" -->

<!-- .place: top-left -->

A platform keeps your knowledge, and you rent access to it.

<!-- .actor: src="vault.svg" place="bottom" size="l" leave="1" exit="squash" -->
<!-- .actor: src="foot.svg" place="bottom" size="l" enter="stomp" beat="1" leave="2" -->
```

| Markdown                   | Meaning                                                                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<!-- .place: right -->`   | The text after it, up to the next directive, sits at a named anchor. Text before any `.place` sits at `center`.                                          |
| Anchors                    | `top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom`, `bottom-right`. No coordinates.                                      |
| `<!-- .actor: src="…" -->` | A cut-out: an image with a transparent background, at an anchor. `alt` describes it.                                                                     |
| `size="…"`                 | `xs`, `s`, `m`, `l`, `xl`, `full`, as a share of the stage's width (or the parent's, for a child actor).                                                 |
| `id` and `on="…"`          | An actor `on` another sits inside it, anchored to its box and moving with it: a lid on a head. Artwork drawn at the same width lines up without numbers. |
| `beat="n"`                 | The part comes in on the nth press of → on this screen. Beat 0 is the screen's arrival. Works on `.place` and `.actor`.                                  |
| `enter="…"`                | How the part comes in: `drop`, `pop`, `slide-left`, `slide-right`, `rise`, `hinge`, `stomp`, `wobble`, `grow`, `peel`, `squash`, `fade`.                 |
| `leave="n"`, `exit="…"`    | The part goes on beat n of its screen, by its own move if it names one (`exit`, else its `enter`), else sliding back to its edge.                        |
| `pivot="…"`                | The anchor of the part's own box it turns or grows around. Each move has a default: `hinge` the bottom-left, `stomp` and `squash` the bottom.            |

All moves except `fade` are stepped at about twelve frames a second, for the cut-out, stop-motion look. A screen's steps are its beats, then (for a counter) the turn, then the back's beats; a recall is one step. ← steps back through the same list.

Frontmatter mirrors the deck's (`title`, `slug`, `description`, `author`, `status`, `publishedAt`, `event`, `coverImageId`, `ogImageId`), and adds what the paperstage is dressed in:

- `stage`: `paper` (the default: warm paper lit from behind), `night` (a dark room, a dim amber lamp, pale ink) or `site` (the site's own theme colours). An unknown stage is read past.
- `backdrop`: behind the curtain's title, `ridges` (the default: hazy ridges in depth), `none`, or an `image` entity's id or a path. A pasted paperstage may choose `ridges` or `none` only.

### The renderer

- Plain DOM, CSS 3D transforms and a small script; no reveal.js, no framework at runtime.
- **The look**: one lamp-lit paper stage, with grain and a vignette; text is ink on the paper, without boxes, and the accent is a seal red. It was revised twice with the owner: screens that fade through mist, and then whole screens that slide as paper flats, both read as slides. What stayed is layers, below.
- **Server and browser** (Phase 2): the data source parses the outline; the detail template renders every screen, face and detail as a flat outline with the parts at their anchors, which is the page without JavaScript and the printed page. The script, served as `/scripts/paperstage.js` through the template's `runtimeScripts` and `staticAssets`, turns that outline into the live paperstage. The template sets `layout.fullscreen`, so the page has no site header or footer.
- Routes are the site's entity routes: `/paperstages` for the list and `/paperstages/<slug>` for each, renamed by a site's entity display settings.
- **Presenting mode**: → and space advance, ← goes back, ↓ opens the current screen's detail, ↑ or Esc closes it, number keys jump along the main path. Touch: swipe left and right, swipe up for detail.
- **Reading mode**, the default for a shared link: the same paperstage paced by the reader, with visible controls for detail screens and turned sides, and every role readable without knowing a key.
- The address carries the current screen (`#a-brain-reads-them`), so a link opens the paperstage where it was shared.
- `prefers-reduced-motion`: every motion becomes a short cross-fade.
- Print and PDF render the outline flat: one page per screen, detail screens after their parent, back sides after their front, notes left out.
- Type comes from the site's theme; colours come from the stage, and from the site's theme on the `site` stage.

### Layers

A paperstage is played as layers, as an old theatre swaps one wing, flat or border piece while the rest stands:

- **Every part is a layer**: a heading, a text block, a cut-out, the curtain's backdrop. It slides in from the edge it is anchored to (left anchors from the left, right ones from the right, `top` from above, `bottom` and `center` from below) and slides back out the same way. `from="left|right|top|bottom"` overrides the edge; a part that names a move (`drop`, `stomp`, `hinge`…) keeps it. Nothing fades.
- **Screens are cues**: arriving at a screen, its layers slide in, one after another in file order; leaving it, its layers slide out, unless they are kept.
- **Layers come off independently**: `<!-- .remove: name -->`, optionally on a beat (`beat="2"`), takes the named layer (a part's `id`) off, wherever it came from; `leave="n"` does it within the layer's own screen; `clear` takes every kept layer off.
- **Stacks**: layers at the same anchor stack, the newest in front; the ones behind are pushed back, smaller, dimmer and a little higher, as if further upstage. Removing the front layer brings the one behind forward again; removing one further back leaves the front as it is. A detail screen or a recall stands in front of everything, and the rest is pushed back by one.
- **Counters** turn their layers: the front side's layers narrow to their edge as the back side's open.
- Kept screens no longer fold aside into the wing; that, with its tab bar and pulling a screen forward, was dropped with the owner.

Phone width: anchors widen and edges tighten; actors grow in portrait.

### Images

Actors make a paperstage more than markdown: it needs its cut-outs. In a brain they are `image` entities referenced by id or path, so the files stay owned like the text. The try-it page needs uploads or a starter set of cut-outs (open question 8).

In Phase 2 an actor's `src` that is an id (letters, digits, `-`, `_`) names an `image` entity: the detail data source reads its bytes through `EntityReader.readBytes` and the page carries it as a data URL, as the deck does for its cover. Anything else is a path or web URL, used as written; any other scheme is not shown, nor is an image the reader cannot see. The site's image pipeline is not used: it prepares only images that entity content names in markdown image syntax, and a paperstage names its cut-outs in directives.

### The try-it page

1. A visitor pastes markdown into a form on the site (a `longText` field; works without JavaScript). The page shows the format's rules and an example to start from.
2. The submission passes the forms engine's admission and limits, then the paperstage parser. A file that does not parse is refused with the line and the reason, and the text stays in the form. A `recall` that names no screen is not a refusal: the page lists it with its line, and the paperstage skips it.
3. It becomes a `paperstage` entity, kept off every list on the site, with an unguessable id.
4. The visitor gets the paperstage's link, opens it in presenting or reading mode, and can send it.
5. The paperstage expires after a fixed period unless it is claimed. An expired link says it expired.
6. Claiming is leaving an email address. The claimed paperstage stays and can be edited; from there the visitor can ask for a brain of their own, where paperstages are written from their own notes.

As built in Phase 3 (`@brains/paperstage-intake`, capability `paperstage-intake`, added beside `paperstage`; claim alerts need `notifications`):

- **The form** is at `/write`, prefilled with an example. The paperstage parser refuses nothing, so the refusals are the engine's: an empty paste, or one past the limit, keeps its text in the form with the reason.
- **The record** is a `paperstage` entity written by the paste service, which runs after the paperstage package that owns the type. Its id is `paperstage-paste-<key>`, the key the SHA-256 of the form's 32-byte token. It is `restricted`: site builds read public records only, so it is in no list, page or sitemap, and it is out of public search and chat. A pasted frontmatter's `title` is kept; the rest is dropped.
- **The link**: a saved post goes straight to `/paperstage/<key>?new=1`, rendered at request time from the record, which shows the link and how to keep it. The page carries `noindex`, uses the site's stylesheet and the visitor's light or dark choice, and shows text only: actors are dropped, since a visitor cannot upload cut-outs (open question 8). Only `paperstage-paste-*` records are reachable this way, never the owner's own.
- **Expiry**: 30 days. An expired link answers 410, "This paperstage has expired"; the daily maintenance then deletes the record, after which the link says it names no paperstage and may have expired.
- **Claiming** is a second form at `/paperstage/claim` (the link, prefilled from the paperstage's page, and an email). Its record is a `paperstage-claim`, restricted, an Inbox to-do that alerts the owner, the email in the file's header and out of metadata. Storing it removes the paperstage's expiry; the maintenance applies any claim again whose paperstage still expires.
- **Limits**: 60,000 characters, not the 100 KB first proposed: a post is URL-encoded, and the engine's body cap is now 256 KB. The engine's admission limits apply as for any form (a hundred submissions an hour by default).
- **Editing** (`plugins/paperstage-intake/src/edit.ts`): a made paperstage shows **Edit**, which opens the editor at `/write?edit=<key>` with its outline loaded (`POST /paperstage/edit`), and **Save** writes over the same link (`POST /paperstage/save`), so an old link always shows the newest version. Loads and saves go through the entity service only.
  - Who may edit: the browser that made it, which kept the form token it was made with (`paperstage-made` in local storage; its SHA-256 is the key), or a browser signed in with the email of a claim on it. An unclaimed paperstage shows Edit only in the browser that made it; a claimed one shows it to anyone, and the editor sends a stranger to sign in.
  - Signing in, without accounts: `/paperstage/mine` asks for the email and `POST /paperstage/signin` mails a link. It is the drawing link's mechanism (`access.ts`): the same mail, the same hourly limits (three to an address, five from a network, sixty for the brain, shared with drawing links), stored hashed. A sign-in link works once, for 15 minutes, at `/paperstage/signin/verify`, and sets the same `ps_drawer` session for 90 days. It records no newsletter choice, so it does not let the browser draw; a drawing link signs in too. The page says "Check your inbox" for every address. `POST /paperstage/signout` ends the session.
  - My paperstages (`/paperstage/mine`): signed in, every paperstage claimed with the email, each with Open and Edit; reached from the site's bar, the editor's ⋯ and its starter.
  - The site's one bar (`siteBar` in `paper.ts`, drawn the same by the site's layout): the Paperstage mark to `/`, Gallery, My paperstages (Mine on a phone) and Write one, on every page with chrome (gallery, About, the claim pages, My paperstages, missing and expired). The editor's bar adds Gallery and My paperstages where there is room. A played paperstage has no bar; its ⋯ menu leads Home.
  - A code beside the link: each sign-in and drawing mail carries a six-digit code, for an installed app or a browser the link opens outside of. Asking sets a short-lived HttpOnly `ps_pending` cookie that names the link; `POST /paperstage/signin/code` (a form) and `POST /paperstage/draw/code` (the editor) take the code in that browser and do what the link does. The code is kept hashed with the link's key, lives as long as the link, and using either uses up both. Five wrong codes void the link, one network may try twenty an hour, and an unknown code gets the same answer as a wrong one.
  - Claiming by signing in: `POST /paperstage/mine/made` takes the form tokens this browser kept and, for a signed-in browser, claims each verified, unexpired paperstage no other email claimed. The new paperstage's page sends its own token at once, so one made while signed in is kept with that email; My paperstages sends the rest. The claim is the claim form's record (`paperstage-claim-kept-<key>`, so never twice) with status `handled` and notification `none`: it lifts the expiry and alerts no one. What the brain settled is marked in `paperstage-settled` and not sent again. The session keeps its address for this.
  - A save carries the version it started from (a hash of the words, title, stage and paper, so a claim or a gallery approval meanwhile is no conflict) and is refused with "This paperstage changed elsewhere. Reload to get the newest version." when it changed. One network may save 120 times an hour. An edit keeps the paperstage's expiry and visibility.
  - An edit to a paperstage shown in the gallery takes it out, in the same write: restricted, a draft, at its link only, as before it was asked for, so an approved talk cannot be swapped for something else. The link shows the new version at once. Its newest gallery claim (else its newest claim; else, when no one claimed it, a to-do of its own with its link and no email, `paperstage-claim-review-<key>`, which keeps nothing and makes it no one's) opens again in the Inbox as "A paperstage in the gallery was edited and needs review again.", and **Show in the gallery** shows the new version. The editor lands on `/paperstage/<key>?review=1`, which says "Saved. It's back in the gallery once it's been looked at again." A save that changes nothing, an edit to a paperstage not in the gallery, and the owner's edits in Studio leave the gallery as it is. The reopened claim sends no new alert email.

Forms engine changes this needed (`@brains/forms`), each a bound or an option, with existing forms unchanged: `longText` may ask for up to 60,000 characters (default still 4,000); the body cap may be set up to 256 KB and a record may be up to 256 KB; a form package may set its own intake defaults under the owner's, leave its target type to the package that owns it, and add routes of its own; a built-in form may send a saved post to its record's page instead of the thanks page (`saved`).

### Generation

`system_generate` for a paperstage writes the markdown from a prompt, in the brain's voice and as the anchor, with the brain's notes as context (`useKnowledgeContext`). The model is taught the format, the layers and the moves, and told the `image` entities it may use as cut-outs (their ids and titles, at most 40). Its output goes through the same parser the renderer uses: an outline with warnings is written once more with the warnings named, and one with no screens is refused. It is saved as a draft.

As built in Phase 4 (`entities/paperstage/src/lib/`):

- **`paperstage:generation`** (`generation.ts`): input `prompt`, `title`, `event`, `stage`; a `stub` lets `system_generate` start it.
- **Evals** (`evals/`, on gpt-6-luna, the model the live brain uses): four cases on `generatePaperstage` (basic, layers, event, threads) and five on `writeOutline`, the "Write it for me" path a visitor uses (a sky lesson, a tool-library pitch, nurse onboarding, code review, a Dutch food-bank workshop). They are checked by plain flags the handlers report (`clean`, `screensInRange`, `hasCurtain`, `usesLayers`, `hasDetail`, `hasCounter`, `usesThreads`, `screensShort`, `hasNotes`; for `writeOutline` also `written`, `staged`, `attempts` and `firstDraftFaults`) and by the judge. Run five times over: every outline parsed without warnings, played in a browser, and kept its screens short (the longest 33 words). Before the fixes, 7 of 25 visitor outlines cleared the scene only to raise the same landscape again (the drawn fallback set has only one), and 13 of 25 put words on top of a large picture that was still standing. The writer is now taught both rules, and breaking either is a fault, so the outline is written once more. After the fixes, none of 25 did either, and 1 of 25 needed the second try.
- **Making one with `system_create`** (`create.ts`): written text is kept as written, its frontmatter its metadata; deck slides in the text are converted; a create naming `sourceEntityType: deck` and a deck id converts that deck (`deck-to-paperstage.ts`: the first slide is the curtain, every other slide a screen, deeper headings become bold lines, two columns become the left and right anchors, reveal.js directives are dropped). A plain prompt goes on to the generation.
- **Studio columns**: `description` as the excerpt and `publishedAt` as the date.
- **The social card**: an `og-image` attachment rendering the curtain on the paperstage's stage, with its title, description, occasion and number of screens, through the shared media composer the decks use.

### Answering on stage

As built in Phase 5 (`plugins/paperstage-intake/src/answer.ts`, capability `paperstage-answer`):

- **Who**: a signed-in presenter at `trusted` or `admin`, by their browser session. The page asks `GET /paperstage/answer` whether its viewer may ask; only then does it offer **Ask ✦** (key `a`). Everyone else sees nothing.
- **What**: the presenter types a question; `POST /paperstage/answer` (same origin only) searches the brain (not paperstage, claims or images), gives the model the screen being shown, the question and up to six notes, and returns one detail screen: a heading and a few lines, with the notes it drew on. The page adds it behind the current screen and opens it. **Nothing is stored**: the screen lives in that browser for that showing.
- **Public-ask rules**: on a published, public paperstage, only public, published notes are searched; on a draft or restricted one, the presenter's own visibility. The model answers only from the notes given, says so when they hold no answer, and states nothing about a person, no contact details and no figures beyond the notes. Its answer is kept to text: HTML, comments, headings and images are removed before it is rendered.
- **Cost bound**: five answers per showing (presenter and paperstage) an hour, counted in the brain's runtime state, and each charged to the brain's budget for calls made for others (see Cost).

### The Rizom theatre (Phase 6)

The owner's verdict on the look after Phases 1 to 5: it works as a mechanism but is not yet a compelling picture. Sepia paper and mountain ridges read as generic "oriental" decoration, not Rizom; the cut-outs (a Victorian head, a pink brain, gold cameos, a grey bank) are four clip-art styles that do not belong together; text carries the story while pictures decorate it; and there is no theatre: no darkness, no lighting, no flats in depth. Approved on 2026-12-05, in answer to four questions (all yes):

1. **A dark Rizom theatre, light as meaning, mycelium as set piece, one evolving scene.**
2. **The silhouette artwork is drawn in-house** as SVG, in one consistent geometric cut-paper style, built so supplied illustrations can replace any piece later.
3. **The storyboard below** is the showcase's story.
4. **`rizom` becomes the default stage on Rizom sites**; `paper`, `night` and `site` stay for others.

The brand source is `DESIGN.md`: dark-first deep indigo (`#0D0A1A`, card depth `#1A0A3E`), amber for warmth and active energy (`#E87722`, `#FFA366`, `#C45A08`), purple for the collective (`#6B2FA0`, `#8C82C8`), Fraunces for display, Barlow for body, JetBrains Mono for labels; motion "mimics natural emergence", connections "draw gradually, like mycelium finding roots", no springy motion or aggressive parallax; light under roughly 15% of a composition, glow only where it means something. The pitch deck's motifs, "numbered darkness" and the "one-light sequence", come from the same brand.

**The stage (`stage: rizom`)**

- **Darkness is the stage.** Deep indigo, with one amber lamp. What is lit is what matters now: a layer pushed back in its stack sinks into darkness rather than shrinking and fading, and the focused layer is the lit one. This replaces the pushed-back treatment of Layers on this stage only.
- **Set pieces are backlit cut paper**: silhouette flats in depth, from purple near the front to near-black at the back, each with a thin amber rim where the lamp catches its edge, like kirigami in a lightbox.
- **Mycelium is a set piece that moves**: glowing threads draw themselves stroke by stroke between things, to show the brain linking notes, people and other brains.
- **Words are narration**: one short line per scene in Fraunces in a fixed narrator's band, with JetBrains Mono act numbers ("01 — Files"); no big headings on screen. The screen's `##` heading still names it in the outline, the address and the controls.
- **Theatre devices, mapped onto the format**: _hikimaku_, the striped kabuki curtain in indigo, purple and amber, drawn aside to open the first screen; _dōgugaeshi_, backdrop flats that fall or slide away to reveal deeper vistas, which `.remove` already does; a _bunraku_ puppet, one jointed recurring figure who acts across scenes; _kurogo_, the unseen stagehands, which the slides from the wings already are.
- **Cut-out moves** (`drop`, `stomp`…) stay, used sparingly: the cage's drop is one.

**The storyboard ("How a brain works", one continuous scene)**

The first storyboard (an owner carrying a lantern, a cage, lanterns multiplying) was built and shown on 2026-12-05; the owner kept its look and rejected its story: a lantern is something carried, while in Rizom the brain itself is the light. It is kept as `prototypes/paperstage/showcase-lantern.md`. The story now follows the vertical axis of the brand's metaphor system (`docs/brand.md`, The Metaphor System): the rhizome below, a grove of trunks on the ground (each brain a trunk, its work the branches), lights and constellations in the sky. The stage is a cross-section of the three, and the view travels with the story: it opens looking down into the ground, so the roots fill the stage; it comes level as the trunk grows, the roots sliding down to a band; and it tilts up when the lights come on, the sky sliding down into view while the ground keeps a lit edge at the foot of the stage.

1. The curtain: "It starts with one light — yours."
2. **Roots**: the root system rises under the ground; your notes light up in the soil.
3. **A trunk** grows from your roots: your brain, on your server, in your own voice.
4. **Branches**: its work, lit sheets hanging from them: essays, answers, pages.
5. **What you share**: three of your notes stand one behind the other; → takes the middle one, a note you keep to yourself (it carries a lock), out of the stack by name: the front one stays, the back one comes forward. "It shares _only what you decide_."
6. **One light**: a line of light rises out of the trunk to a star. Detail: what runs underneath.
7. **The grove**: teammates' trunks grow from the same roots; a light comes on above each, and lines join them to yours: a constellation.
8. **The living map**: other brains' lights across the sky, some lines still forming (the network is emerging). Detail: how they find each other.
9. **One tree, or a grove** (a counter, the view level again, ground and sky together): one platform tree rises behind the grove, between it and the sky (`depth="back"`), one trunk under one broad canopy that holds the lights, dimmed; the sky behind it goes dark and the lines break. Turned over, it sinks out of the middle of the depth, the grove in front untouched and the sky behind it lit again: "many trunks, one root system, no one in the middle"; root threads join the trunks under the ground, and the lines in the sky draw again.
10. **Your own light**: the whole picture, roots, grove and sky; a new light comes on and finds yours. "Start with your own material."

**What the format needs** (each small, each keeping the outline readable, each ignored by other stages where it means nothing):

- `stage: rizom` and its stylesheet.
- **Curtain opening**: on `rizom`, the first screen opens with the hikimaku drawn aside; it is the curtain's backdrop for that stage (`backdrop: curtain`, its default there).
- **Light follows focus**: on `rizom`, the lit layer is the front of each stack; a later option is an explicit cue, `<!-- .light: name -->`, if the owner wants to light something that is not in front.
- **Threads**: `<!-- .thread: from="notes" to="team" -->`, a layer like any other (`beat`, `keep`, `id`, `.remove`), drawn as an SVG path between the anchors of two named layers, growing stroke by stroke when it comes on and withdrawing when it goes. The parser reads it as a part of kind `thread`; the outline page draws it static; the script draws it live.
- **The puppet**: an actor whose parts are named children (`on="owner"`) already exists; Phase 6 adds the artwork with its joints as separate pieces and a few moves for them (`raise`, `turn`), or uses `hinge` on the pieces until those exist.

**The artwork to draw** (SVG, one style: flat silhouettes in brand purples with amber rim-light, no outlines, no gradients beyond the rim): the hikimaku curtain; the owner as a puppet in pieces (body, head, arm with lantern); a lantern; notes (three or four small lit sheets); a mycelial root mass; teammates (two or three silhouettes); distant brains (small lit figures for deep flats); the cage; two or three backdrop flats (near, middle, far). Store them as `image` entities in the test app and as files in `prototypes/paperstage/cutouts/`; an SVG must be rasterized to PNG to import it into a brain (directory sync refuses SVG images), or the format needs inline SVG cut-outs.

**As built in the prototype** (2026-12-05):

- **The set** is `prototypes/paperstage/cutouts/rizom/`, drawn by `draw.js`: for the grove, roots, `soil-notes`, trunk, branches, `grove-left`, `grove-right`, star, sky and the platform tree; for the lantern version, owner, `arm-low`, `arm-high`, notes, team, far, cage and lanterns. Pieces that go together are drawn on one canvas (trunk and branches; roots and `soil-notes`), and trunks stand `on="roots"`: many trunks, one root system, in the markup too. `rasterize.js` writes a PNG at four times the drawing beside each SVG. The rim is in the art (the shape a hair towards the lamp, in amber, behind its fill), so a PNG keeps it: cut-outs stay image files, with no inline SVG. The far and middle flats are the stage's own, drawn in its stylesheet, not cut-outs. The stage has no frame: wings and a border with a zigzag edge stood in front of the players until the owner asked what they were on 2026-12-05 and had them removed, a leftover of the theatre concept; players slide in from the edge of the screen.
- **The lamp** aims at the actors that came on at the current step (a recall at the recalled ones), and stays where it was when only words or threads came on; on the curtain and on a detail it lights the middle. A layer pushed back keeps its place and size and goes dark. Words, threads and detail screens stand above the lamp's darkness.
- **Threads** are read as parts of kind `thread` with `ends` (`from`, `to`). A `straight` thread is a line of light (a constellation), pale gold on `rizom`; others sag like roots. A sagging thread is a main strand that sags like a root, a finer one, and two tendrils, laid between the two layers at each step and drawn with `stroke-dashoffset`. A thread shows only while both the layers it joins stand, so taking a layer off withdraws its threads.
- **The puppet**: `raise` (a piece drawn in its raised pose swings up into it around the centre of its canvas, where the shoulder is drawn) and `turn` (a piece faces round) are part moves. `on` may now name an actor from an earlier screen, so a later screen can swap `arm-low` (`exit="fade"`, removed) for `arm-high` (`enter="raise"`) on the owner standing since the first screen.
- **Stacks**: a screen's words rank as one group, both sides of a counter included; each cut-out ranks on its own, so cut-outs arriving together at one anchor stand one behind the other, the one declared last in front; headings are never pushed back. Taking one out of the middle by name (`.remove`) leaves the front one where it is and brings the ones behind forward a place; on `rizom` that is a step out of the darkness.
- **Depth**: `depth="back|middle|front"` on a part (default `middle`) puts it in a plane: it stands behind every layer of a nearer plane, whatever order they came on in; within a plane the later stands in front, as before. It is how a layer can stand in the middle of the scene's depth and be taken out of it: the sky and the platform tree are `back`, the grove `middle`. Asked for by the owner: one screen that removes something from the middle of the layer stack, not from its top. Headings are never pushed back in a stack.
- **Counters**: words no longer flip at the turn (the owner disliked it): the front's words slide out and the back's slide in, as any narration does; cut-outs still turn, and a front part that names an `exit` leaves by it instead (the platform tree sinks). The heading names the whole screen: it stays through the turn, and the back keeps its place with an invisible copy, so the back's words sit under the act label. A screen's layers rank as one group, both sides together. Everywhere, words arriving at an anchor wait until the words leaving it have mostly cleared.
- **Views**: `<!-- .screen: view="down|level|up" -->` says where the stage looks, and holds until a later screen names another. Everything that plays stands in one world, which a paperstage naming views makes taller (a quarter of the stage's height below it, for `down`; 15% above, for `up`) and moves by that much over 1.8 s; the words and the lamp move back by as much, so they stay where they are. It is a named state of the stage, like flown scenery, not a coordinate. Players hung from the top (`top` anchors) stand at the stage's top edge when level and come down into sight when the view is up; players on the floor stand on the world's floor, so looking down raises them into view. A sagging thread dips deeper the flatter it runs, so a thread between two trunks runs under the ground. Threads are laid in the world, so they travel with it; the lamp aims where its layers will stand once the view has moved.
- **The title screen** on `rizom` is the rizom.ai hero, and its night is the stage's own background, so the stage's default backdrop is `none`: no curtain covers anything. Four curtains (a striped hikimaku, a pleated one with a signboard, a lifting veil of night in amber, the same in brass) were built and rejected by the owner on 2026-12-05. On the title screen only the words and one light stand; the frame and the far scenery come on with the first screen. The words (the curtain's text with `<!-- .place: left -->`) get the class `title-card`: the paperstage's `author` as the eyebrow in IBM Plex Mono brass caps, the title in Fraunces, the aside with its accent phrase in brass italic. Pressing → slides only the words out, as any narration leaves. The light is the showcase's `you` actor, placed on the title screen and kept: the view looks down to the roots, leaving it above, and comes back up to it, and in "One light" a line of light rises from the trunk to it.
- **Brand on the `rizom` stage** follows the live rizom.ai dark theme, which differs from `docs/brand.md`'s colour section and from the older `DESIGN.md`: night `#14132b` (deep `#0e0d20`), cream `#faf8f3`, accent **brass** `#d4af37` (soft `#e8cc6a`; amber is the light theme's), purple `rgb(107 47 160)` only as haze and the trunks' undergrowth; mycelium in brass roots and cream twigs; lights as cream cores in brass rings; notes as brass-outlined file icons; Fraunces display, IBM Plex Sans body, IBM Plex Mono labels. Each narration line carries one accent phrase in brass italic, as the site's headlines do. Part moves are smooth on `rizom` ("lights come on; they don't pop… nothing snapped"); the stop-motion steps stay on the other stages.

### Stages from outside

**The problem.** A stage is three closed things today: a name in a fixed list (`PAPERSTAGE_STAGES` in `shared/paperstage-format/src/metadata.ts`; the template falls back to `paper` for any other, and the frontmatter schema rejects it), a look hard-coded in `paperstage.css` (`.paperstage[data-stage="…"]`), and behaviour keyed to the name `rizom` in `paperstage.boot.js` (the lamp, the far flats, layers going dark when pushed back, smooth moves). Nothing outside the paperstage packages can add a stage or make one a site's default. `site` is the only opening: it takes the site theme's colours, with the paper stage's behaviour.

**What already exists.** A site shapes an entity's presentation through `entityDisplay` in its site package (labels, layouts, detail templates), but that schema is strict and the same for every entity type, so it is the wrong place for one type's stages. The other channel is the theme: a paperstage page loads the site's stylesheet (`/styles/main.css`, checked on the test app), and `theme-rizom-ai` already switches its accent per section with `data-room`.

**The design: a stage is a stylesheet contract, not a code path.**

1. **Name.** The frontmatter's `stage` takes any lowercase name (`^[a-z][a-z0-9-]*$`). The page carries `data-stage` only when the paperstage states one.

2. **Look.** A stage is a rule `.paperstage[data-stage="<name>"]` setting the `--ps-*` tokens (paper, ink, accent, thread, fonts) and styling the hooks the page already has (`ps-title-card` with `data-maker`, `ps-heading` with `--ps-act`, `ps-thread`, `ps-flat-*`, `ps-lamp`). Any theme package can ship stages in its CSS. Tokens may point at the theme's own (`--color-accent`), so a stage follows the site's sections.
3. **Behaviour.** The script reads switches from the stage's custom properties once, at start, instead of testing the name: `--ps-motion: smooth | steps`, `--ps-pushed-back: dark | haze`, `--ps-spotlight: on | off` (the lamp), `--ps-flats: on | off` (the far flats, their shapes in `--ps-flat-far` and `--ps-flat-middle`). The `rizom` checks in `paperstage.boot.js` become these reads.
4. **Default.** A paperstage that states no stage has no `data-stage`; the base `.paperstage` rule is paper. A theme makes its stage the site's default by adding `.paperstage:not([data-stage])` to the same rule. That settles "`rizom` as the default stage on Rizom sites" without a new setting.
5. **Backdrop.** The page always renders the curtain's backdrop the paperstage names (`ridges` by default); a stage that has its own night hides it in its stylesheet. The template's per-stage default (`DEFAULT_BACKDROP`) goes.
6. **Where the stages live.** `paper`, `night` and `site` stay in `@brains/paperstage-format`, so a paperstage looks right on any site. `rizom` moves to `@rizom/theme-rizom-ai` (and the rizom site theme that composes it), built on that theme's palette rather than copied hex values.

**At run time:**

- The paperstage states a stage the site's theme defines: its look and switches.
- It states a stage the theme does not define (a paperstage moved to another brain): the base rule's paper look and the default switches. The stage rule sets `--ps-stage: "<name>"`; when the script finds it unset it writes one console warning, "stage <name> is not defined on this site".
- It states none: the theme's default stage if it names one, else paper.
- The outline and print use the tokens only; the switches are the live script's.

**The contract** (the `--ps-*` tokens, the switches and the hooks) is documented in the `paperstage` library's README and versioned with it. It is a stylesheet contract, not a TypeScript one, so it belongs on the authoring API plan's list for when the package leaves this monorepo.

**Steps**, each ending with the showcase playing as now (all four built on 2026-12-06):

1. Switches: the script reads them; the `rizom` block in `paperstage.css` sets them. Tests for the reads; the showcase walk unchanged.
2. Open names in `metadata.ts` and the template, and the warning; tests for an unknown name (paper, one warning) and for no name.
3. Move `rizom` into `shared/theme-rizom-ai/src/theme.css`. The `publishing` test app (`theme-default`) then shows the showcase on paper with the warning, which is the check for step 2. As built: the lamp, flats and thread glow stayed in the format as mechanisms dressed by tokens (`--ps-pool`, `--ps-darkness`, `--ps-flat-far-fill`, `--ps-thread-glow`…), and the script marks a stage with a lamp `has-spotlight`, which lifts words and threads above its darkness; the theme holds the colours, fonts, narration, act labels, title card and the hidden backdrop. The stage keeps the dark palette in either colour mode, with literal values rather than the theme's palette variables, which change with the mode. The `rizom-ai` test app was left alone, since its content syncs to a real remote: the stage was seen on a throwaway test app on `theme-rizom-ai` (deleted after).
4. `theme-rizom-ai` names `rizom` its default (its rules match `.paperstage:is([data-stage="rizom"], :not([data-stage]))`). A paperstage on rizom.ai states no stage. The contract is in `shared/paperstage-format/README.md`.

**Decided (owner, 2026-12-06):** `rizom` moves out of the format into the theme. The `rizom` stage stays the night in the site's light mode too, and keeps brass on every section (not ruby on /work or moss on /foundation): the story is a night sky. A paperstage written for it plays on paper anywhere else (another brain, the try-it page), with the warning.

### The library (Phase 7, built)

**What it is.** The format is the `paperstage` library, its own project: [github.com/yeehaa123/paperstage](https://github.com/yeehaa123/paperstage), published on npm as `paperstage` (0.1.0, 2026-12-06), Apache-2.0, copyright Jan Hein Hoogstad. It has no brain dependency and no framework. It holds the parser and its tests, the outline renderer (markdown through `marked`, raw HTML escaped, unsafe links dropped), the stage script and the stylesheet with the built-in stages, and `renderPage`, which turns a paperstage file into one self-contained page. Its repository also builds paperstage.tech: a home page that is itself a paperstage, and a try page where anyone writes one and watches it play.

**What stays in the brain.** `@brains/paperstage-format` is the brain's side of it: it re-exports the library, and adds the frontmatter as a brain schema (the brain's own Zod), the page as a template (`PaperstageDetail`, which renders the library's outline) and where the script is served. `@brains/paperstage` keeps the entity type, generation, the routes, reading image entities into data URLs, the social card, the Studio columns and the evals; `@brains/paperstage-intake` is unchanged. The `rizom` stage stays in `@rizom/theme-rizom-ai`. `@rizom/brain` bundles the library.

**Changing the format** now means a library release, then a bump of `paperstage` in `shared/paperstage-format/package.json`.

**Later, in the language:** a `SPEC.md` with every directive, attribute and default, and a JSON Schema of the model for editors (the Neovim and Obsidian plugins); shorter forms where the showcase repeats itself, such as a named preset for a long `.actor` line, or a constellation form that joins several lights at once.

## Phases

Each phase ends with something a person can open and use.

1. **Prototype, outside the brain.** One HTML page that renders a paperstage from markdown: the parser, the roles and their motions, detail screens, back sides, recall, anchors, actors and beats, presenting and reading mode, keyboard and touch. Two contents:
   - **Showcase: "How a brain works."** Written for the form, with cut-outs: knowledge as a pile of files stays at the back, a brain lands on it, other brains slide in, a giant foot stomps the rented platform before the screen turns to owned, the files screen is recalled to compare, and layers have technical detail screens.
   - **Yardstick: the Rizom pitch** from `rizom-pitch-deck.md`, as a paperstage, next to the same text as a rendered deck. The owner presents both. If the paperstage does not make the argument clearer, the plan stops here.
2. **The entity.** The `paperstage` package: schema, markdown adapter, list and detail templates, site routes, the Phase 1 renderer in the detail template. Runs in the `publishing` test app; a paperstage written in the vault shows on the preview site. Settles the full-screen question for public templates.
3. **Try it.** The intake package: the `FormTarget`, the unlisted link, expiry and claiming. A visitor without an account pastes markdown on the running test app's site and gets a working link.
4. **Writing and generating.** Generation from a prompt and from the brain's notes, evals for it, Studio list columns, the social card. Conversion of an existing deck into a paperstage as a create route, splitting at `##`.
5. **Answer on stage.** A signed-in presenter types a question during the presentation; the brain searches its notes and writes one detail screen behind the current screen, for this showing only. Needs the presenter's session, a cost bound per showing, and the public-ask rules for what may appear on a public paperstage.
6. **The Rizom theatre.** In the prototype first, then ported, as every look so far was:
   - [x] Draw the silhouette set (see The Rizom theatre); rasterized PNGs beside the SVGs.
   - [x] `stage: rizom` in `prototypes/paperstage/paperstage.css`: the dark stage, the lamp, light following focus, flats in depth with rim-light, the narrator's band and act numbers.
   - [x] Threads in the prototype: parser (`prototypes/paperstage/parse.js`) and renderer (stroke drawing with the Web Animations API on `stroke-dashoffset`).
   - [x] Threads in the brain: `shared/paperstage-format/src/parse.ts` with tests, `paperstage.boot.js`. The outline page leaves threads out: without a layout there is nothing to lay them between.
   - [x] Port views: `view` in `parse.ts` and `metadata.ts`, the world wrapper and its CSS in `paperstage.boot.js` and `paperstage.css`; the outline page and print ignore views.
   - [x] Fix `parseAttributes` in `shared/paperstage-format/src/parse.ts` as in the prototype: a quoted value ends at its own quote, so `alt="Teammates' trunks"` no longer breaks the directive.
   - [x] The hikimaku curtain opening on the first screen.
   - [x] Rewrite `prototypes/paperstage/showcase.md` to the storyboard.
   - [x] Show the owner: look kept, lantern story rejected; the grove storyboard built.
   - [x] The owner on the grove: roots more prominent at first, sliding down later, and the sky the reverse; built as views.
   - [x] The owner's verdict on the grove: "perfect" (2026-12-05), after views, the brand pass, the title screen, removing the frame and depth.
   - [x] Port to `shared/paperstage-format` (`paperstage.css`, `paperstage.boot.js`, `paperstage-detail.tsx`, `metadata.ts` for the stage name; with the prototype's other engine changes: `raise` and `turn`, `on` across screens, exits at a turn, the heading on every face) and the showcase into the test app's `brain-data/paperstage/how-a-brain-works.md` with the artwork as image entities (`paperstage-*.png`, rasterized at twice the drawing: `SCALE=2 OUT=… PREFIX=paperstage- ONLY=… bun prototypes/paperstage/cutouts/rizom/rasterize.js`). As ported: a counter's heading stays through the turn and the back keeps its place with an invisible copy (the prototype first put the heading on every face); the page marks the curtain's words `ps-title-card` with the author on their body as `data-maker`; a cut-out standing `on` one from an earlier screen carries `data-on` and the script moves it onto its parent; the data source hands the template the paperstage's own backdrop or none, and the author.
   - [x] `rizom` as the default stage on Rizom sites: the stage a paperstage states wins; otherwise the site's default, set by its theme. Built as Stages from outside: `rizom` lives in `@rizom/theme-rizom-ai`, which makes it its default.
   - [x] Teach generation the new devices (`entities/paperstage/src/lib/generation.ts`, the prompt: threads, `straight`, depth, views, `raise`, `turn`, `on` across screens) and add an eval case for threads (`evals/test-cases/generate-paperstage-threads.yaml`; `evalReport` counts `threads` and `usesThreads`).

7. **The library.** `paperstage`, Apache-2.0, usable by any website; the brain uses it (see The library). Built: published as `paperstage` on npm from github.com/yeehaa123/paperstage (see The library); its roadmap is that repository's `PLAN.md`.
8. **The editor on a phone.** Superseded by the two modes, Write and Stage (phase 9), which replaced the three layouts in [paperstage-mobile-editor-mockup.html](paperstage-mobile-editor-mockup.html).
9. **Acting on what is on stage.** The owner (2026-12-10): the editor is not very good, the effects are not intuitive, and once a picture is added it is unclear how to move it or make it go. Mockup: [paperstage-editor-mockup.html](paperstage-editor-mockup.html). Four slices, one pull request each:
   - [x] The preview follows the caret (its screen, side and detail, every press played), and _This picture_: a caret on a picture's line, or a click on the picture on stage, opens plain-word controls (where, size, how far back, how it comes in and on which press, when it leaves or that it stays for the next screens, take it off) that rewrite that one line as an undoable edit. New pictures go after a screen's settings, not between them and its heading.
   - [x] _On this screen_: the layers standing on the caret's screen under the stage, kept ones from earlier screens included, each one picked or taken off from there.
   - [x] _Screen_ instead of Effects: what a screen does (plain, sets the scene, two sides, detail behind it, start clean, the view), named for the caret's screen, its current kind shown, each drawn; no moves that play as a plain open.
   - [x] The remaining inconsistencies from the audit (labels, the hint hidden below 1500px, the stage named Paper beside the Paper picker, the cramped draw field on a phone).
   - [x] Two modes, Write and Stage: [paperstage-modes-mockup.html](paperstage-modes-mockup.html).
   - [x] Play, beside ⋯ on a phone and a wide screen: the draft plays over the whole window as its made page does, from the screen being written, with nothing made or sent. × or Escape closes it on the screen it ended on. It is a fixed overlay, not the browser's full screen, which an iPhone gives only to video; it takes the place of Present, and hides the stage's own Present button. The line under the menu's Make is gone.
   - [x] Pictures and sets, as in [paperstage-pictures-mockup.html](paperstage-pictures-mockup.html):
     - Search across shelves named for what they hold (People, Nature, City, Work, Objects, Sky), with suggestions from the screen's words. The general pieces of the Rizom sets go into the shelves; the Rizom-specific ones stay on Rizom's talks. Classroom and both Landscapes go in whole.
     - Style is drawn, color is filtered. Four families: cut paper (Paper, Night, Dusk, Theatre), print (Riso, Grocer), one ink (Noir, Cyanotype; no drawings of their own), and flat (a stage anyone can pick; Site is flat in a website's colors). A shelf piece has one drawing per drawn family; each stage gives it its own inks and texture. Moving a talk to another family offers to draw its pictures in that style.
       - Polish, decided by the owner: Site is pickable, under Flat, as "Your site's colors", and shows the flat drawings recolored. Theatre keeps its indigo: it has its own style text, cut paper in its indigo palette, for fresh drawings and for redraws asked from Theatre (a redraw carries the stage it was asked from; the drawing is still the piece's cut-paper one). Print redraws ask for a real risograph print, not cut paper: grain, two inks slightly out of register, halftone dots, flat ink with no paper-cut shadows; measured on one piece before and after, and the new prompt reads as print where the old one read as recolored cut paper. Flat's second tone is lighter (#8A84A0 instead of #5B556B) so it reads against ink and paper; it is still matched by the old slate, so the built-in pieces' browns and a drawing's mid strokes land on it, and drawings traced before are served in it. "On this screen" thumbnails, and picking a picture on stage, show what the stage shows: the drawing in its family, or the inked copy on one ink.
     - Placing by hand on the stage (drag, pull a corner, pinch) and a shorter picture sheet: when it leaves up front, how far back (Front, Middle, Back, Far) and how it comes in behind More. No help lines in sheets.
     - Drawn pieces go to "Your pictures", never to a shelf by themselves. A "Drawn pieces" page in Studio lists them, with "Add to shelf" and "Hide"; a weekly digest later.
     - Your own logo and colors moved to the paid plan, as "Your brand" (the library repository's `PLAN.md`).
   - [x] One interface: one bar, one set of names, buttons, selection, fields, cards, sheets and the footer on every page, as in [paperstage-interface-mockup.html](paperstage-interface-mockup.html).
   - [x] Save as video (recorded in the visitor's own browser, desktop Chrome, Edge and Firefox) and Save as PDF at 16:9 on a phone (built in the browser there, since phone print ignores the page size), in library 0.12.
10. **Drawing behind an email.** Built and live. Drawing costs real money, so it is free with a verified email and paid for with a newsletter address. Everything else stays open without one: the editor, sets, Write it, presenting and PDF.
    - The first "Draw it" opens a panel in the drawer: "Drawing is free with your email". It has an email field, the notice "We'll send occasional news about Paperstage", an unticked "No news, thanks" and "Send me a link".
      - An invalid address gets an inline error.
      - Too many links from one network, five an hour, or to one address, three an hour, gets "Try again in an hour".
      - A brain that cannot send mail says no link can be sent.
      - Sent: "Check your inbox". The editor stays open and the outline is kept in the browser. The tab watches for the link to be opened and resumes drawing then.
    - The link (`/paperstage/draw/verify`) works once, for 30 minutes. An expired, used or made-up link lands back on the editor with "Link expired, send a new one".
      - A valid link sets `ps_drawer`, an opaque id that is httpOnly, Secure, SameSite=Lax and lasts 90 days. It lands on `/write?drawing=ready` with the outline restored and the drawer open.
      - Tokens and drawer ids are stored only as hashes. The address never appears in a URL or a log.
    - Five drawings, pieces and strips together, per address per UTC day, in any browser. Then "You've drawn 5 today; more tomorrow".
      - A draw refused by the network's hour, by the budget, or by a failed queue is given back. A draw that fails is given back once, the first time it reads as failed: "That didn't work; it isn't counted".
      - The budget answers "spent", so the editor says "Drawing is paused for now".
    - Newsletter: a verified address without "No news" is added through `newsletter:subscribers`, which the configured newsletter provider answers (Resend on paperstage.tech).
      - A brain with no provider, or one that refuses, keeps the addition as pending. The package's `maintain` makes it once a provider answers.
      - Verifying again with "No news" takes the address off. Unsubscribing from the newsletter never takes drawing away.
    - Consent evidence, per address, in runtime state (`paperstage-draw-people`): the time, the notice version (`CONSENT_NOTICE` in `plugins/paperstage-intake/src/access.ts`), the choice and where the list stands. A new notice wording gets a new version.
    - All of it lives in durable runtime state (`paperstage-draw-links`, `paperstage-drawers`, `paperstage-draw-people`), never in process memory.
    - **GDPR.** The legal basis for the newsletter is the soft opt-in of Telecommunicatiewet article 11.7: the address is given for a service the visitor uses, the notice says so when it is given, opting out is offered then (the box) and in every mailing.
      - Whether a free drawing service counts as the "sale of a product or service" that 11.7 requires is not settled. Before the first mailing, a lawyer checks it. If it fails, the box turns into an unticked "Send me news" (explicit consent), and the notice gets a new version.
      - Every mailing carries an unsubscribe link (Resend's topic).

### Cost

Measured 2026-12-10 from real calls with the brain's own prompts and settings, at the providers' published rates ([OpenAI image generation](https://developers.openai.com/api/docs/guides/image-generation): gpt-image-2 image output at $30 per 1M tokens; [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna): $0.10 input, $0.125 cache write, $0.50 output per 1M tokens). The charged figure is rounded up, with room for longer prompts and a second outline attempt.

| Paid call        | Model and setting              | Measured                                    | Cost                      | Charged |
| ---------------- | ------------------------------ | ------------------------------------------- | ------------------------- | ------- |
| Draw a piece     | gpt-image-2, 1024x1024, medium | 1,756 image tokens out, 166 in              | $0.053                    | $0.055  |
| Draw a strip     | gpt-image-2, 1536x1024, medium | 1,372 image tokens out, 210 in              | $0.041                    | $0.045  |
| Write an outline | gpt-6-luna, structured         | 1,815 in, 3,411 out (2,100 reasoning), 25 s | $0.002 a try, at most two | $0.005  |
| Answer on stage  | gpt-6-luna, structured         | 1,061 in, 198 out                           | $0.0002                   | $0.001  |

Paid calls count against the brain's one budget for calls made for other people, set in Studio under Brain → Spending ([public-spend](../../plugins/public-spend/README.md)): each call reserves its quote before it is made and is refused, as spent ("Drawing is paused for now" in the editor), when the budget has no room or none is set. The quotes live in `plugins/paperstage-intake/src/paid-calls.ts`.

## Open questions

1. **Name.** Paperstage, chosen by the owner on 2026-12-06. It replaced "fusuma" (the painted sliding screens of a Japanese room, after the dōgugaeshi scene changes the format is modelled on), because npm already has an unscoped `fusuma`, a markdown slide tool, and "stage" before that. the unscoped `paperstage` and `@rizom/paperstage` were both free on npm, and the web shows no product of that name; the library takes the unscoped one, reserved on npm with a placeholder; "Understory" was weighed and dropped (a notes-to-outline publishing app, among others, already carries it). The trademark search comes before the first publish (Phase 7).
2. **Ownership and repository.** The `paperstage` package starts in this monorepo as `entities/paperstage`, written against the public authoring API so it can move to its own repository. Who holds its copyright is the owner's decision. The intake package stays here because it runs on the forms engine.
3. **Expiry and limits.** Settled 2026-12-06: 30 days unless claimed, 60,000 characters, as built in Phase 3.
4. **Unlisted entities.** Settled in Phase 3: a restricted record served at request time by its key; no new rule in the brain.
5. **The thanks page.** Settled in Phase 3: a saved paste skips it and goes to the paperstage's own page (`saved` in the engine).
6. **Kept screens at phone width.** No longer arises: screens do not fold aside any more (see Layers).
7. **Presenter view.** Settled: built in the library (a second window with notes and what comes next, `s`), and offered in the player's controls.
8. **Cut-outs on the try-it page.** Settled 2026-12-06: none for now; a pasted paperstage is text only. Uploads or a starter set stay possible later.
9. **Actor src in the public package.** Decided in Phase 2; see Images. Inline data URLs make a page with many large cut-outs heavy; optimized, cached cut-outs need the site's image pipeline to accept image ids a package names, which the public API cannot do today.
10. **Generation and the social card leave the public API.** The social card uses the shared `@brains/media-page-composer`, and answering on stage uses the first-party service runtime (session, search, model): both are internal, so releasing `@brains/paperstage` outside this monorepo needs public equivalents or drops them.
11. **Answer cost bound across processes.** Settled 2026-12-10: every paid call (drawing, writing, answering) is counted in the brain's runtime state, which a restart keeps and every process shares, and is charged to the brain's one budget for calls made for others (see Cost; superseded by [public-spend](../../plugins/public-spend/README.md)).
12. **Authoring API gaps found in Phase 2.** `layout.fullscreen`, `runtimeScripts` and `staticAssets` are in the public template type but not in the stable ledger (`docs/public-release/AUTHORING_API_0.2.md`), and `@rizom/brain/entities` exports no `Template` type, so the templates are declared inline in `defineEntity`. Both belong in the authoring API plan before the package leaves this monorepo.

## Verification

- Phase 1: both contents render at desktop and phone width, in light and dark, with reduced motion on; every role, move and recall plays forward and back without losing state; reading mode works without a keyboard; a pasted file with unknown directives shows, with its warnings listed.
- Phase 2: parser and adapter unit tests (round trip, unknown directives ignored, detail screens attached to their parent, back sides split at `<!-- .back -->`, names from headings and from `id`, a `recall` returning the named screen and skipping an unknown name, parts placed and beats counted, child actors attached); a paperstage created over MCP on the running test app shows on the preview site after a rebuild. Done in Phase 2 with a file written to the test app's `brain-data/paperstage/` and image entities for the cut-outs, since the test app's HTTP MCP offers only the agent's `chat`; the paperstage, its list and its page built into `dist/site-preview` and played forward in a browser.
- Phase 3: the intake's tests on the forms engine's harness (admission, a refused parse keeping the text, expiry, claiming); a visitor's paste on the running test app produces a link that opens and stays off every list. Done in Phase 3: ten intake tests through the engine's admission, intake and HTTP boundary, and in a browser on the running test app a paste, its live paperstage, a claim, and the paperstage absent from `/paperstages` and the sitemap.
- Phase 4: generation evals in the package, like the deck's. Run on gpt-6-luna (see Generation); unit tests cover the conversion, the create routes, generation with a fake model and the social card.
- Phase 6: the owner judges the prototype's showcase as a Rizom theatre before anything is ported; parser tests for threads; the showcase plays forward and back on the running test app with every cut-out visible (check `getComputedStyle(body).visibility` per layer, which caught a bug once); reduced motion turns thread drawing and the curtain into a short cross-fade.
- Phase 5: the cost bound and visibility rules have their own tests before any public showing. Done (`plugins/paperstage-intake/test/answer.test.ts`); on the running test app the route refuses a visitor and the page offers no Ask. A signed-in presenter with a real model has not been tried.

## Handover

For a colleague picking this up. Everything below is in the working tree and **not committed**; the branch also carries unrelated uncommitted owner work (`docs/roadmap*` edits, `docs/plans/linkedin-publishing-connection.md`), which is not part of this plan.

**Where things are**

| Path                                              | What it is                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prototypes/paperstage/`                          | The prototype: `index.html`, `app.js` (start page, paste, deck view), `parse.js`, `paperstage.js` (the layer engine), `moves.js`, `markdown.js`, `paperstage.css` (stages), `showcase.md`, `cutouts/*.svg`, `serve.js`. `local/` (gitignored) holds the restricted Rizom pitch and its paperstage for the yardstick. |
| `shared/paperstage-format/`                       | The brain's side of the `paperstage` library: re-exports it, with the frontmatter schema (`metadata.ts`), the page template (`paperstage-detail.tsx`) and where the script is served.                                                                                                                                |
| `entities/paperstage/`                            | The entity package: the type, list and detail templates, data source, codec, cut-out reading, generation, create routes, deck conversion, social card, evals.                                                                                                                                                        |
| `plugins/paperstage-intake/`                      | Three services: the try-it page (`paperstage-paste`), claiming (`paperstage-claims`), answering on stage (`paperstage-answer`).                                                                                                                                                                                      |
| `shared/forms/`                                   | The forms engine, with the Phase 3 changes listed under The try-it page.                                                                                                                                                                                                                                             |
| `packages/brain-cli/src/model/canonical-brain.ts` | The capabilities `paperstage`, `paperstage-intake`, `paperstage-answer` (in no bundle); `test-apps/publishing/brain.yaml` adds all three and `notifications`.                                                                                                                                                        |
| `.changeset/paperstage-*.md`                      | Three changesets.                                                                                                                                                                                                                                                                                                    |

The prototype's `paperstage.js` and the brain's `paperstage.boot.js` are two copies of one engine: the prototype renders from the parsed model, the brain from the outline page's markup. A change to motion goes into both. Since the Phase 6 port they agree again, the brain's script reading the same rules from the page's markup (`data-ends`, `data-straight`, `data-depth`, `data-view`, `data-on`, `data-maker`). The prototype still keeps the lantern version (`showcase-lantern.md`), which the brain does not have.

**Running it**

- Prototype: `bun prototypes/paperstage/serve.js`, then http://localhost:4321/?src=showcase.md (`&mode=present`, `&stage=night`, `&backdrop=none`). The start page takes pasted markdown.
- Test app: from `packages/brain-cli`, `TURBO_TELEMETRY_DISABLED=1 bun scripts/build.ts`, **wait a few seconds after "Built dist/brain.js"** (the bundle is written again after that line; a brain started at once serves the old code), then from `test-apps/publishing`: `OPENAI_API_KEY=… MCP_AUTH_TOKEN=local-check-token INIT_CWD="$PWD" bun --no-orphans ../../dist/brain.js start`. The app has no `.env`; a placeholder key is enough for the site, not for AI. The site builds at start: the preview is http://preview.localhost:8080/paperstages/how-a-brain-works/, the try-it page http://localhost:8080/write.
- After changing the format (a `paperstage` release, bumped in `shared/paperstage-format`), rebuild the bundle and restart: the site build runs at start, and automatic rebuilds wait for AI jobs that fail with a placeholder key.
- The showcase in the test app is a copy of the prototype's, with `src="cutouts/x.svg"` replaced by `src="paperstage-x"` (image entities, PNGs in `brain-data/image/`).

**Checks**

- Per package: `bun test` and `bun run typecheck` in `shared/paperstage-format` (3 tests; the format's own 47 run in the library), `entities/paperstage` (20), `plugins/paperstage-intake` (16); `shared/forms`, `plugins/contact`, `plugins/quiz` and `entities/form` still pass with the engine changes.
- Lint only through `bun scripts/lint.mjs --skip-scripts --filter=<package>`; plain `eslint` crashes in this repo. Tests may not use type assertions (`as`); narrow what the code under test asks for instead, as `generation.ts` and `answer.ts` do.
- `packages/brain-cli` tests (in the commit hook) record every type and route the canonical brain registers; `paperstage` and `paperstage-claim` were added on 2026-12-06: their frontmatter schemas in `test/fixtures/class-frontmatter.json` (with `form`'s long-text limit, now 60,000), golden stored files under `test/fixtures/stored-form/` with their hashes in `ledger.json`, both on the stored-form test's not-yet-moved list (`paperstage-claim`'s header is strict), and the try-it, claim and answer routes in `test/fixtures/http-route-manifests/publishing.delta.txt`.
- `bun run arch:check`: a plugin may not import an entity package (why the format is in `shared/`). `bun run docs:check` and `bunx syncpack lint` pass.
- The browser checks used Playwright from `node_modules/playwright-core` with throwaway scripts in the repo root (`*.tmp.mjs`, deleted after); `window.paperstage` on a live page exposes the engine (`steps`, `layers`, each layer's `state` and `rank`).

**Not verified**

- The Phase 6 port was seen on the running `publishing` test app on 2026-12-05 (restarted on the new code; `stage: rizom` put back in `how-a-brain-works.md`, which the old brain had rewritten without it): all 16 steps forward and back, every layer that is on visible, the only console error the 401 of the Ask probe for a visitor. It showed one difference from the prototype, fixed: a site's article styles set the paragraph font and leading inside a block, so on `rizom` the narration's prose inherits the block's (Fraunces).
- The `rizom` stage takes its fonts from the site (`--font-heading`, `--font-sans`, `--font-mono`, falling back to Fraunces and IBM Plex); on a site without them it falls back to the system's.

- Answering on stage has not been tried by a signed-in presenter with a real model.
- The social card has not been rendered in a running brain.
- Phone width and print have not been rechecked since the layer model.
