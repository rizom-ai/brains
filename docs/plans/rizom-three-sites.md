# Plan: Three Rizom sites — platform, work, foundation

Last updated: 2026-11-25

## Status

**All three sites are live; rizom.ai is the platform and carries the docs (2026-11-30).** Merged:

- the story pages fit a phone and the reading thread stays out of the footer on `rizom.ai` ([#1038](https://github.com/rizom-ai/brains/pull/1038));
- `@rizom/site-rizom-ai` exports the story page, the drawing builder and the shared chrome ([#1039](https://github.com/rizom-ai/brains/pull/1039));
- `@rizom/site-rizom-foundation`, checked on a running app against the mockups ([#1040](https://github.com/rizom-ai/brains/pull/1040)), with the Foundation's drawing redrawn as the commons and the B.V. left out of its home ([#1045](https://github.com/rizom-ai/brains/pull/1045)); on npm as `0.2.0-alpha.238`;
- `rizom.ai` can carry the documentation at `/docs`, `/docs/<slug>` and `/guides/<slug>` once its brain has the `docs` and `guides` plugins ([#1042](https://github.com/rizom-ai/brains/pull/1042));
- `@rizom/site-rizom-work`, checked the same way ([#1041](https://github.com/rizom-ai/brains/pull/1041)), its team offer starting with the Knowledge Audit ([#1116](https://github.com/rizom-ai/brains/pull/1116)); on npm as `0.2.0-alpha.240`;
- the hub site links `rizom.work` and `rizom.foundation` ([#1043](https://github.com/rizom-ai/brains/pull/1043));
- `rizom.ai`'s bar and footer link `rizom.foundation` and `rizom.work`, its call to action is "Get started", and it has no `/foundation` or `/work` page of its own ([#1095](https://github.com/rizom-ai/brains/pull/1095), [#1103](https://github.com/rizom-ai/brains/pull/1103)); deployed as site `0.2.0-alpha.298` (rover-pilot #375);
- `rizom.ai`'s homepage tells the Brain story beside a drawing that opens on the network at rest, `/brain` is gone, and `rizom.ai` takes the three-site strip and footer; its bar links Docs, Ask and GitHub ([#1146](https://github.com/rizom-ai/brains/pull/1146)); deployed as site `0.2.0-alpha.299` with the `docs` and `guides` plugins (rover-pilot #391);
- a deploy rebuilds production even after a failed startup import ([#1130](https://github.com/rizom-ai/brains/pull/1130)) or one the previous container's worker ran ([#1149](https://github.com/rizom-ai/brains/pull/1149)); the fleet runs brain `0.2.0-alpha.834` (rover-pilot #394);
- the Rizom Foundation holds the code and the marks, Rizom B.V. uses them under license: README, CONTRIBUTING, TRADEMARKS and rizom.ai's footer ([#1151](https://github.com/rizom-ai/brains/pull/1151)).

Merged, live with the next release and deploy: `rizom.ai`'s homepage opens on "Intelligence of your own, connected to everyone else's", with a "Why a Brain" chapter beside a new drawing stage, the files drawn as a home ([#1165](https://github.com/rizom-ai/brains/pull/1165), copy in rizom-content #5), and its quick start offers a hosted Brain on request next to running it yourself. The rizom.ai mockup and `organisms.ts` show the same.

Deployed: the `rizom-foundation` brain at `rizom.foundation` (rover-pilot #368) and the `rizom-work` brain at `rizom.work` (rover-pilot #372), with content in the private `rizom-ai/rizom-foundation-content` and `rizom-ai/rizom-work-content`. `rizom.ai/foundation*` and `rizom.ai/work*` redirect to the two sites at Cloudflare.

Phase 2 is done: the homepage's "Book an audit" buttons go to `rizom.work/#teams` (rizom-content `38c6c30`). Phase 3 is done: the documentation is in `rizom-content` (`4072590`), and each release syncs it there ([#1147](https://github.com/rizom-ai/brains/pull/1147)), and shows at `rizom.ai/docs` and `/guides`; `docs.rizom.ai/*` and `rizom.ai/brain` redirect at Cloudflare, `docs.rizom.ai` on a proxied placeholder record; the docs brain is offboarded, `doc-brain-content` archived (rover-pilot #393) and `@rizom/site-docs` deprecated on npm. The brand book says one brain per site (rizom-content `f3b1a88`). The science moved to `rizom.work`, so `rizom.ai`'s science sentence is gone with it. `/writing` stays, unlinked, as the mockup has it.

Still to do: the ANBI page, the newsletter and the Foundation's ATProto account (Phase 1).

The static mockups are the visual and content contract for this plan:

- [rizom.ai](../design/rizom-three-sites/rizom-ai.html), which opens with the network map and tells the Brain story, and its [docs page](../design/rizom-three-sites/rizom-ai-docs.html)
- [rizom.work](../design/rizom-three-sites/rizom-work.html)
- [rizom.foundation](../design/rizom-three-sites/rizom-foundation.html), its [Common Sense reading page](../design/rizom-three-sites/rizom-foundation-common-sense.html) and its [founding-supporters page](../design/rizom-three-sites/rizom-foundation-support.html), the text of `~/Documents/fundraising/become-a-founding-supporter.html` of 21 November

They are built from snapshots of today's live rizom.ai pages: the story layout, the rail, the room accents, the components and the built `main.css`, `story.css` and `story.js` are the live ones. Each site has a new drawing, written in the live organism format and rendered by the site's own `sites/rizom-ai/src/story/organism.tsx`, so it moves exactly like today's drawings but follows the new chapters: `rizom.ai` opens with today's network map and continues with the Brain stages, `rizom.work` draws heroics, the team's shared memory, a hub, a setup and a public body, and `rizom.foundation` draws one population of members' Brains that rearranges chapter by chapter: joined without a center, a selection threaded through their articles, a ring with no one in the middle, gatherings, and the commons as the root they stand on, which founding gifts start and which holds the code, the method and the name. The Foundation is never a light among them, and the B.V. is not in it. Their specs are in [organisms.ts](../design/rizom-three-sites/organisms.ts). The team-memory science from today's homepage moves to `rizom.work`. `three-sites.css` holds the strip, the wordmark suffix, the open-decision boxes, the reading and docs layouts, the large figures, and the fixes for the two errors on the live site listed under References.

The copy is public material only: the public text of Common Sense, today's rizom.ai copy and the public parts of the Rizom angles. Anything that needs a decision first is shown as a dashed "Open decision" box, never filled in.

This plan supersedes the July 2026 consolidation target "one brain, one site" (the deleted `rizom-consolidation` plan; commit `dc6629d348` removed the `rizom-work` and `rizom-foundation` site packages). The rover-pilot separation plan lists "Splitting the Rizom platform, work, and foundation website rooms again" as a non-goal; that line is revised in rover-pilot when Phase 1 starts.

## Goal

Three sites, each speaking for one party, and no docs subdomain.

| Site               | Speaks for               | Holds                                                                                          | Accent    |
| ------------------ | ------------------------ | ---------------------------------------------------------------------------------------------- | --------- |
| `rizom.ai`         | the open-source platform | the Brain, its documentation (replacing `docs.rizom.ai`), Ask the network, the quick start     | brass     |
| `rizom.work`       | Rizom B.V.               | hub Brains, team Brains starting with the Knowledge Audit, partners, contact                   | ruby-soft |
| `rizom.foundation` | the Rizom Foundation     | Common Sense, members' writing (curated), the commons, events, founding supporters, governance | moss      |

`docs.rizom.ai` disappears: its pages move to `rizom.ai/docs/*` and `rizom.ai/guides/*` and the subdomain redirects there.

## Why split again

The July consolidation was operational: three deployments became one, with one content repo, one runtime lineage and the ATProto registry on `rizom.ai`. It was settled before the Foundation's role was written down.

Common Sense (November 2026) makes the separation itself the claim. The Foundation owns the code, the method and the Rizom name; Rizom B.V. runs hosting and client work under license and pays 25% of every engagement back; an independent board majority decides on the license, the name and the company. On one site whose main button is "Book an audit", a founding supporter reads that claim on the B.V.'s sales page. Funders fund the Foundation in its own name and should land on its own site.

Moving the commercial offer off the `.ai` domain also fits the framing: Rizom is about memory and coordination, with AI as the timing, not the product.

The cost is two more brains to run: servers, certificates, content repos and upgrades. Phase 1 starts the Foundation site small for that reason.

## Decisions

1. **Three domains, roles as in the goal table.** The platform is the commons' software and belongs to neither the sales side nor the institution, so it keeps `rizom.ai`, its subdomains, the brain card and the lexicon authority.
2. **One brain per domain.** The deploy path serves exactly one apex (plus `www` and `preview`) per brain, and a foreign domain per brain is shipped (`users/thefourth.yaml`). One brain serving three domains would need host-based routing in the site builder and multi-host proxy and TLS work; it is not pursued.
3. **One theme.** All three sites use `@rizom/theme-rizom-ai`, each with its room accent fixed (`data-room`), as the rooms do today. All three share a three-site strip at the top and a footer with one column per site.
4. **Site packages revive the old names and build on `@rizom/site-rizom-ai`.** `@rizom/site-rizom-work` and `@rizom/site-rizom-foundation` (npm-deprecated at `0.2.0-alpha.235`) are published again above that version. Each depends on `@rizom/site-rizom-ai`, as the July packages depended on `@rizom/site-rizom`, and uses its `createRizomSite`. `@rizom/site-rizom-ai` exports what they need and does not export today: the story page, the `organism` builder and a shared chrome (the bar, the three-site strip and the footer with one column per site) that takes a fixed room. The sections are mostly new, because the mockups' chapters are not today's rooms:

   | Site       | Today's sections                                          | The mockup's chapters                                          |
   | ---------- | --------------------------------------------------------- | -------------------------------------------------------------- |
   | foundation | hero, research, pullquote, chapters, support, follow      | hero, writing, mission, events, support, why                   |
   | work       | hero, problem, workshop, personas, quotes, roster, closer | hero, science, problem, hubs, teams, public, partners, contact |

   Only the row shape of `foundation:research` and `foundation:chapters` carries over, for members' writing and events; their headings were fixed in the components, so the new package has sections of its own. The `work` and `foundation` section groups move out of `@rizom/site-rizom-ai` into their own packages when their rooms leave `rizom.ai`.

5. **One content repo per brain.** `rizom-ai/rizom-work-content` and `rizom-ai/rizom-foundation-content` follow the `thefourth` precedent. Copy for the sections that carry over moves from `site-content/work/*` and `site-content/foundation/*` in `rizom-content`; copy for the new sections is written from the mockups.
6. **Docs live on `rizom.ai`.** `@rizom/site-rizom-ai` renders `doc` and `guide` entities at `/docs/<slug>` and `/guides/<slug>`; the release workflow syncs them into `rizom-content`; the docs brain is retired.
7. **Events have one calendar**, on `rizom.foundation`. The other two sites link to it.
8. **Members' writing is curated on `rizom.foundation`.** The Foundation selects; every article stays published on its author's own Brain, and the Foundation stores a pointer, never a copy (see below).
9. **Public material only** until the open decisions below close. No testimonials, client names or board names without the decision and, for clients, their consent.
10. **No pledge deadline on the site.** As on the founding-supporters page of 21 November, the public text asks for €50,000 in founding support without a date; the 31 December date stays in material for the board.
11. **The board is named.** `rizom.foundation` lists the board by name and role, the four independent members marked as such: the independent majority is part of what the site asks readers to check, and an ANBI must publish its board.
12. **The Foundation has its own voice.** The newsletter (essays and research) moves from the `rizom.ai` brain to the `rizom.foundation` brain with its subscribers, and the Foundation publishes as `@rizom.foundation` on ATProto. `@rizom.ai` stays the platform's account and the lexicon authority.
13. **American spelling on all three sites.** The angle copy, written in UK spelling, is converted when it moves.

## Open decisions before migration

Content, for Jan Hein and the board:

- prices for hub Brains, member Brains, team Brains and the monthly fee (a B.V. decision; the Knowledge Audit is €5,000);
- client references, with consent;
- which team members appear on `rizom.work`, in which roles;
- whether `rizom.ai` links its `/writing` index again (kept, unlinked, 2026-11-30).

## Members' writing on `rizom.foundation`

How a brain features a curated selection of other brains' articles is part of [cross-brain-entity-sharing.md](./cross-brain-entity-sharing.md), so it can be built and released independently of this one. Until its slice 4 ships, `rizom.foundation` features members' articles as hand-authored rows, as in Phase 1 below.

## Phases

### Phase 0 — mockups and plan (this change)

### Phase 1 — `rizom.foundation`, small, before 31 December 2026

The founding pledge round closes on 31 December, so the Foundation site goes first with only what the round needs:

1. A `@rizom/site-rizom-ai` release that exports the story page, the `organism` builder and the shared chrome (decision 4). `rizom.ai` itself looks the same after it.
2. `@rizom/site-rizom-foundation`, depending on that release, with eight chapters: the opening, members' writing as hand-authored rows (the shipped `foundation:research` row shape), the mission, events (the shipped `foundation:chapters` list), founding supporters, why a foundation, the board and how to follow. The organism has six stages; the last two chapters keep its last drawing, the commons holding the code, the method and the name. The Common Sense and founding-supporters pages are ordinary routes with schema-first sections on a new reading layout, their copy in the content repo, as in the mockups. The mockup's organism spec becomes the package's `foundation-organism.tsx`, and the `foundation` section group moves here from `@rizom/site-rizom-ai`.
3. Content repo `rizom-ai/rizom-foundation-content`.
4. rover-pilot `users/rizom-foundation.yaml`: `domainOverride: rizom.foundation`, `cloudflareZoneId`, `profileKind: organization`, `contentRepoOverride`, exact `siteOverride` pins, and `addOverride` with `site-content`, `contact`, `newsletter` and `atproto`. Its cohort has the `site` bundle and no `removeOverride` for `newsletter`: a removal wins over an addition.
5. `brains-ops cert:bootstrap --handle rizom-foundation`, `secrets:encrypt`, push, then `verify-user`.
6. Remove the Cloudflare 301 on the `rizom.foundation` zone first, then add a Cloudflare rule that redirects `rizom.ai/foundation*` to `rizom.foundation`, and drop the `/foundation` route from `aiRoutes`. In the other order the two redirects point at each other.
7. An ANBI page, on the same reading layout and linked from the board chapter and the footer, with what the status requires the Foundation to publish: name, RSIN, contact details, objective, policy plan, board composition and names, remuneration policy, a report on activities and the financial statement.
8. The Foundation sends the newsletter. The plugin is not running on the `rizom.ai` brain today (its cohort `sites-primary` removes it), and the subscribers are held by Buttondown, so nothing moves between brains: the Foundation brain gets the plugin and the Buttondown key, `newsletter` leaves `rizom-ai`'s `addOverride`, and subscribers are told once that the Foundation now sends it. `users/rizom-foundation.yaml` gets its own `atproto` block for a new `rizom.foundation` account; `rizom-ai` keeps `lexiconAuthority`.

If Phase 1 cannot ship by mid-December, the founding-supporters section goes on `rizom.ai/foundation` as a stopgap and Phase 1 follows in January.

### Phase 2 — `rizom.work`

The same steps for `@rizom/site-rizom-work`, `rizom-ai/rizom-work-content` and `users/rizom-work.yaml`, with the hub and team offer, the team offer starting with the Knowledge Audit (€5,000, three weeks, standing on its own and counted in full toward a Brain; decided 2026-11-29), the team-memory science moved in from today's homepage, contact topics `hub` and `team`, the zone 301 removed and `rizom.ai/work*` redirected to `rizom.work`. Of today's `work` sections only the opening and the problem keep their place; the science, hubs, teams, public bodies, partners and contact chapters are new. "Book an audit" leaves the `rizom.ai` bar. The mockup's organism spec becomes the package's `work-organism.tsx`.

### Phase 3 — `rizom.ai` becomes platform and docs

1. Home opens with today's network map and tells the Brain story, with "Measure. Connect. Coordinate." after the collective, as in the mockup; its organism spec joins the site package. The `/brain` route is dropped and redirects to `/`, `/ask` stays, and the team-memory science moves to `rizom.work`. `rizom.ai` takes the three-site strip and the three-column footer here.
2. `@rizom/site-rizom-ai` gains `entityDisplay` entries for `doc` (plural `docs`) and `guide`, and a `/docs` route from the `docs:doc-home-*` and `guides:guide-*` templates; the bar and footer link `/docs`.
3. rover-pilot `users/rizom-ai.yaml` adds `docs` and `guides` to `addOverride`.
4. The release workflow's "Sync docs content repo" step writes `doc/` and `guide/` into `rizom-content` instead of `doc-brain-content`.
5. `docs.rizom.ai/*` redirects to `rizom.ai/docs/*` and `/guides/*`; the docs home `/` maps to `/docs`.
6. The docs brain is offboarded and `@rizom/site-docs` is deprecated.

### Phase 4 — curated members' writing

When slice 4 of [cross-brain-entity-sharing.md](./cross-brain-entity-sharing.md) ships, its `references` section replaces Phase 1's hand-authored rows.

## Redirects

Neither the site builder nor `brains-ops` can redirect, so every row is a Cloudflare redirect rule on the zone of the "from" domain, and the route it replaces is dropped from the site package in the same phase.

| From                                | To                                        | Phase |
| ----------------------------------- | ----------------------------------------- | ----- |
| `rizom.ai/foundation*`              | `rizom.foundation`                        | 1     |
| `rizom.ai/work*`                    | `rizom.work` (`#audit` to the team offer) | 2     |
| `docs.rizom.ai/docs/*`, `/guides/*` | `rizom.ai/docs/*`, `/guides/*`            | 3     |
| `docs.rizom.ai/`                    | `rizom.ai/docs`                           | 3     |
| `rizom.ai/brain`                    | `rizom.ai/`                               | 3     |

## References to update

- **Text off the screen on phones, on the live site:** on `rizom.ai/brain` at phone width the quick start's code block is wider than the screen and the chapters column grows to fit it (445px in a 390px screen), so every chapter's text runs off the right edge. `.story .chapters` gets `min-width: 0` and the block scrolls inside itself, in `sites/rizom-ai/src/story.css`. The mockups carry the fix.
- **The reading thread runs through the footer, on the live site:** the rail is fixed to the screen at `z-index: 50` and the footer sits below it, so at the end of a story page the thread crosses the footer's wordmark and text. The footer goes above the rail and carries the page's texture. The mockups carry the fix.
- **A sentence that starts in the middle, on the live site:** the science chapter prints each dimension's name and text but not its title, so "Specialization" is followed by "And who is the only one who knows it". The mockup's text reads "Who knows what, and who is the only one who knows it"; `site-content/living-memory/science.md` in `rizom-content` gets the same.
- **A color error on the live site:** `.chapters` in `sites/rizom-ai/src/story.css` paints solid `--color-bg` over the page's `--bg-noise` texture, and `.bg-nav-fade` hides it in the bar, so beside the 1440px frame the sides look lighter. Fixed in the site package and theme by [PR #1037](https://github.com/rizom-ai/brains/pull/1037), ahead of the split: on the full grid the chapters column paints nothing and the drawing's wash fades out toward the text, and the bar's fade keeps the texture. The mockups carry the same fix in `three-sites.css`.
- `sites/rizom-ai/src/layout.tsx` footer and bar, and `rizom-content` `site-content/brain/quickstart.md` (both link `docs.rizom.ai`)
- `sites/hub` links to `rizom.ai/work` and `rizom.ai/foundation`
- `sites/rizom-ai/src/rizom/ui/ecosystem-content.ts`
- the docs brain's network node and A2A peer (`did:web:docs.rizom.ai`), and eval test cases citing `docs.rizom.ai/guides/*` (`packages/brain-cli/brain.eval.yaml`, `packages/brain-cli/test-cases/docs/`)
- `packages/brain-cli/test-apps/docs-site/brain.yaml`, `docs/roadmap.md`, and the tests that name `docs.rizom.ai` in `packages/brains-ops`, `entities/agent-discovery` and `sites/rizom-ai`
- [brand.md](../brand.md) ("one brain, one site"), `docs/architecture/package-structure.md`, `DESIGN.md`
- `TRADEMARKS.md` said the marks were held by Rizom B.V. with the intention to transfer them to the Foundation; it now says the Foundation holds them ([#1151](https://github.com/rizom-ai/brains/pull/1151))

## Validation

- Each phase starts the brain locally, triggers a site rebuild on the running app through the app command surface, and compares `dist/site-preview` with its mockup in dark, light and phone widths.
- After deploy, `verify-user` passes and every redirect is checked from the root and a deep path.
- `rizom.ai` remains the ATProto lexicon authority and card publisher; the new brains publish their own cards as `did:web:rizom.work` and `did:web:rizom.foundation`.

## Risks

- **Capacity.** Two more brains to operate while the team is small. Phase 1 stays minimal and Phase 4 waits for demand.
- **Moving the audience.** Newsletter subscribers and ATProto followers sit on `@rizom.ai` today; subscribers move with the newsletter and are told once, and followers are pointed to `@rizom.foundation` from the platform account.
- **The pledge deadline.** The stopgap in Phase 1 keeps the round from depending on a new deployment.
