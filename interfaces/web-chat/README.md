# Web chat interface

`@brains/web-chat` provides the guest-facing Web Chat surface at `/ask` and
owns the shared Chat HTTP APIs. Native authenticated Chat is hosted by Studio
at `/chat`; the two presentations share the transport contract without sharing
browser components. Web Chat has no operator browser app. Paths that previously
served it redirect with `303` to Studio's `/chat`, which owns authentication;
without Studio they return `404`. Guest-origin Ask remains a guest surface even
for signed-in owners.

## Check Chat after deployment

Use the current web process only, from its start. From the repository root, pass the fixed outcome markers, not private logs or cookies:

```sh
docker logs "$WEB_CONTAINER" 2>&1 | grep -Eo 'studio-chat-read (sessions|history|draft|canvas) (ok|partial|failed)' | bun scripts/verify-chat-deployment.ts https://brain.example
```

The check verifies the public login redirect and rejection of anonymous session and continuity requests. It also checks the latest outcome for each signed-in read: listing sessions, reading conversation history, reading a draft and restoring canvas state. The server logs the first outcome and changes only, without identifiers, titles, text or exception details. A partial list or server failure fails the check (exit 1). Missing evidence, including a quiet deployment or disabled info logs, means **not observed** (exit 2), never success. Exit 0 requires all four successful reads and the public access checks. The reads can come from different sessions. This is not a check of writes or assistant execution.

## Public boundary

`@rizom/brain/chat` owns the supported browser-safe domain schemas, paths, and
fetch-injected transport client. This package's route handlers and standalone
transport consume that canonical contract. The React application, AI SDK
adapters, query cache, active-conversation state, routing, browser storage,
copy, and styles remain private Web Chat presentation logic and are not
re-exported from `@rizom/brain`.

## Audience boundary

- Studio Chat is limited to Trusted and Admin actors;
- anonymous visitors chat only through guest Ask, and only while the brain's budget has money left;
- when guest policy does not apply, `/ask` redirects to Studio Chat (or returns `404` without Studio).

## Optional network consultation on Ask

Set `networkConsultation: true` in the `web-chat` configuration to offer a
separate account action in the mounted `/ask` box. It defaults off. This needs
browser auth, agent discovery, A2A and a working guest policy. The site origin
only (not preview) can request a review. Ordinary turns remain guest turns,
even for an owner. There is no new signup, Studio grant or guest messaging tool.

The existing screening call can suggest a second opinion. Only an admitted,
settled, screened question with a matching public, approved specialist can
lead to an offer. Sign in with an existing active local account, then review the
exact message and all selected domains. A changed question must be asked
locally again for fresh screening and routing. The server keeps offers in
memory for ten minutes, with up to three reviews of two minutes each. A send
consumes the offer before dispatch. Restarting cannot replay it. Each peer is
asked once as a public caller, never with the site's trusted Brain credentials.

The separate account conversation records review and outcome until the guest
policy’s idle interval has elapsed from review creation, without renewal. It
is excluded from chat listings, memory tracking and FAQ capture. The visitor's
local answer, history and FAQ evidence do not absorb those messages. Deleting
the guest conversation does not erase account records or copies held by peers.

## Budget-managed guest chat

With guest configuration omitted, the runtime derives its origins from deployment
context: the site itself and, when it has its own host, its preview. One set of
limits covers both. Guest chat spends from the brain's one budget for calls
made for other people, kept by `@brains/public-spend` and set in Studio under
Brain → Spending. It is open exactly while that budget is set and has money
left, and the guest profile is ready; there is no separate switch. Existing
`guest: false` blocks this; `guest: local-test` remains a separate
loopback-only test convention.

`/ask` and the guest assets are served once a budget is set; with none, `/ask`
redirects to Studio Chat. The Ask box record and the public Ask door follow the
budget: the guest-maintenance daemon checks it every minute and, when the door
opened or closed, rewrites the record and asks the site builder to build every
built site again, so the homepage Ask box appears or goes with it. A budget that
cannot be read changes nothing.

Each answer holds its cap on the brain's budget while it runs and is charged what
it measurably cost, or the cap when that cannot be measured. A visitor who leaves
stops only the delivery: the answer is finished and charged as measured. A turn
that fails reports what its finished calls cost.

A visitor is a cookie, which costs nothing to forget, so one network's questions,
running answers, browser sessions and share of the monthly budget are limited
too (`createDefaultGuestPolicy`). The network is the visitor's address as the
host resolved it (IPv4 /24, IPv6 /64), kept only as a digest. A local address is
that of a proxy `http.proxy` does not name, so it has no limits of its own: only
the visitor's and the site's hold. A budget set for
guest chat before the brain had one becomes the brain's, with the month's
charge. Background generation and indexing are accounted separately.

Only declared guest routes and their presentation assets are served; each host
accepts guest requests only from its own pages. Management and other APIs stay
excluded on preview. Guest credentials are HttpOnly cookies; optional
conversation locators use sessionStorage, not transcript storage. Closing a tab
can lose its locators; this is not automatic credential or locator recovery.

## Public page composition

The installed site owns `/ask` chrome. After guest admission, Web Chat returns a
`SitePageResponse`: the HTTP host can serve the generated page at the same path from
that host's active site output, retaining the handler's cache policy. Denials,
redirects and ordinary authenticated responses never delegate to site output.
Apps without a generated Ask page retain a headerless standalone fallback.

The site page mounts the shared guest app using `data-web-chat-root`,
`data-guest-chat` and `data-chat-api-path="/api/chat/guest"`, plus the existing
`/ask/assets/ask.js`, `ask.css` and scoped `page.css`. The site's own layout and
runtime supply navigation, fonts, theme switching and footer. This does not
change guest API admission or authorize production-page publication.

## Authored Ask content and the dashboard tab

The `ask-content` singleton is the shared source of welcome copy and suggested
questions for `/ask`, the Brain-page box and the dashboard. Its markdown body is
the introduction; optional `title` and `topics` frontmatter provide the heading
and editable topic buttons. Store it at `ask-content/ask-content.md` in the
content directory, with `visibility: public`. Missing, private or malformed
content produces no welcome or topics. It is not a system prompt or policy.

Each guest question is screened before it is answered: one call on the guest
model judges it against the site's scope: the brain's public topic titles,
which the topics plugin answers on `topics:public-titles`, and the
`ask-content` introduction. A question that is
off topic, abusive, an injection attempt or harmful gets the optional
`refusal` line instead of an answer, or a neutral line when the site wrote
none. The Studio guest chat monitor counts screened-out questions by
category, and answers given unscreened because the judgment failed.

The guest bootstrap response delivers this bounded presentation after the
existing admission checks. Privacy, provider, retention and expiry information
still come from runtime policy. No host page supplies fallback chat copy.

An owner can show the public dashboard tab with:

```yaml
plugins:
  dashboard:
    ask: true
```

This setting defaults to false and requires Web Chat to be installed. It only
controls visibility: it does not enable guest access or replenish limits. The
shared Web Chat UI mounts once when the tab is first selected; switching tabs
preserves its draft and conversation. Full Ask uses the existing same-origin
owned locator and never replays a question on navigation.

Existing Brain-page `hero.chat` copy is no longer consumed. Move approved welcome
and topics into the dedicated entity before publishing the new presentation;
do not copy old privacy or retention text into authored welcome content. No
automatic migration, generated welcome or hosted content write is performed.

## Build

`bun run build` invokes `scripts/build-ui.ts`, which owns the browser target, ESM output, minification, source maps, React deduplication, and compile-time StyleX extraction through `Bun.build`. It emits only the three guest bundles: `guest`, `ask`, and `dashboard`, each with JavaScript and static CSS. The build removes stale `app.js`/`app.css` outputs; those operator asset routes are no longer registered. Web Chat has no second Vite build path.

Buttons, fields, selects, dialogs, and menus reuse `@brains/app-ui-react`, the same token-driven control vocabulary as Studio. Web Chat keeps its conversation-specific composition and AI elements local.

## State ownership

Guest conversation, history, send and recovery state remain in `GuestApp` and
its guest hooks. Credentials and locators follow the boundaries above; guest
access never becomes an operator session. Studio owns operator browser state,
including session selection, uploads, approvals, rename, archive and confirmed
permanent deletion. Both use the existing Web Chat API and conversation service.

## Shared chats

A chat is its owner's alone, admins included, until the owner shares it with
the team, a people group or certain people (`sharedWith` in its metadata).
A chat from before chats had owners stays the admins'.

- **Reading:** they read it from the beginning and go on with it under their own
  names. Access is checked on every request, so ending the sharing, or leaving
  the group, closes the chat at once. Only the owner shares, renames, archives
  or deletes it.
- **What stays with the owner:** an answer that may hold what the team cannot
  see, with its question. An admin's answer records whether everything it was
  made from is the team's to read (`answerLevel`, `shell/ai-service/src/answer-level.ts`).
  Only records read with `system_search`, `system_get` and `system_list` can
  show that. Any other tool leaves the answer with the owner, and so does an
  earlier answer it could repeat. An answer without that record counts at the
  level it was given at. The owner sees which ones these are; the others are not
  told, in the history, the title, the search or the model's own view.
- **New answers** keep to what the team may see, whoever asks
  ([Interface Setup](../../docs/interface-setup.md#what-the-brain-shows-in-a-shared-place)).

## Inbox conversations

Studio owns the **Chat** interaction and universal Inbox **Discuss in chat**
follow-up, registered only when web-chat is installed. The follow-up opens an
actor-owned context session at `/chat`; the bounded source locator remains
inspectable after reload. Web Chat re-authorizes source detail on each request,
frames it as untrusted transient context, and never persists or returns the
source body. Browser-supplied `inboxContext` is rejected by the request schema.

The old one-shot prefill and its detach button are intentionally retired.
Inbox-linked conversations retain their item; start a new conversation for a
different topic. This changes no Inbox item and grants no new guest capability.
