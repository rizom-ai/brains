# Plan: Rizom sites — rizom.ai with the Foundation, and rizom.work

Last updated: 2026-12-01

## Status

**Two sites are live; the Foundation's pages are on `rizom.ai` and `rizom.foundation` redirects there (2026-12-01).** The November split put Rizom's web presence on three sites, one brain each. With Rizom Work on its own site, `rizom.ai` no longer sells anything, and the Foundation's pages joined it there (decided 2026-12-01). Phases 0 to 3 are done; Phase 5 is done but for the ANBI page.

Merged:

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

Deployed: `rizom.ai`'s homepage opens on "Intelligence of your own, connected to everyone else's", with a "Why a Brain" chapter beside a new drawing stage, the files drawn as a home ([#1165](https://github.com/rizom-ai/brains/pull/1165), copy in rizom-content #5), and its quick start offers a hosted Brain on request next to running it yourself. The rizom.ai mockup and `organisms.ts` show the same.

Deployed: the `rizom-foundation` brain at `rizom.foundation` (rover-pilot #368) and the `rizom-work` brain at `rizom.work` (rover-pilot #372), with content in the private `rizom-ai/rizom-foundation-content` and `rizom-ai/rizom-work-content`. `rizom.ai/foundation*` and `rizom.ai/work*` redirect to the two sites at Cloudflare.

Phase 2 is done: the homepage's "Book an audit" buttons go to `rizom.work/#teams` (rizom-content `38c6c30`). Phase 3 is done: the documentation is in `rizom-content` (`4072590`), and each release syncs it there ([#1147](https://github.com/rizom-ai/brains/pull/1147)), and shows at `rizom.ai/docs` and `/guides`; `docs.rizom.ai/*` and `rizom.ai/brain` redirect at Cloudflare, `docs.rizom.ai` on a proxied placeholder record; the docs brain is offboarded, `doc-brain-content` archived (rover-pilot #393) and `@rizom/site-docs` deprecated on npm. The brand book says one brain per site (rizom-content `f3b1a88`). The science moved to `rizom.work`, so `rizom.ai`'s science sentence is gone with it. `/writing` stays, unlinked, as the mockup has it.

Phase 5, deployed: the Foundation's home at `rizom.ai/foundation` beside its drawing, Common Sense at `/common-sense` and the founding-supporters page at `/support`, in the Foundation's moss and asking for founding support in the bar; the strip names two sites, the footer has the platform's, the Foundation's and Rizom Work's columns and names the Foundation as publisher ([#1173](https://github.com/rizom-ai/brains/pull/1173); site `0.2.0-alpha.303`, rizom-work `.244`, rover-pilot #405). `@rizom/site-rizom-foundation` left the repo, its pages part of `@rizom/site-rizom-ai`. The old `/foundation` room's copy is retired from `rizom-content` (`fb8a272`); the organization profile is named Rizom Foundation (rizom-content `e5b0afc`, rover-pilot #405). The Cloudflare rule from `rizom.ai/foundation*` to `rizom.foundation` is removed, and `rizom.foundation` redirects `/common-sense` and `/support` to the same paths on `rizom.ai` and everything else to `rizom.ai/foundation`; each path answers in one hop. The brand book says two sites (rizom-content `c8588c8`).

Step 7 is done: the `rizom-foundation` brain is offboarded and `rizom-foundation-content` archived (rover-pilot #406), `@rizom/site-rizom-foundation` is deprecated on npm, and `rizom.foundation`, `www` and `preview` stay on proxied placeholder records so the redirects keep working.

Still to do: the ANBI page, whose facts (the RSIN, an ANBI decision, the policy plan) are not yet available. Phase 1's newsletter and `@rizom.foundation` account are dropped (decision 13).

The static mockups are the visual and content contract for this plan:

- [rizom.ai](../design/rizom-three-sites/rizom-ai.html), which opens with the network map and tells the Brain story, and its [docs page](../design/rizom-three-sites/rizom-ai-docs.html)
- [rizom.work](../design/rizom-three-sites/rizom-work.html)
- [rizom.foundation](../design/rizom-three-sites/rizom-foundation.html), its [Common Sense reading page](../design/rizom-three-sites/rizom-foundation-common-sense.html) and its [founding-supporters page](../design/rizom-three-sites/rizom-foundation-support.html), the text of `~/Documents/fundraising/become-a-founding-supporter.html` of 21 November; after Phase 5 these are `rizom.ai/foundation`, `/common-sense` and `/support`

They are built from snapshots of today's live rizom.ai pages: the story layout, the rail, the room accents, the components and the built `main.css`, `story.css` and `story.js` are the live ones. Each site has a new drawing, written in the live organism format and rendered by the site's own `sites/rizom-ai/src/story/organism.tsx`, so it moves exactly like today's drawings but follows the new chapters: `rizom.ai` opens with today's network map and continues with the Brain stages, `rizom.work` draws heroics, the team's shared memory, a hub, a setup and a public body, and `rizom.foundation` draws one population of members' Brains that rearranges chapter by chapter: joined without a center, a selection threaded through their articles, a ring with no one in the middle, gatherings, and the commons as the root they stand on, which founding gifts start and which holds the code, the method and the name. The Foundation is never a light among them, and the B.V. is not in it. Their specs are in [organisms.ts](../design/rizom-three-sites/organisms.ts). `three-sites.css` holds the strip, the wordmark suffix, the open-decision boxes, the reading and docs layouts, the large figures, and the fixes for the two errors on the live site listed under References.

The copy is public material only: the public text of Common Sense, today's rizom.ai copy and the public parts of the Rizom angles. Anything that needs a decision first is shown as a dashed "Open decision" box, never filled in.

This plan supersedes the July 2026 consolidation target "one brain, one site" (the deleted `rizom-consolidation` plan; commit `dc6629d348` removed the `rizom-work` and `rizom-foundation` site packages).

## Goal

Two sites, each speaking for one party, and two redirect domains.

| Site         | Speaks for                | Holds                                                                                                                                                                                                                            | Accent                                |
| ------------ | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `rizom.ai`   | the Rizom Foundation      | the platform it holds: the Brain, its documentation, Ask the network, the quick start; and the Foundation's own pages: its home, Common Sense, members' writing (curated), events, founding supporters, the board, the ANBI page | brass; moss on the Foundation's pages |
| `rizom.work` | Rizom B.V., as Rizom Work | hub Brains, team Brains starting with the Knowledge Audit, partners, contact                                                                                                                                                     | ruby-soft                             |

`docs.rizom.ai` and `rizom.foundation` serve no site of their own: they redirect to `rizom.ai`, page by page.

## Non-goals

- A Foundation site or brain apart from `rizom.ai`. It was built and deployed in Phase 1 and is retired in Phase 5.
- `rizom.foundation` as the home with `rizom.ai` redirecting to it. Considered on 2026-12-01 and dropped: the SIDN Pioneers project names `rizom.ai` as one of its two demonstration sources and as the home of the lexicon register, and the main brain's identity is `did:web:rizom.ai`, with its agent card and network entries. The `ai.rizom.brain.*` lexicons hang on the `_lexicon.brain.rizom.ai` DNS record and would have survived either way.
- A separate ATProto account or newsletter for the Foundation.

## Why two sites

The November split separated the Foundation's claim from the B.V.'s offer: on one site whose main button was "Book an audit", a founding supporter read the Foundation's case on a sales page. That is solved by Rizom Work having its own site. What remains on `rizom.ai` is the platform, and Common Sense says the Foundation owns the code, the method and the name. A separate Foundation site would separate the institution from the commons it holds, at the cost of a third brain to run.

On one site, a funder reads Common Sense one click from the Brains the Foundation holds, and the Foundation's announcements (releases, research, events) and its software share an address. The same split runs on LinkedIn: the Rizom page speaks for the Foundation and posts the releases, the Rizom Work page speaks for the company.

## Decisions

1. **Two domains, roles as in the goal table.** `rizom.ai` speaks for the Foundation and holds the platform, its subdomains, the brain card and the lexicon authority. `rizom.foundation` is a redirect domain only.
2. **One brain per domain.** The deploy path serves exactly one apex (plus `www` and `preview`) per brain, and a foreign domain per brain is shipped (`users/thefourth.yaml`). One brain serving several domains would need host-based routing in the site builder and multi-host proxy and TLS work; it is not pursued.
3. **One theme.** Both sites use `@rizom/theme-rizom-ai` with a fixed room accent per page (`data-room`): brass on `rizom.ai`, moss on the Foundation's pages there, ruby-soft on `rizom.work`. Both share a strip at the top that names the two sites and a footer with one column per site.
4. **Site packages.** `@rizom/site-rizom-ai` takes back the Foundation's home, its organism, its sections and the reading layout from `@rizom/site-rizom-foundation`, which is deprecated on npm once `rizom.ai` ships them. `@rizom/site-rizom-work` depends on `@rizom/site-rizom-ai` and uses its `createRizomSite` and shared chrome, as today.
5. **One content repo per brain.** `rizom-content` for `rizom.ai`, now also holding the Foundation's copy, and `rizom-ai/rizom-work-content` for `rizom.work`. `rizom-ai/rizom-foundation-content` is archived after the switch.
6. **Docs live on `rizom.ai`.** `@rizom/site-rizom-ai` renders `doc` and `guide` entities at `/docs/<slug>` and `/guides/<slug>`; the release workflow syncs them into `rizom-content`; the docs brain is retired.
7. **The homepage keeps the Brain story.** `rizom.ai/` stays as [#1165](https://github.com/rizom-ai/brains/pull/1165) has it. The Foundation's home is `rizom.ai/foundation`, with `/common-sense`, `/support` and `/anbi` beside it. The bar links the Foundation, and the footer names it as the site's publisher.
8. **The `rizom.ai` brain speaks as the Foundation.** Its organization profile is named "Rizom Foundation", website `https://rizom.ai`; the name appears on its card in the network, in its agent card and in the site's metadata.
9. **Events have one calendar**, on `rizom.ai/foundation`. `rizom.work` links to it.
10. **Members' writing is curated on `rizom.ai/foundation`.** The Foundation selects; every article stays published on its author's own Brain, and the Foundation stores a pointer, never a copy (see below).
11. **Public material only** until the open decisions below close. No testimonials, client names or board names without the decision and, for clients, their consent.
12. **No pledge deadline on the site.** As on the founding-supporters page of 21 November, the public text asks for €50,000 in founding support without a date; the 31 December date stays in material for the board.
13. **One voice, no new account.** The newsletter (essays and research) stays on the `rizom.ai` brain, which runs the plugin, and the organization's ATProto account `did:plc:oehciuqunzskplljt3qnnncw` stays its account and the lexicon authority. No `@rizom.foundation` account is created.
14. **The board is named.** `rizom.ai/foundation` lists the board by name and role, the four independent members marked as such: the independent majority is part of what the site asks readers to check, and an ANBI must publish its board.
15. **American spelling on both sites.** The angle copy, written in UK spelling, is converted when it moves.

## Open decisions before migration

Content, for Jan Hein and the board:

- prices for hub Brains, member Brains, team Brains and the monthly fee (a B.V. decision; the Knowledge Audit is €5,000);
- client references, with consent;
- which team members appear on `rizom.work`, in which roles;
- whether `rizom.ai` links its `/writing` index again (kept, unlinked, 2026-11-30).

## Members' writing on the Foundation's home

How a brain features a curated selection of other brains' articles is part of [cross-brain-entity-sharing.md](./cross-brain-entity-sharing.md), so it can be built and released independently of this one. Until its slice 4 ships, the Foundation's home features members' articles as hand-authored rows, as built in Phase 1.

## Phases

### Phase 0 — mockups and plan: done

### Phase 1 — `rizom.foundation`: done, retired in Phase 5

`@rizom/site-rizom-foundation` with its home, Common Sense and founding-supporters pages, its content repo and the `rizom-foundation` brain at `rizom.foundation` (rover-pilot #368), with `rizom.ai/foundation*` redirecting there. The ANBI page, the newsletter and the `@rizom.foundation` account were not built; the ANBI page moves to Phase 5, the other two are dropped (decision 13).

### Phase 2 — `rizom.work`: done

### Phase 3 — `rizom.ai` becomes platform and docs: done

### Phase 4 — curated members' writing

When slice 4 of [cross-brain-entity-sharing.md](./cross-brain-entity-sharing.md) ships, its `references` section replaces the hand-authored rows on `rizom.ai/foundation`.

### Phase 5 — the Foundation folds into `rizom.ai`

1. `@rizom/site-rizom-ai` gains the routes `/foundation`, `/common-sense`, `/support` and `/anbi`. `/foundation` is today's `rizom.foundation` home with its chapters and drawing, in the moss room; the other three use the reading layout. The home, its organism, its sections and the reading layout move from `@rizom/site-rizom-foundation`. The strip and footer of both site packages name two sites, the bar links the Foundation, and the footer names it as the publisher.
2. The ANBI page, linked from the board chapter and the footer, with what the status requires the Foundation to publish: name, RSIN, contact details, objective, policy plan, board composition and names, remuneration policy, a report on activities and the financial statement.
3. The Foundation's copy moves from `rizom-foundation-content` into `rizom-content`.
4. rover-pilot `users/rizom-ai.yaml`: the new `siteOverride` pins and `anchorProfile.name: Rizom Foundation`. `users/rizom-work.yaml` gets the `@rizom/site-rizom-work` release with the two-site chrome.
5. Release and deploy, then check the four pages on `rizom.ai`'s preview and production before any redirect changes.
6. Switch the redirects in this order: first remove the Cloudflare rule that sends `rizom.ai/foundation*` to `rizom.foundation`, so `rizom.ai/foundation` serves its page; then, on the `rizom.foundation` zone, redirect `/common-sense` and `/support` to the same paths on `rizom.ai` and everything else to `rizom.ai/foundation`. In the other order the two redirects point at each other.
7. Offboard the `rizom-foundation` brain in rover-pilot, archive `rizom-foundation-content` and deprecate `@rizom/site-rizom-foundation` on npm.

Nothing waits for the pledge round: the founding-supporters page serves on `rizom.ai` before `rizom.foundation` redirects, and every link to `rizom.foundation` keeps working.

## Redirects

Neither the site builder nor `brains-ops` can redirect, so every row is a Cloudflare redirect rule on the zone of the "from" domain, and the route it replaces is dropped from the site package in the same phase.

| From                                | To                                        | Phase           |
| ----------------------------------- | ----------------------------------------- | --------------- |
| `rizom.ai/foundation*`              | `rizom.foundation`                        | 1, removed in 5 |
| `rizom.ai/work*`                    | `rizom.work` (`#audit` to the team offer) | 2               |
| `docs.rizom.ai/docs/*`, `/guides/*` | `rizom.ai/docs/*`, `/guides/*`            | 3               |
| `docs.rizom.ai/`                    | `rizom.ai/docs`                           | 3               |
| `rizom.ai/brain`                    | `rizom.ai/`                               | 3               |
| `rizom.foundation/common-sense`     | `rizom.ai/common-sense`                   | 5               |
| `rizom.foundation/support`          | `rizom.ai/support`                        | 5               |
| `rizom.foundation/*`                | `rizom.ai/foundation`                     | 5               |

## References to update

For Phase 5:

- `sites/hub` links `rizom.foundation`; it links `rizom.ai/foundation`
- the strip and footer in `@rizom/site-rizom-ai`'s shared chrome, used by both sites
- `sites/rizom-ai/src/rizom/ui/ecosystem-content.ts`
- [brand.md](../brand.md) and the brand book in `rizom-content` ("one practice, three faces, three sites"): two sites, the platform and the Foundation on one
- [cross-brain-entity-sharing.md](./cross-brain-entity-sharing.md) and [the roadmap](../roadmap.md), which name `rizom.foundation` as the Foundation's site
- outside the repo: the Rizom LinkedIn page's website and button and the Chair entry on the founder's profile link `rizom.foundation`; they keep working through the redirect and move to `rizom.ai/foundation`

Done in Phases 1 to 3:

- **Text off the screen on phones, on the live site:** on `rizom.ai/brain` at phone width the quick start's code block is wider than the screen and the chapters column grows to fit it (445px in a 390px screen), so every chapter's text runs off the right edge. `.story .chapters` gets `min-width: 0` and the block scrolls inside itself, in `sites/rizom-ai/src/story.css`. The mockups carry the fix.
- **The reading thread runs through the footer, on the live site:** the rail is fixed to the screen at `z-index: 50` and the footer sits below it, so at the end of a story page the thread crosses the footer's wordmark and text. The footer goes above the rail and carries the page's texture. The mockups carry the fix.
- **A sentence that starts in the middle, on the live site:** the science chapter prints each dimension's name and text but not its title, so "Specialization" is followed by "And who is the only one who knows it". The mockup's text reads "Who knows what, and who is the only one who knows it"; `site-content/living-memory/science.md` in `rizom-content` gets the same.
- **A color error on the live site:** `.chapters` in `sites/rizom-ai/src/story.css` paints solid `--color-bg` over the page's `--bg-noise` texture, and `.bg-nav-fade` hides it in the bar, so beside the 1440px frame the sides look lighter. Fixed in the site package and theme by [PR #1037](https://github.com/rizom-ai/brains/pull/1037), ahead of the split: on the full grid the chapters column paints nothing and the drawing's wash fades out toward the text, and the bar's fade keeps the texture. The mockups carry the same fix in `three-sites.css`.
- `sites/rizom-ai/src/layout.tsx` footer and bar, and `rizom-content` `site-content/brain/quickstart.md` (both link `docs.rizom.ai`)
- the docs brain's network node and A2A peer (`did:web:docs.rizom.ai`), and eval test cases citing `docs.rizom.ai/guides/*` (`packages/brain-cli/brain.eval.yaml`, `packages/brain-cli/test-cases/docs/`)
- `packages/brain-cli/test-apps/docs-site/brain.yaml`, `docs/roadmap.md`, and the tests that name `docs.rizom.ai` in `packages/brains-ops`, `entities/agent-discovery` and `sites/rizom-ai`
- `docs/architecture/package-structure.md`, `DESIGN.md`
- `TRADEMARKS.md` said the marks were held by Rizom B.V. with the intention to transfer them to the Foundation; it now says the Foundation holds them ([#1151](https://github.com/rizom-ai/brains/pull/1151))

## Validation

- Each phase starts the brain locally, triggers a site rebuild on the running app through the app command surface, and compares `dist/site-preview` with its mockup in dark, light and phone widths. For Phase 5 that is the `rizom-ai` brain, with `/foundation`, `/common-sense` and `/support` compared with the `rizom.foundation` mockups.
- After deploy, `verify-user` passes and every redirect is checked from the root and a deep path. After Phase 5, each `rizom.foundation` path redirects once, with no loop, to a page that answers 200.
- `rizom.ai` remains the ATProto lexicon authority and card publisher, and its card carries the name "Rizom Foundation"; `rizom.work` publishes its own card as `did:web:rizom.work`.

## Risks

- **Capacity.** Three brains run today; Phase 5 brings it to two.
- **Moving a live page during the pledge round.** The founding-supporters page moves while the round is open. The switch order in Phase 5 keeps it reachable throughout, and the redirect keeps every printed and emailed link working.
- **The address bar.** Some funders and ANBI readers expect a foundation at its own address. `rizom.foundation` still works in print and email, and `rizom.ai/foundation` names the Foundation in its title, bar and footer.
