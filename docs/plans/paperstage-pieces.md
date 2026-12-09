# Plan: Paperstage pieces that scale, and pieces drawn on request

## Status

Approved by the owner on 2026-12-09: pictures become content the brain serves, and a visitor can describe a piece and have it drawn in the stage's style. Payment is out of scope.

## Goal

Today every piece a visitor can use is a fixed list in code (`CUTOUT_SETS` in the `paperstage` library). The editor, the paste page and the backdrop check each copy that list, and every published page inlines every piece of every set as SVG, used or not. Adding a set takes a library release, a brain release and a deploy, and page weight grows with each set. The generated sets the six samples use (agents, organizations, lesson, pitch, tour, brain) cannot be offered to visitors at all, because pastes strip any image outside the fixed list.

After this plan:

- A **set** of pieces is brain content: a markdown entity the owner publishes. The editor reads the published sets from one served list and shows one set at a time.
- Pages **reference** pieces by URL instead of inlining them.
- A visitor can **draw a piece**: describe it, and the brain's image model draws it as a cut-out in the stage's style, straight into their outline.

## What exists today (fact-check)

- `CUTOUT_SETS` is read in `plugins/paperstage-intake/src/editor.ts` (drawer and known pieces), `page.ts` (`withPiecesOnly` strips other images from pastes) and `paste.ts` (backdrop check), and in `shared/paperstage-format/src/paperstage-detail.tsx` (`pieceImages` inlines every piece as an SVG data URL).
- A published paperstage reads its own image entities in `entities/paperstage/src/lib/cutouts.ts` (`readCutouts`) and carries them as base64 data URLs.
- Image entities are asset-stored (`entities/image/src/image.ts`, `binaryStorage: "asset"`), so they cannot join a collection or a grouping (`shell/entity-service/src/grouping-eligibility.ts`).
- The site build writes an image entity to `/images/<id>.<format>` only when some entity's markdown names it as `![…](entity://image/<id>)`, or as a cover or OG image (`plugins/site-builder/src/lib/content-enrichment.ts`, `collectAllImageIds`).
- An entity job can draw: `EntityRuntimeImages.generate(prompt, { aspectRatio })` returns a data URL (`shell/plugins/src/entity/entity-runtime.ts`). gpt-image-2 refuses `background: "transparent"`, so a piece is drawn on flat chroma green and the green is cut away, which works well for flat cut-paper shapes (the six samples were made this way).
- `FormAdmission` (`shared/forms/src/admission.ts`) keeps per-network and global request counters in runtime state, in a window. A second ledger with its own namespace can cap drawing.

## Decisions

### A set is a markdown entity that lists its pieces

`paperstage-set` lives in `entities/paperstage`, next to `paperstage`:

```md
---
title: Night landscape
status: published
stages: [night, theatre]
---

![A far range of mountains](entity://image/landscape-mountains)
![The moon](entity://image/landscape-moon)
```

- The set names its pieces in markdown image syntax. That is what makes the site build prepare each piece as a static file, with no change to the site builder.
- Membership is held by the set, not the image: images cannot join collections or groupings, and a piece can sit in more than one set.
- `stages` says which stages the set suits; the editor offers those sets first. Empty means all.
- Only `published` sets are served to visitors. A draft set is invisible outside Studio.

### One served list, pieces by URL

- `GET /paperstage/sets.json`: the published sets, each with its title, stages and pieces (`id`, `alt`, `url`). The editor's drawer and the Backdrop picker read it.
- Each piece's URL is the file the site build already writes for it, `/images/<id>.<format>`: the set names it in markdown, so the build prepares it. No route serves image bytes, and no image the brain does not name publicly is reachable. (A service plugin cannot read asset bytes, which settled it.)
- A piece in its title carries its placing as bare words, `place=bottom size=full keep`; the set reader quotes them into the actor comment and drops anything else. A piece with no title is placed `size="m" enter="rise"`.
- The set is its own entity package, `paperstage-set`, installed by the `paperstage` capability: a package that keeps the legacy plugin id `paperstage` may declare only one type.
- The library's drawn sets (`CUTOUT_SETS`) stay as the built-in sets, listed after the brain's own. They are recolored per stage in the browser, which an image file cannot do.

### Pastes and published pages reference pieces

- The paste filter allows pieces of published sets and drawn pieces, not only the fixed list. The backdrop check allows the same.
- A paperstage page carries `images` as URLs for pieces it uses that the brain serves, and inlines only the built-in drawn pieces it actually uses. It no longer inlines every piece of every set.
- A paperstage's own image entities that are in no set keep today's path (`readCutouts`, data URLs), so the owner's existing pages do not change.

### Drawing a piece

Flow, from the editor's drawer:

1. The visitor types what to draw ("a lighthouse in a storm") and presses Draw. The current stage goes with it.
2. `POST /paperstage/draw` checks the draw ledger.
   - **Over the visitor's cap, or the brain's daily cap:** 429 with "Drawing is resting, try again later"; nothing is queued.
   - **No image model configured:** 503 with "Drawing is not available here"; the Draw field is hidden when the page loads, from `sets.json` saying so.
3. The plugin queues `paperstage:draw-piece` with the prompt and stage, and answers `202 { id }`, with id `drawn-<random>`.
4. The editor inserts the actor line right away, with the piece id, and shows a paper placeholder where the piece will stand. It polls `GET /paperstage/draw/<id>`.
5. The job wraps the prompt in the stage's style template (one per stage, from the sample sets' prompts), asks for the piece on flat chroma green, cuts the green away, trims it, and saves it as an image entity `drawn-<random>`, public.
   - **The model refuses the prompt (moderation):** the job fails with "That can't be drawn"; the editor removes the placeholder line and says so.
   - **The model or the keying fails:** the job fails; the editor offers Redraw.
6. On success, the poll returns the piece URL and the preview shows it. Redraw replaces the bytes under the same id and costs one draw.

Serving a drawn piece is phase 3's first decision. The site build serves only images some entity names, and only on a rebuild, and the intake plugin cannot read asset bytes. The job, which runs in the paperstage entity package and can read them, is where the bytes are at hand.

Limits: 6 draws per network per hour, 100 per brain per day, medium quality. A drawn piece appears only in the visitor's own paste (`noindex`), and in the gallery only after the owner approves that paperstage.

## Phases

Each phase is one PR, shipped and deployed before the next starts.

1. **Sets as content.** `paperstage-set` entity, `sets.json`, the drawer and the Backdrop picker reading the list, the paste filter allowing set pieces. Seed six published sets in the paperstage.tech content repo from the samples' pieces. Done when a visitor on paperstage.tech picks a piece from the Agents and people set, makes a paperstage, and it plays from its link.
2. **Pages reference pieces.** The page carries URLs for served pieces and inlines only the drawn pieces it uses. Done when a published sample's HTML no longer holds every set's SVG, and every sample plays as before at desktop and phone size.
3. **Draw a piece.** The draw route, ledger, job, keying and editor flow above. Done when a visitor on paperstage.tech draws a piece in each of the four public stages, uses it, and the paperstage plays from its link; and when the caps refuse the seventh draw in an hour.

## Non-goals

- Visitor uploads of their own images.
- A Studio editor for sets beyond the generic entity form.
- Payment, or any limit tied to an account.
