# Plan: Rizom sites — rizom.ai with the Foundation, and rizom.work

Last updated: 2026-12-05

## Status

**Two sites are live: `rizom.ai` for the Foundation and the platform it holds, and `rizom.work` for Rizom Work. `rizom.foundation` and `docs.rizom.ai` redirect to `rizom.ai` (decided 2026-12-01).** What remains is the ANBI page, whose facts (the RSIN, an ANBI decision, the policy plan) are not yet available, and the content decisions listed below.

`rizom.ai`'s homepage tells the Brain story, and the documentation shows at `/docs` and `/guides`, synced into `rizom-content` by each release. The Foundation's pages are part of `@rizom/site-rizom-ai` ([#1173](https://github.com/rizom-ai/brains/pull/1173)): its home at `/foundation` in the moss room, Common Sense at `/common-sense`, the founding-supporters page at `/support`, the Foundation's and its members' writing at `/writing` and one calendar at `/events` ([#1196](https://github.com/rizom-ai/brains/pull/1196)). Every page carries one bar (Docs, Ask, Writing, Events and Foundation), with no strip naming `rizom.work` and no Rizom Work column in the footer ([#1198](https://github.com/rizom-ai/brains/pull/1198)). The footer's signup offers the monthly newsletter ([#1208](https://github.com/rizom-ai/brains/pull/1208)). The `rizom-foundation` and docs brains are offboarded, their content repos archived and their site packages deprecated on npm.

The static mockups in [`docs/design/rizom-three-sites/`](../design/rizom-three-sites/) were the visual and content contract for the split. The `rizom-foundation*.html` mockups are the pages now at `rizom.ai/foundation`, `/common-sense` and `/support`.

## Goal

Two sites, each speaking for one party, and two redirect domains.

| Site         | Speaks for                | Holds                                                                                                                                                                                                                                         | Accent                                |
| ------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `rizom.ai`   | the Rizom Foundation      | the platform it holds: the Brain, its documentation, Ask the network, the quick start; and the Foundation's own pages: its home, Common Sense, writing with members' writing (curated), events, founding supporters, the board, the ANBI page | brass; moss on the Foundation's pages |
| `rizom.work` | Rizom B.V., as Rizom Work | hub Brains, team Brains starting with the Knowledge Audit, partners, contact                                                                                                                                                                  | ruby-soft                             |

`docs.rizom.ai` and `rizom.foundation` serve no site of their own: they redirect to `rizom.ai`, page by page.

## Non-goals

- A Foundation site or brain apart from `rizom.ai`. It was built in November and retired on 2026-12-01.
- `rizom.foundation` as the home with `rizom.ai` redirecting to it. Considered on 2026-12-01 and dropped: the SIDN Pioneers project names `rizom.ai` as one of its two demonstration sources and as the home of the lexicon register, and the main brain's identity is `did:web:rizom.ai`, with its agent card and network entries.
- A separate ATProto account or newsletter for the Foundation.

## Why two sites

The November split separated the Foundation's claim from the B.V.'s offer: on one site whose main button was "Book an audit", a founding supporter read the Foundation's case on a sales page. That is solved by Rizom Work having its own site. What remains on `rizom.ai` is the platform, and Common Sense says the Foundation owns the code, the method and the name. A separate Foundation site would separate the institution from the commons it holds, at the cost of a third brain to run.

On one site, a funder reads Common Sense one click from the Brains the Foundation holds, and the Foundation's announcements (releases, research, events) and its software share an address. The same split runs on LinkedIn: the Rizom page speaks for the Foundation and posts the releases, the Rizom Work page speaks for the company.

## Decisions

1. **Two domains, roles as in the goal table.** `rizom.ai` speaks for the Foundation and holds the platform, its subdomains, the brain card and the lexicon authority. `rizom.foundation` is a redirect domain only.
2. **One brain per domain.** The deploy path serves exactly one apex (plus `www` and `preview`) per brain. One brain serving several domains would need host-based routing in the site builder and multi-host proxy and TLS work; it is not pursued.
3. **One theme.** Both sites use `@rizom/theme-rizom-ai` with a fixed room accent per page (`data-room`): brass on `rizom.ai`, moss on the Foundation's pages there, ruby-soft on `rizom.work`. `rizom.work` carries a strip naming both sites and a footer column for each party. `rizom.ai` has no strip and no Rizom Work column, so the Foundation's site sends no one to the company.
4. **Site packages.** `@rizom/site-rizom-ai` holds the platform and the Foundation's pages. `@rizom/site-rizom-work` depends on it and uses its `createRizomSite` and shared chrome.
5. **One content repo per brain.** `rizom-content` for `rizom.ai`, including the Foundation's copy, and `rizom-ai/rizom-work-content` for `rizom.work`.
6. **Docs live on `rizom.ai`.** `@rizom/site-rizom-ai` renders `doc` and `guide` entities at `/docs/<slug>` and `/guides/<slug>`, and the release workflow syncs them into `rizom-content`.
7. **The homepage keeps the Brain story.** The Foundation's home is `rizom.ai/foundation`, with `/common-sense`, `/support`, `/writing`, `/events` and `/anbi` beside it. The footer names the Foundation as the site's publisher.
8. **The `rizom.ai` brain speaks as the Foundation.** Its organization profile is named "Rizom Foundation", website `https://rizom.ai`; the name appears on its card in the network, in its agent card and in the site's metadata.
9. **Events have one calendar**, at `rizom.ai/events`. `rizom.work` links to it.
10. **Members' writing is curated at `rizom.ai/writing`**, beside the Foundation's own essays and presentations. The Foundation selects; every article stays published on its author's own Brain, and the Foundation stores a pointer, never a copy. The page reads those pointers from the brain's references ([cross-brain-entity-sharing.md](./cross-brain-entity-sharing.md)) through the site's own writing data source.
11. **Public material only** until the open decisions below close. No testimonials, client names or board names without the decision and, for clients, their consent.
12. **No pledge deadline on the site.** The public text asks for €50,000 in founding support without a date; the 31 December date stays in material for the board.
13. **One voice, no new account.** The monthly newsletter stays on the `rizom.ai` brain, which runs the plugin, and the organization's ATProto account `did:plc:oehciuqunzskplljt3qnnncw` stays its account and the lexicon authority. No `@rizom.foundation` account is created.
14. **The board is named.** `rizom.ai/foundation` lists the board by name and role, the four independent members marked as such: the independent majority is part of what the site asks readers to check, and an ANBI must publish its board.
15. **American spelling on both sites.**

## Open decisions

Content, for Jan Hein and the board:

- prices for hub Brains, member Brains, team Brains and the monthly fee (a B.V. decision; the Knowledge Audit is €5,000);
- client references, with consent; and
- which team members appear on `rizom.work`, in which roles.

## The ANBI page

`@rizom/site-rizom-ai` gains `/anbi` in the reading layout, linked from the board chapter and the footer, with what the status requires the Foundation to publish: name, RSIN, contact details, objective, policy plan, board composition and names, remuneration policy, a report on activities and the financial statement. The copy goes in `rizom-content`. It waits for the RSIN, the ANBI decision and the policy plan; until then the Foundation's pages say it is applying for recognition.

## Redirects

Neither the site builder nor `brains-ops` can redirect, so every row is a Cloudflare redirect rule on the zone of the "from" domain. `rizom.foundation`, its `www` and `preview` stay on proxied placeholder records so the rules keep working.

| From                                | To                                        |
| ----------------------------------- | ----------------------------------------- |
| `rizom.ai/work*`                    | `rizom.work` (`#audit` to the team offer) |
| `docs.rizom.ai/docs/*`, `/guides/*` | `rizom.ai/docs/*`, `/guides/*`            |
| `docs.rizom.ai/`                    | `rizom.ai/docs`                           |
| `rizom.ai/brain`                    | `rizom.ai/`                               |
| `rizom.foundation/common-sense`     | `rizom.ai/common-sense`                   |
| `rizom.foundation/support`          | `rizom.ai/support`                        |
| `rizom.foundation/*`                | `rizom.ai/foundation`                     |

## Validation

- Start the `rizom-ai` brain locally, trigger a site rebuild on the running app through the app command surface, and check `/anbi` in `dist/site-preview` in dark, light and phone widths.
- After deploy, `verify-user` passes, `/anbi` answers 200 on production, and the board chapter and footer link it.

## Risks

- **The address bar.** Some funders and ANBI readers expect a foundation at its own address. `rizom.foundation` still works in print and email, and `rizom.ai/foundation` names the Foundation in its title, bar and footer.
