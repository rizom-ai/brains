# @rizom/site-rizom-ai

The site of `rizom.ai`: the Rizom Foundation's own site. The homepage is the Foundation's home, beside `/common-sense`, `/support`, `/writing` and `/events`; the documentation is the docs brain's, at `docs.rizom.ai`. Every page carries one bar (by default Foundation, Hubs, Ask, Method, Writing and the code on GitHub) and asks for founding support, and the footer names the Foundation as publisher. `@rizom/site-rizom-work` builds `rizom.work`, the site of Rizom Work, on this package's `createRizomSite` and shared chrome.

## Decisions

- **Two sites, two parties.** `rizom.ai` speaks for the Foundation and holds the platform, its subdomains, the brain card and the lexicon authority; `rizom.work` speaks for Rizom Work. `rizom.foundation` is a redirect domain only. `rizom.ai` stays the home, not `rizom.foundation`: the SIDN Pioneers project names it as a demonstration source and the home of the lexicon register, and the main brain's identity is `did:web:rizom.ai`.
- **The docs are their own brain.** `docs.rizom.ai` runs a docs brain on `@rizom/site-docs`, from `rizom-ai/doc-brain-content`, which the release workflow syncs: a technical agent apart from the Foundation's, which asks it over A2A. `rizom.ai` links there and builds no docs pages.
- **One brain per domain.** The deploy path serves one apex (plus `www` and `preview`) per brain; serving several domains from one brain would need host-based routing and multi-host proxy and TLS work, and is not pursued. Content repos: `rizom-content` for `rizom.ai`, including the Foundation's copy, and `rizom-ai/rizom-work-content` for `rizom.work`.
- **One theme, distinct stories.** Both sites use `@rizom/theme-rizom-ai`. The homepage opens with the fourteen Brains apart and keeps the Foundation's drawing through governance; the board and the closing newsletter section use the full reading width. Work has its own seven-stage drawing. `rizom.work` carries a strip naming both sites and a footer column for each party; `rizom.ai` has neither, so the Foundation's site sends no one to the company.
- **The brain speaks as the Foundation.** Its organization profile is "Rizom Foundation" with website `https://rizom.ai`, on its network card, its agent card and the site's metadata. Its monthly newsletter and its ATProto account `did:plc:oehciuqunzskplljt3qnnncw` are the Foundation's; there is no separate Foundation account or newsletter.
- **One calendar, curated writing.** Events live at `/events`, and `rizom.work` links there. `/writing` shows the Foundation's essays beside members' writing it selects: every piece stays on its author's own brain, and the site reads the brain's references to it through `src/writing-datasource.ts`, never a copy.
- **The method.** `/method` starts from `src/method/copy.ts`. The brain keeps its four sections in `site-content/method/`. For an existing site, add Method → `/method` to the saved menu in Studio. The six answers stay in the tab. Only an explicit request for an introduction uses the `contact` plugin at `/contact`, sending the visitor’s name and email with a fixed request for a Knowledge Audit facilitator.
- **Hubs and the challenge form.** `/hubs` tells the method for a hub and starts from `src/hubs/copy.ts`; the brain keeps its five sections in `site-content/hubs/`. It is drawn on the Method page's sections, check, script and stylesheet (`src/method`), with its own figure (`src/hubs/figure.tsx`). For an existing site, add Hubs → `/hubs` to the saved menu and "Hubs and networks" to the saved footer in Studio. Both of its requests are contact requests at `/contact`: "Ask for a Knowledge Audit" opens the contact form with the request as the start of the message, and `/challenge` sends the name and email with a message that opens with the organization, since a contact request keeps a name, an email and a message.
- **The pledge.** `/support` starts from `supportParts` in `src/foundation/reading-copy.ts`, on the `support:*` templates. Its form is a contact request too: the script it shares with the Method page (`/method.js`) asks `/contact` for a token and sends the name, the email and one message, which opens with who the visitor writes for and their fund or organization. `/contact` accepts no other fields and no post without its token, so until the script runs the form stays closed and a link to `/contact` stands in its place.
- **Public material only.** No testimonials or client names without a decision and, for clients, their consent. The board is named on the homepage, the independent members marked as such. American spelling on both sites.

## Redirects

Neither the site builder nor `brains-ops` redirects, so each row is a Cloudflare redirect rule on the zone of the "from" domain; `rizom.foundation`, its `www` and `preview` stay on proxied placeholder records so the rules keep working.

| From                                    | To                                        |
| --------------------------------------- | ----------------------------------------- |
| `rizom.ai/work*`                        | `rizom.work` (`#audit` to the team offer) |
| `rizom.ai/docs*`, `rizom.ai/guides*`    | `docs.rizom.ai/docs*`, `/guides*`         |
| `rizom.ai/brain`, `rizom.ai/foundation` | `rizom.ai/`                               |
| `rizom.foundation/common-sense`         | `rizom.ai/common-sense`                   |
| `rizom.foundation/support`              | `rizom.ai/support`                        |
| `rizom.foundation/*`                    | `rizom.ai`                                |
