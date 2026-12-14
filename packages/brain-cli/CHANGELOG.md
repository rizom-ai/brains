# @rizom/brain

## 0.2.0-alpha.1023

### Patch Changes

- [#1489](https://github.com/rizom-ai/brains/pull/1489) [`46eec78`](https://github.com/rizom-ai/brains/commit/46eec78f15d95e670f33b5970236c292dc768b50) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose models by task and connect providers without leaving Studio’s Models page. Review data sharing and search rebuilds before saving. Supervised Brains with `ownerModels.allowRestart` can apply saved changes by restarting web and worker together.

## 0.2.0-alpha.1022

### Patch Changes

- [#1482](https://github.com/rizom-ai/brains/pull/1482) [`d63a55a`](https://github.com/rizom-ai/brains/commit/d63a55ab5a003e1a53b6228d1f9033dbd71078b1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain's agent reads the Inbox with its own tool, `unified-inbox_list`: the open and high-urgency counts per source and a page of items, each with its source and item ids and the actions its source offers, never an item's original text. Asked for the Inbox, the agent no longer has to find it among the Studio workspaces first.

  A tool called over MCP or by the brain's agent now parses its input once: a transform in a tool's input schema no longer runs twice.

- [#1488](https://github.com/rizom-ai/brains/pull/1488) [`dbd6fd0`](https://github.com/rizom-ai/brains/commit/dbd6fd09885ae5958c2a98ea6d0e1cd37dda4cf4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain/services` exports `defineRead` and `ReadDefinition`. A service declares what the brain's agent can read about its work, binds it in the new `operations` slot, and the agent is offered it as the tool `<package id>_<name>` at the read's permission, run as the caller.

## 0.2.0-alpha.1021

### Patch Changes

- [#1486](https://github.com/rizom-ai/brains/pull/1486) [`3987c2c`](https://github.com/rizom-ai/brains/commit/3987c2c7143f1f9190dd14085ef73e2675d47918) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect AI providers in Studio and select operator-approved models for the next full restart. Model changes are shared by the web process and its workers. Embedding changes require explicit confirmation and show search indexing progress.

## 0.2.0-alpha.1020

No changes in this release.

## 0.2.0-alpha.1019

### Patch Changes

- [#1483](https://github.com/rizom-ai/brains/pull/1483) [`69f451a`](https://github.com/rizom-ai/brains/commit/69f451abdf85faa4e62784b3d98be576de990dee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choose Lettermint, Resend or an operator-approved SMTP relay for outgoing email in Studio. Test authentication without sending mail. Existing deployments retain control of their senders and explicitly select any new provider options.

## 0.2.0-alpha.1018

No changes in this release.

## 0.2.0-alpha.1017

No changes in this release.

## 0.2.0-alpha.1016

No changes in this release.

## 0.2.0-alpha.1015

### Patch Changes

- [#1475](https://github.com/rizom-ai/brains/pull/1475) [`18e42a5`](https://github.com/rizom-ai/brains/commit/18e42a5406e36cd1b270733a2457f54552b0a187) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When the brain's agent reads the Inbox with `workspace_read`, the entries leave out their follow-ups. Each follow-up opens a Studio page the agent cannot use, and together they were over half of each entry. Studio shows them as before.

## 0.2.0-alpha.1014

No changes in this release.

## 0.2.0-alpha.1013

### Patch Changes

- [#1472](https://github.com/rizom-ai/brains/pull/1472) [`a1107a0`](https://github.com/rizom-ai/brains/commit/a1107a0b7fbb1ff9f70f9c654732113c8a589f16) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let admins enable and pause delegated topic discovery, public FAQ capture and shared space memory in Studio. Both scheduling and job execution respect the saved setting without uninstalling capabilities or changing access to content.

## 0.2.0-alpha.1012

### Patch Changes

- [#1469](https://github.com/rizom-ai/brains/pull/1469) [`c375c00`](https://github.com/rizom-ai/brains/commit/c375c006135f3d1e87b65e7f3334de9b4721d415) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let admins manage delegated Slack Socket Mode, Matrix bots, outgoing Resend mail, Buttondown or Resend newsletter delivery and publishing schedules in Studio. Pause and resume approved connections, including Discord, without removing their credentials. Existing deployments retain control unless explicitly delegated.

- [#1465](https://github.com/rizom-ai/brains/pull/1465) [`90ac773`](https://github.com/rizom-ai/brains/commit/90ac773dcc8410a0096cafa6d6e1d76b4fa301b8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serve webfonts from the brain's own site. Every site build writes the fonts the default theme and Paperstage's stages set (Barlow, Fraunces, JetBrains Mono, IBM Plex Sans and Mono, and each stage's families) under `/fonts`, with their licenses, so a visitor's browser asks no font host. A Paperstage page loads its stage's typefaces from the site and preloads the ones its first screen sets.

## 0.2.0-alpha.1011

### Patch Changes

- [#1434](https://github.com/rizom-ai/brains/pull/1434) [`e98aa6c`](https://github.com/rizom-ai/brains/commit/e98aa6c6724196355561fb802abb6d4419844c7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let themes that embed their fonts opt out of remote console font links. Studio can take its mark, selection and writing surface styles from the configured theme. Studio keeps new text typed during a save, makes Markdown easier to find and returns focus when the Details sheet closes. Improve list semantics in the docs index and guide navigation. Fingerprint the final stylesheet and site-provided scripts and styles so returning readers load the assets that match the page.

  Accept spaces within source IDs in references and shared copies, preserving the author's exact ID instead of requiring a slug.

## 0.2.0-alpha.1010

No changes in this release.

## 0.2.0-alpha.1009

### Patch Changes

- [#1463](https://github.com/rizom-ai/brains/pull/1463) [`04ff979`](https://github.com/rizom-ai/brains/commit/04ff979c91c7d27c02f775d86623f58515f59264) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let admins connect and manage an encrypted shared Discord bot under Studio → Brain → Connections when the operator delegates it. New web-enabled scaffolds opt in. Existing deployment credentials remain authoritative. Changes to the Studio connection do not require a restart or interrupt Slack and Matrix.

## 0.2.0-alpha.1008

### Patch Changes

- [#1458](https://github.com/rizom-ai/brains/pull/1458) [`20b893f`](https://github.com/rizom-ai/brains/commit/20b893fd666291b53a26736d1e5fe53ee6e909f8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When the brain's agent asks `workspace_read` or `workspace_run` for a workspace that does not exist, such as "Inbox" instead of `unified-inbox:inbox`, the error names the workspaces the caller may open, so the agent reads the one it meant instead of giving up.

## 0.2.0-alpha.1007

### Patch Changes

- [#1448](https://github.com/rizom-ai/brains/pull/1448) [`19f6a9b`](https://github.com/rizom-ai/brains/commit/19f6a9ba14d0b5a8d494895bf3dc74e766affa00) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain's agent adds and moves Board cards through the Board's own actions, and `action_item_create` and `action_item_update` are removed. The Board's New card takes a due date, picked with a new `date` form control. A card the agent adds in a conversation records that conversation as its origin, and the Board tells the agent which member its caller is, so a card can be assigned to them.

  `workspace_read` and `workspace_run` serve every caller at the level the brain gives them, as other tools do: a chat speaker with no linked account and a local MCP stdio client included. An action records such a caller as its doer. `OperatorCaller` gains `ref`, the caller as the brain knows them.

  `workspace_run` runs a single item of an action that Studio runs in one click straight away, as Studio does; a batch, or an action that confirms in Studio, still asks first. When a system tool refuses an action its policy never allows, it points to the workspace tools, and the agent's instructions name them.

  Eval criteria can name a list item in a tool argument by its index, such as `inputs.0.dueDate`.

- [#1441](https://github.com/rizom-ai/brains/pull/1441) [`4a62935`](https://github.com/rizom-ai/brains/commit/4a62935eba7ed928430c257af9c6d7c524f8e617) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain's agent reads and works Studio workspaces in chat through two new tools. `workspace_read` lists the workspaces the person may open and returns one workspace's data, its filters and the actions they may run. `workspace_run` runs one action on up to 50 items with a single confirmation that lists every item. Runs go through the workspace's own actions, so its permissions, lifecycle steps and confirmations hold as they do in Studio. An item whose prepared confirmation changed since it was confirmed is skipped, and one that fails does not stop the rest.

  A workspace action can be kept from the agent with `agent: false`. The actions whose result is a credential are kept from it: the Matrix recovery key, passkey and invitation setup links, and Matrix account linking. A workspace loader is told `reading: "agent"` when the agent reads it. The Inbox then leaves out an item's original text, and Memory records no visit.

  A confirmed tool run now receives whether its caller is the anchor, as the request that asked for it did.

  An Inbox action its source confirms no longer runs from a request that leaves out its confirmation: it runs only through the prepared confirmation.

- [#1447](https://github.com/rizom-ai/brains/pull/1447) [`18764ad`](https://github.com/rizom-ai/brains/commit/18764ad55fff51970c98032be511f89c78227bb2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Workspaces belong to the brain now, not to Studio. Every brain keeps its workspaces and offers `workspace_read` and `workspace_run`, so a brain without Studio, such as a core-only one, reads and works its Inbox and other workspaces in chat too. Studio, when installed, draws the same workspaces at their URLs.

  `inbox_list` is removed. The agent reads the Inbox with `workspace_read` instead.

  A plugin's workspace registration answers its Studio URL only when Studio is installed. The `studio:register-workspace` and `studio:unregister-workspace` bus contracts are removed: a plugin registers through `context.studio`, and Studio reads the brain's workspace registry.

## 0.2.0-alpha.1006

### Patch Changes

- [#1455](https://github.com/rizom-ai/brains/pull/1455) [`8bb4781`](https://github.com/rizom-ai/brains/commit/8bb4781a2fa446651c2febb7065a431cb7e2ac9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Flush pending Markdown exports on graceful shutdown and let people choose note visibility on Studio Home. New instances pin the CLI version. Global installs can build the starter site without a local Tailwind install, Studio links to the local site and preview during development, and the professional homepage no longer needs a call to action. Background actions that report acceptance no longer claim the work is complete.

## 0.2.0-alpha.1005

### Patch Changes

- [#1452](https://github.com/rizom-ai/brains/pull/1452) [`841b5b3`](https://github.com/rizom-ai/brains/commit/841b5b384dc7c0d8e66898d3ed51060bc9235292) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `system_capacity` (`brain capacity`, admin only): every limit the brain runs under in one list, each with its configured value, current use where known, and where to change it. It covers worker and per-type job slots, the HTTP host, each form's admission policy with this window's use, and the public-spend budget with this month's charge. Plugins report their limits over the new `capacityReportContract`.

- [#1453](https://github.com/rizom-ai/brains/pull/1453) [`4a30f40`](https://github.com/rizom-ai/brains/commit/4a30f40e7a3ace0af2d7b2a7bc0a1a9e6d948ca4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio shows the capacity report under Brain → Capacity, for admins only: every limit with its setting, how much is in use, and where to change it, with a warning when a plugin did not report. Plugins can read the report through `capacity()` on their runtime.

## 0.2.0-alpha.1004

### Patch Changes

- [#1438](https://github.com/rizom-ai/brains/pull/1438) [`c10e3b5`](https://github.com/rizom-ai/brains/commit/c10e3b57b4c195c067ad8988cf9534a93d9f6d83) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let the brain own its edge caching. With `http.edgeCacheSeconds`, production site pages tell a CDN how long to keep them (`CDN-Cache-Control`) while browsers keep them a minute; a route's own response never carries it, so form and sign-in pages stay uncached without a path list. After each production build the site builder asks for the edge to be emptied, and the new `cloudflare-cache` plugin does that with a zone-scoped purge token.

## 0.2.0-alpha.1003

### Patch Changes

- [#1435](https://github.com/rizom-ai/brains/pull/1435) [`5efb898`](https://github.com/rizom-ai/brains/commit/5efb898864de78b70f194505b2c14475d4e3dbb2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tell visitors apart behind the brain's own proxy. Routes now get `visitorAddress` beside the socket peer: behind a private proxy it is the address Cloudflare saw, else the address the proxy forwarded. Form limits count per visitor instead of treating everyone behind the proxy as one network, and OAuth client registration no longer trusts address headers from anyone who sends them.

## 0.2.0-alpha.1002

### Patch Changes

- [#1445](https://github.com/rizom-ai/brains/pull/1445) [`c5770b3`](https://github.com/rizom-ai/brains/commit/c5770b3bff6e25b339849fbde2807ae72439ee56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Provisioning now gives each brain's server a Hetzner firewall: SSH stays open, and ports 80 and 443 answer only Cloudflare's address ranges, refreshed on every deploy. A request can no longer skip the edge and name its own visitor address. The rover-pilot deploy workflow checks origin TLS through Cloudflare instead of at the server's address.

## 0.2.0-alpha.1001

### Patch Changes

- [#1451](https://github.com/rizom-ai/brains/pull/1451) [`2076139`](https://github.com/rizom-ai/brains/commit/2076139d37deae4ad7a65c700c73d7b293abef61) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Score structured MCP chat and confirmation failures as failed turns instead of aborting the case. Keep protocol errors distinct. Exercise job lookup and cancellation followed by a replacement approval in the canonical eval suites.

## 0.2.0-alpha.1000

### Patch Changes

- [#1449](https://github.com/rizom-ai/brains/pull/1449) [`4f0f3b7`](https://github.com/rizom-ai/brains/commit/4f0f3b7060e61a703552b9d5a10052251e24b7e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Expose MCP output schemas and structured results alongside JSON text. Report failed calls to MCP and remote CLI clients, support declared tool approvals, and poll individual jobs by ID. Discover remote commands with `help`, resolve ambiguous names explicitly, and pass structured CLI fields as JSON. Basic MCP still exposes only `chat` and `confirm`.

- [#1450](https://github.com/rizom-ai/brains/pull/1450) [`009c48a`](https://github.com/rizom-ai/brains/commit/009c48adf20cb459c305565d09da2cf61a7692f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tidy it into layers keeps every screen and every word. A tidied deck keeps each `##` screen, under its own heading and in its place: no slide is merged into the one before or split off. A detail's `###` heading is taken from the screen's own words (a bold label moved up, a table's header, the first words of what moves behind, or the screen's heading), never written anew. A tidying that merges, splits or reorders screens, or says a word the deck does not say on that screen, is asked for again and then refused. When the tidied outline is in, the sheet closes on it and the card reads "Tidied. Put mine back"; opened again, the sheet no longer offers Tidy it as its primary.

## 0.2.0-alpha.999

### Patch Changes

- [#1446](https://github.com/rizom-ai/brains/pull/1446) [`7ad95c7`](https://github.com/rizom-ai/brains/commit/7ad95c7a2ae56253886bf5811a816c64f2a54d2f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An imported deck keeps a `<` in its titles and words as written. A slide titled `Plans <b>` or a line with `a < b` no longer shows `&lt;` in the editor's outline and screen picker; only `<!--`, which could start a stage direction, is still neutralized. This comes with paperstage 0.15.1.

## 0.2.0-alpha.998

### Patch Changes

- [#1442](https://github.com/rizom-ai/brains/pull/1442) [`978715f`](https://github.com/rizom-ai/brains/commit/978715f307f4e31bd3c71c169fd6dc16059c97e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's start screen imports a deck. "Import a deck" (a row on a phone, a drop zone on a desktop) reads a PowerPoint file or a PDF on the visitor's own device, with the paperstage library's importer (0.15): one slide a screen, its title the heading, speaker notes as stage directions, pictures left behind. Nothing is uploaded. pdf.js is served by the brain and loaded only when a PDF is chosen. A sheet shows the reading, with Stop, and one plain sentence for a locked file, a scanned PDF, a file over 100 MB, an old .ppt, another format, a deck with no words, a damaged file or one too long for a paperstage. Over the outline, a card says what came in and what did not.

- [#1444](https://github.com/rizom-ai/brains/pull/1444) [`1a59cf3`](https://github.com/rizom-ai/brains/commit/1a59cf3fab0438bf7eb511b8afea7e411cf4f031) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An imported deck can be tidied into layers. "Tidy it into layers", on the card over an imported outline, asks the brain to rearrange it: what stays on screen, what turns over, what waits behind as detail. It changes no words; an answer that drops or adds one is asked for again and then refused, and the visitor's own is kept behind Put mine back. It is counted with Write it for me, against one hour's limit per network and the brain's writing budget, and carries an eval run on gpt-6-luna.

## 0.2.0-alpha.997

### Patch Changes

- [#1436](https://github.com/rizom-ai/brains/pull/1436) [`20c0126`](https://github.com/rizom-ai/brains/commit/20c012601fb2161db2d272ffff544c889f207ea0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Export inferred tool, route, protocol and daemon definitions from TypeScript packages without declaration errors. Use the registered CLI command name remotely, including `build --preview`. Report tool errors once, skip unregistered serving daemons on worker shutdown, and document how to upgrade older starters.

## 0.2.0-alpha.996

### Patch Changes

- [#1432](https://github.com/rizom-ai/brains/pull/1432) [`b48cd5d`](https://github.com/rizom-ai/brains/commit/b48cd5db2d951e7baaea744c8e380f935642fcbf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage accessibility. The editor's start screen and Play hold the keys and a screen reader while open, and the start screen hands the focus to the words it opens on. A sheet takes the focus as it opens, gives it back to what opened it as it closes, and on a phone keeps Tab inside it. A picked picture's frame on the stage takes the arrow keys to move it among the nine places and + and − to size it. Write and Stage are a radio group, moved with the arrow keys. The bar's links are named apart from the footer's, My paperstages and a missing link's page have a top heading, Copy is legible on a dark theme, every control is at least 44px on a touch screen, the bar wraps at 400% zoom and sheets stand still when less motion is asked for. Paperstage 0.13.1: a talk keeps the focus on its bar as it steps, marks and says the screen showing, has 24px dots and 44px controls on a touch screen, and moves less when asked.

## 0.2.0-alpha.995

### Patch Changes

- [#1430](https://github.com/rizom-ai/brains/pull/1430) [`78bd99d`](https://github.com/rizom-ai/brains/commit/78bd99d962124110e635ece5ecf349d6c1779097) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio has a Paperstage page under Publish that shows whether people use Paperstage. It gives counts only, in total and for the last 7 and 30 days. It counts talks made and edits, claims and gallery listings, drawn pieces and strips, "Write it for me" runs, sign-ins by link and by code, the paid waitlist, saves (PDF printed or drawn 16:9, video, Download), Play in the editor, and the ten most played talks. Talks made, claims, the gallery, drawings, written outlines and the waitlist are counted from the brain's records. Edits, sign-ins, saves and plays are counted from the update on. Talk pages and the editor report saves and plays to `POST /paperstage/events`. Each report is a kind from a fixed list, limited per network each hour. No cookie or identifier is read or stored.

## 0.2.0-alpha.994

### Patch Changes

- [#1433](https://github.com/rizom-ai/brains/pull/1433) [`0f127e6`](https://github.com/rizom-ai/brains/commit/0f127e6f7c08bd5b0a4f3d038a4433f8f9161f81) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site's `entityDisplay` navigation `label` now reaches the site build. The brain's own config parsing kept only `show`, `slot` and `priority` and dropped `label`, so the generated list kept its plural name in the menu and in the installed app's shortcuts (Paperstage's "Paperstages" instead of "Gallery"). It now parses navigation with the site's own schema.

## 0.2.0-alpha.993

### Patch Changes

- [#1431](https://github.com/rizom-ai/brains/pull/1431) [`8743e07`](https://github.com/rizom-ai/brains/commit/8743e07d117a54ec3c028251510741c5cf1c4790) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Typecheck both source and tests with `bun run check` in new package starters. Explain where to configure a missing AI model before CLI boot, and stop quietly when a CLI command never started the job worker.

- [#1429](https://github.com/rizom-ai/brains/pull/1429) [`ac5ace0`](https://github.com/rizom-ai/brains/commit/ac5ace0065a380cfc8dc279580dcb9eece86f334) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A published or unlisted paperstage can be put on any website. Embed, under the player's ⋯ next to Download, opens a sheet with the HTML to paste, a Copy button and a live 16:9 preview. The first choice is an iframe of `/embed/<slug or key>`, which plays the stage alone with its own controls and a small "Made with Paperstage" link back. Any site may frame it, it sets no cookies and it keeps at the edge. The second is the paperstage library's script from a CDN, with a `<div data-paperstage-src>` naming `/embed/<slug or key>.md`. That address serves the talk's markdown to any site, with each picture at its whole address. Paperstage 0.13.0.

## 0.2.0-alpha.992

### Patch Changes

- [#1427](https://github.com/rizom-ai/brains/pull/1427) [`ffd7c90`](https://github.com/rizom-ai/brains/commit/ffd7c90945c1ab9ed22b1d0f4149b3950746f517) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Build starter packages on pack, search the offline authoring reference with `brain package api`, and show focused command help. Test tools by definition with inferred input and output. Omit source maps from the installed Brain and Studio bundles.

- [#1428](https://github.com/rizom-ai/brains/pull/1428) [`d20bfe2`](https://github.com/rizom-ai/brains/commit/d20bfe2c9f79400fb9d8c669c9bad753224d8ad9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Email triage now files automated notices without asking the AI and keeps them out of your Inbox. A message counts as automated when its headers say a machine sent it (`Auto-Submitted` other than `no`, or `X-Auto-Response-Suppress`), when it comes from an address such as `noreply@`, `no-reply@`, `notifications@` or `mailer-daemon@`, or when its sender is on a new `automatedSenders` list in the `email-workflows` config, which takes full addresses or domains (a domain also covers its subdomains), for example `automatedSenders: [npmjs.com]` for package release notices. Such mail is still kept as a mail item, filed as administrative at low priority with no reply needed and titled by its sender, so you can find it in Mail Items in Studio or by asking the triage list for automated mail, but it no longer costs a classification or crowds out real messages. Newsletters and other list mail are still read by the AI, so an open call sent by newsletter keeps its category.

## 0.2.0-alpha.991

### Patch Changes

- [#1426](https://github.com/rizom-ai/brains/pull/1426) [`a813f25`](https://github.com/rizom-ai/brains/commit/a813f253b0915bcd05b44d93fc95a4fb3ba09d53) Thanks [@yeehaa123](https://github.com/yeehaa123)! - "Write it for me" stages its outlines more cleanly. Words no longer land on top of a large picture that is still standing. When a stage's pictures make one landscape, the scene is no longer cleared only to raise that same landscape again. The writer is taught both rules. An outline that breaks one is written once more, told what went wrong.

## 0.2.0-alpha.990

### Patch Changes

- [#1425](https://github.com/rizom-ai/brains/pull/1425) [`d4323db`](https://github.com/rizom-ai/brains/commit/d4323db8c986e4cb71fa3842dd0401bf3aee9c6b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage 0.12.3: the Save as video and Ask panels' buttons get room around their words, the stage's type and a focus ring that stands clear of them, and on the night and dusk stages the panels read in the bar's ink. A site's `entityDisplay` navigation `label` now names a type's list in the menu and in the installed app's shortcuts.

## 0.2.0-alpha.989

### Patch Changes

- [#1424](https://github.com/rizom-ai/brains/pull/1424) [`042f4db`](https://github.com/rizom-ai/brains/commit/042f4db6864da928b83e6937aca9390789d1edbe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make `EntityLifecycle`, `entityLifecycleSchema` and `lifecycleStepsFrom` patch-stable on `@rizom/brain/services`. Keep instance content definitions and validation in the runtime without exposing them in the site SDK.

## 0.2.0-alpha.988

### Patch Changes

- [#1421](https://github.com/rizom-ai/brains/pull/1421) [`89375d2`](https://github.com/rizom-ai/brains/commit/89375d258ea637a3fffea3a60672d6abc8823c2d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Create a standalone service, entity, interface or site with `brain package create <family> <name>`. Each starter includes a build and a test. Studio's `EntityLifecycleInput` is patch-stable; advanced lifecycle helpers are marked `@experimental` in editor hints.

- [#1418](https://github.com/rizom-ai/brains/pull/1418) [`9220d87`](https://github.com/rizom-ai/brains/commit/9220d87aa54ef81c0acd94c226e7b78228ff562f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage can save a talk as a video, free and in the visitor's own browser: "Save as video" in the player's ⋯ and in the editor's ⋯ plays the talk from the start at the seconds per press the visitor picks, records the tab, and downloads an MP4 (WebM where the browser has no MP4) that closes on a "Made with Paperstage · paperstage.tech" card. The editor plays the draft for it as Play does. On a phone or a tablet, Save as PDF now gives 16:9 pages instead of A4: the PDF is made in the browser, each page drawn as the stage shows it.

## 0.2.0-alpha.987

### Patch Changes

- [#1420](https://github.com/rizom-ai/brains/pull/1420) [`98c0e60`](https://github.com/rizom-ai/brains/commit/98c0e6062f0ab8a6c87b40c2788f970e9be8f62b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reject new batches during shutdown and finish admitted enqueues and registrations before closing the queue. Deliver completion and failure events to visible batches even when a silent job was queued first and reused.

## 0.2.0-alpha.986

### Patch Changes

- [#1419](https://github.com/rizom-ai/brains/pull/1419) [`010d22c`](https://github.com/rizom-ai/brains/commit/010d22caef96f54a9722b997428590b89bd1efd9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Opportunities agenda now prepares each decision for you. When an opportunity lands in Watch, or its details change, the brain suggests in the background whether to go for it or pass, with a one-line reason, and writes why it may fit. You see the suggestion under each row in Decide and in the triage walk. It never changes a record's status: you still make the call. Pass reasons are grouped under themes such as "Eligibility or geography". The overview counts records per theme, and Pass… offers the themes as quick picks beside free text. Existing watch and passed records are prepared and grouped once when the brain starts. Saving a record in Studio's editor now keeps fields the editor does not show, such as the prepared suggestion, instead of dropping them.

## 0.2.0-alpha.985

### Patch Changes

- [#1415](https://github.com/rizom-ai/brains/pull/1415) [`1e2c9bc`](https://github.com/rizom-ai/brains/commit/1e2c9bcac911ea8fe9fc5e155f75be3c9be00973) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep new batch status and routing information in the queue database across restarts and web/worker processes. Directory sync can resume following an import after restart. Progress updates use persisted counts instead of rereading every child.

  The migration leaves existing jobs running. Batches started by the old code still lose their in-memory tracking on restart.

- [#1416](https://github.com/rizom-ai/brains/pull/1416) [`3837341`](https://github.com/rizom-ai/brains/commit/3837341a56e3c87998c487c1c17cfb12cd84d920) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site can have its own page for addresses it has no page for: a route at `/404` is written as `404.html`, which the brain's web server answers unknown paths with, and it stays out of the sitemap. Paperstage's fields and secondary buttons show a clear edge on light paper again: the paper's strong line is the ink at 24% instead of the theme's white border. The newsletter signup's email field has the id `newsletter-email`, so a site's own label can name it.

## 0.2.0-alpha.984

### Patch Changes

- [#1413](https://github.com/rizom-ai/brains/pull/1413) [`1ff557c`](https://github.com/rizom-ai/brains/commit/1ff557cc5b244ee0a1ab6bfe926b3ca7827952a5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep batches in progress until every requested operation settles. Concurrent app starts now share one boot, and failed startup releases peer subscriptions. Shutdown drains projection and startup-content work before closing its dependencies and runs all plugin cleanup callbacks even if one fails.

## 0.2.0-alpha.983

### Patch Changes

- [#1414](https://github.com/rizom-ai/brains/pull/1414) [`1769188`](https://github.com/rizom-ai/brains/commit/17691888b776fb785d19dc478de4a78456006251) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Opportunities page in Studio is now an agenda instead of a column board. It lists, top to bottom, what to act on now (deadlines missed or due within 14 days, and decisions overdue, each led by its next step), the next steps of everything you are pursuing, the leads still to decide, with a one-at-a-time triage walk, and what is waiting on others, flagging submissions with no decision date. Beside them an overview shows how far records get, what is in play per currency, and the latest reasons for passing. A lens narrows everything to investments, grants and calls, or partners and clients, and Home's "Needs you" now counts deadlines due within 14 days too.

## 0.2.0-alpha.982

### Patch Changes

- [#1412](https://github.com/rizom-ai/brains/pull/1412) [`3112170`](https://github.com/rizom-ai/brains/commit/311217017717338d19959d2092de10795d77f4e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage keeps a waitlist for its paid plan. `POST /paperstage/waitlist` takes an address from the Pricing page and keeps it under its hash, with the address for the one mail and the consent notice's version, in the brain's runtime state; `GET /paperstage/waitlist` gives the page the notice to show. Each address is also added to the newsletter through `newsletter:subscribers`; without a newsletter the addition waits and the paste service's maintenance makes it later. An address already on the list gets the same answer as a new one, and joins are limited per network, per address and per brain each hour. Studio shows the count under Publish → Paid waitlist. The bar has a slot for the Pricing page with no primary of its own.

## 0.2.0-alpha.981

### Patch Changes

- [#1411](https://github.com/rizom-ai/brains/pull/1411) [`7693239`](https://github.com/rizom-ai/brains/commit/7693239b9d46c78b5576012ab04797c2c3a6e1d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage gallery shows each talk as a card: its opening over a sans caption, in one hairline frame with a 14px corner that outlines in orange on hover.

- [#1410](https://github.com/rizom-ai/brains/pull/1410) [`4f851bf`](https://github.com/rizom-ai/brains/commit/4f851bf542d2c165f0cd71caa4c1d3135d472f04) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's editor follows one set of rules: whatever is chosen is outlined in orange with a soft halo (the Write / Stage switch takes the bar's orange underline), with no dark fills or check circles; pills, choices and fields share one 10px control; screens and pictures are 14px cards with a sans caption; sheets keep a 22px top corner; the + is the one round button.

## 0.2.0-alpha.980

### Patch Changes

- [#1409](https://github.com/rizom-ai/brains/pull/1409) [`96fa563`](https://github.com/rizom-ai/brains/commit/96fa5632da7c4b0e778a8b752497eb12acbb2fb7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage has one top bar on every page but a playing talk: the mark home and where you are on the left; Gallery, Mine and the page's one primary on the right. The editor wears the same bar with Play, ⋯ and Make it (Save when editing); on a phone Gallery and My paperstages lead its ⋯ menu and Make it closes it. The starter wears the bar without Write one, and its Home/Paperstages/About row and My paperstages link are gone. The names are Gallery, Mine, My paperstages, Write one, Make it, Save and Play. My paperstages keeps Open and Edit as secondary buttons and Sign out as a quiet one; a missing or expired link offers Go to the gallery. The bar is offered to the site's layout through a slot, so the site draws the same bar.

## 0.2.0-alpha.979

### Patch Changes

- [#1407](https://github.com/rizom-ai/brains/pull/1407) [`1370e8c`](https://github.com/rizom-ai/brains/commit/1370e8cf310be681b19c2241311b21c4efbc0930) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's editor now opens in Write with the stage directions hidden. A visitor who shows them is remembered in this browser, and the editor opens with them shown on the next visit.

  Hidden directions stay whole while the words around them change. Deleting or pasting over a stretch that runs across one keeps it on its own lines. A quoted line typed right after a note no longer joins the note, and an empty line typed right after a hidden direction stays in sight. A `<!--` that hasn't been closed yet no longer hides the words between it and the next direction.

- [#1406](https://github.com/rizom-ai/brains/pull/1406) [`077d21b`](https://github.com/rizom-ai/brains/commit/077d21b0a58196f6ca7e5d93cd16a7b976e00704) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's pages around the editor share the site's one bar: My paperstages and the missing and expired pages show the Paperstage mark (home, not the editor), Gallery, My paperstages and Write one. The missing and expired pages sit on the editor's paper with a Make a paperstage button, and the signed-in list is headed My paperstages. The editor's own bar reaches the gallery and My paperstages where there is room.

## 0.2.0-alpha.978

### Patch Changes

- [#1408](https://github.com/rizom-ai/brains/pull/1408) [`854842d`](https://github.com/rizom-ai/brains/commit/854842df6c47329757ce0fe945bab261ef577e7d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's sign-in and drawing mails carry a six-digit code beside the link, for an installed app or a browser the link does not open in. After asking, My paperstages and the editor's email box offer "Or enter the code from the email". The code signs in or lets the browser draw, as the link does. It works once and lives as long as the link, and using the link or the code uses up both. Five wrong codes void the link, and one network may try twenty codes an hour. Only a hash of the code is kept, and an unknown code gets the same answer as a wrong one. The code is bound to the browser that asked by a short-lived HttpOnly cookie.

## 0.2.0-alpha.977

### Patch Changes

- [#1405](https://github.com/rizom-ai/brains/pull/1405) [`1829b0e`](https://github.com/rizom-ai/brains/commit/1829b0e7de231654f8c76034266f9c37816ce16c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - My paperstages lists what a visitor made, not only what they claimed with the claim form. A paperstage made in a signed-in browser is claimed for that email at once, and signing in claims the ones this browser made before (each proved by the token it was made with) unless another email claimed it first. Such a claim is the same record the claim form makes, so the paperstage no longer expires and can be edited from any browser signed in with that email; it alerts no one and puts no to-do in the Inbox. The sign-in cookie is now marked Secure behind the brain's proxy.

## 0.2.0-alpha.976

### Patch Changes

- [#1403](https://github.com/rizom-ai/brains/pull/1403) [`cd7221a`](https://github.com/rizom-ai/brains/commit/cd7221ab48b766ce87cd65e45f37c3798565c74d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A built-in form can now issue its token when a visitor saves instead of when the page loads (`tokenAt: "save"`). Loading such a page counts against no admission limit. Its script asks the form's `/token` path for a token just before posting, and a post that arrives without one is issued a token then. Forms that don't set it work as before.

  Paperstage's editor at `/write` uses it. Opening the editor no longer counts toward the forms engine's hourly caps of 1,000 requests and 1,000 tokens, so a crowd that opens the editor can't lock it for everyone. Only making a paperstage counts, and Make still keeps its token as this browser's proof for later edits.

## 0.2.0-alpha.975

### Patch Changes

- [#1404](https://github.com/rizom-ai/brains/pull/1404) [`8e0bfa4`](https://github.com/rizom-ai/brains/commit/8e0bfa4e8bd6e95643ca9cb61a8482aee77f4e2a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat no longer has its own on/off switch: on a brain's site it is open exactly while the brain's budget, set in Studio under Brain → Spending, has money left and the guest profile is ready. The `/api/chat/guest/access` endpoint and the Guest chat tab's Turn on and Turn off actions are removed. The Guest chat tab now shows questions, screening, refusals and the usage record, says why guest chat is on or off, and points to Brain → Spending for what it spent. The Ask box and the public Ask door follow the budget, checked every minute, and a site build is requested when they change. A switch stored by an earlier release is ignored: a brain whose owner had switched guest chat off opens it again while a budget is set. Configured guest policies (`plugins.web-chat.guest`) are unchanged.

- [#1388](https://github.com/rizom-ai/brains/pull/1388) [`1c0b27d`](https://github.com/rizom-ai/brains/commit/1c0b27d825c5119524e1ae2cc5649034e8e18c9d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Brains with the `opportunity` add-on now have an **Opportunities** board in Studio, under Home next to Board, for admins. Open opportunities sit in four columns, Watch, In, Drafting and Submitted; each row shows its kind, organization and amount, the deadline while open or the decision date once submitted (red once missed, amber within 14 days), and the email it came from. **Move** offers what the status allows: Go for it, Start drafting, Submitted… (asks the date it was sent, today by default), Back, Pass… (asks why) and, once submitted, Won or Lost. A move the record's rules refuse says why and changes nothing. Won, lost and passed records are counted under Closed, which lists them by status, and the board can be narrowed to one kind. No configuration is needed.

  Missed deadlines and overdue decisions now count under **Needs you** on Studio Home. Across Studio, a row action that asks for a value (such as Pass…) opens its form inside the row's menu instead of a second dialog, and a matrix card shows its date or state under what it is, with its editor link and Move together at the foot; the action board's cards follow the same layout.

## 0.2.0-alpha.974

### Patch Changes

- [#1402](https://github.com/rizom-ai/brains/pull/1402) [`f8b2b2a`](https://github.com/rizom-ai/brains/commit/f8b2b2a6a710b482d4e940f49c792ee06ea5e595) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A paperstage's ⋯ menu links to the list the site actually keeps it in, at the address and under the name the site gives that list, instead of a fixed /paperstages.

## 0.2.0-alpha.973

### Patch Changes

- [#1398](https://github.com/rizom-ai/brains/pull/1398) [`8ba737d`](https://github.com/rizom-ai/brains/commit/8ba737d8f250d1f737c5d43de853429ef8a87888) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage pictures polish. The editor's stage picker offers Site under Flat, as "Your site's colors". Theatre draws its pieces, fresh and redrawn, in its own indigo palette, still as cut paper; a redraw carries the stage it was asked from. Print redraws ask for a real risograph print (grain, two inks slightly out of register, halftone dots, no paper-cut shadows) instead of recolored cut paper. The flat stage's second tone is lighter (#8A84A0), so it reads against both ink and paper; flat drawings traced before are served in it. The editor's "On this screen" thumbnails, and picking a picture on stage, now show the picture as the stage shows it: its drawing in the stage's family, or inked on a one-ink stage.

## 0.2.0-alpha.972

### Patch Changes

- [#1399](https://github.com/rizom-ai/brains/pull/1399) [`0c24c98`](https://github.com/rizom-ai/brains/commit/0c24c987a883d820288c0a2469ee9a3d98f825eb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - My paperstages (`/paperstage/mine`) sits on the editor's paper under the editor's bar: the Paperstage mark, which goes back to the editor, and "My paperstages" beside it. The email form, "Check your inbox" and the signed-in list with Open, Edit and Sign out use the editor's fields and buttons in a centered column. The editor and the page share the bar, surface, field and button styles from one place.

## 0.2.0-alpha.971

### Patch Changes

- [#1400](https://github.com/rizom-ai/brains/pull/1400) [`f2eb764`](https://github.com/rizom-ai/brains/commit/f2eb7646989df7ae60f841d057d23083085c8337) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Play in the Paperstage editor no longer shows the stage's own Present button. Play already fills the window. ← Next and ⋯ stay.

## 0.2.0-alpha.970

### Patch Changes

- [#1389](https://github.com/rizom-ai/brains/pull/1389) [`da12bd7`](https://github.com/rizom-ai/brains/commit/da12bd7248fdfca3c8e579b7baf4a0418472d5d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A LinkedIn post can go out with a short video. Attach an MP4 in chat and save it: it is kept as a new `video` entry, up to 50 MB and 3 seconds to 10 minutes long, with its length and frame size read from the file. A social post names it with `videoId`, and the video then goes out instead of the post's documents or cover image. Publishing uploads the video to LinkedIn in 4 MB parts, waits up to five minutes for LinkedIn to process it, then posts it; if any step fails, the publish fails and the post stays unpublished. Chat uploads now take MP4 files up to 50 MB (other files stay at 5 MB), and a saved video opens from its chat link. A video mirrored to the brain's files comes back from them up to its 50 MB. Publish providers receive the video as a new optional fifth argument, `PublishVideoData`, and an asset-backed entity type can declare `assetMaxBytes` to have its files imported up to a larger size than the default.

- [#1396](https://github.com/rizom-ai/brains/pull/1396) [`fb185ec`](https://github.com/rizom-ai/brains/commit/fb185ecd85c43ff7508b7dca55b2f445946db02d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An edit to a gallery paperstage that no one claimed now also puts a review to-do in the Inbox: "A paperstage in the gallery was edited and needs review again." It holds the paperstage's link and no email, alerts no one, and opens again on later edits. **Show in the gallery** shows the new version. The to-do does not keep the paperstage or make it anyone's.

## 0.2.0-alpha.969

### Patch Changes

- [#1397](https://github.com/rizom-ai/brains/pull/1397) [`f063b2a`](https://github.com/rizom-ai/brains/commit/f063b2af426310d4b52396617f2de7f7ba268058) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor has a **Play** button beside ⋯, on a phone and a wide screen. It plays the draft over the whole window as the made paperstage plays, from the screen being written: tap, click, swipe or the arrow keys move it on. × or Escape closes it, and the editor stays on the screen it ended on. Nothing is made, saved or sent. Play takes the place of Present on a wide screen. The line "You get a link to present or send." under Make in the ⋯ menu is gone.

## 0.2.0-alpha.968

### Patch Changes

- [#1390](https://github.com/rizom-ai/brains/pull/1390) [`b4ab387`](https://github.com/rizom-ai/brains/commit/b4ab3878d5847ed051638c1a74632505a46d7bd1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A job type can now run in slots of its own, beside the brain's shared ones, so jobs that mostly wait on another service no longer queue behind the brain's own work or hold it up. `brain.yaml` sets both: `jobQueue.workerConcurrency` for the shared slots (default 4) and `jobQueue.slots` per job type. Paperstage's drawing, redrawing and outline writing get 12 slots each by default.

  On paperstage.tech, a visitor waiting for a drawing or an outline now sees how many wait ahead of theirs, then a running clock once it starts. The editor keeps waiting while the job is alive, instead of reporting a failure after three minutes while the drawing was still coming. Visitors can ask for the next drawing while one is on its way; one line says how many are drawing and how many wait. A drawing asked for before a reload still arrives in Pictures, and a spent budget says so instead of "paused for now".

- [#1394](https://github.com/rizom-ai/brains/pull/1394) [`64e4100`](https://github.com/rizom-ai/brains/commit/64e41002b4de378c0b2af42a3176dfd7434c40fa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The paperstage editor is at `/write`, a short address to share. `/paperstage/new` redirects there, keeping its query (`?edit=…`), so existing links still work.

## 0.2.0-alpha.967

### Patch Changes

- [#1391](https://github.com/rizom-ai/brains/pull/1391) [`455901a`](https://github.com/rizom-ai/brains/commit/455901a3ac814a18f745a783315330dd14cdad47) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor's edit to a paperstage shown in the gallery takes it out of the gallery until the owner looks at it again. The link shows the new version at once. Its claim comes back to the Inbox as "A paperstage in the gallery was edited and needs review again.", and **Show in the gallery** shows the new version. After saving, the maker sees "Saved. It's back in the gallery once it's been looked at again." Edits to paperstages not in the gallery are unchanged.

- [#1392](https://github.com/rizom-ai/brains/pull/1392) [`7af1adf`](https://github.com/rizom-ai/brains/commit/7af1adf3284531868bfcf4f7305ee482044a2c9a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage leaves no dead ends in an installed app, where there is no back button. Presenting on a touch screen keeps a ✕ that leads back to reading. A paperstage's page lists all paperstages and home under ⋯. ⋯ also offers to install the site where the browser can ("Install app"), or says how on an iPhone. The editor's ⋯ and its starter lead to the site's pages. An installable site lists its primary navigation as its manifest's `shortcuts`, which the editor reads. paperstage 0.11.1.

- [#1393](https://github.com/rizom-ai/brains/pull/1393) [`cdff784`](https://github.com/rizom-ai/brains/commit/cdff78404b85d98aa06a5801e6919848e23d11e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, Studio's bottom tab bar is now solid in every theme. With the Rizom themes it was nearly see-through, so a page scrolling under it showed through and its text collided with the tab labels.

## 0.2.0-alpha.966

### Patch Changes

- [#1387](https://github.com/rizom-ai/brains/pull/1387) [`9e04ef2`](https://github.com/rizom-ai/brains/commit/9e04ef24bbda423ac81989eecb04ceb012757489) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The try-it page lets a visitor edit their paperstage. In the browser that made it, the paperstage's page shows **Edit**: the editor opens with its outline, and **Save** writes over the same link. On any other browser a claimed paperstage's **Edit**, and **My paperstages** (in the editor's ⋯ and its starter), ask for the email it was claimed with and send a sign-in link that works once, for 15 minutes, through the same mail and limits as drawing's link. Signed in, `/paperstage/mine` lists every paperstage claimed with that email, each with Open and Edit. A save that started from an older version is refused with "This paperstage changed elsewhere". An unclaimed paperstage can only be edited in the browser that made it.

- [#1385](https://github.com/rizom-ai/brains/pull/1385) [`83d8889`](https://github.com/rizom-ai/brains/commit/83d88893b839379b42ee962c2b15a278da671cbe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An installable site with an SVG icon gets PNG icons drawn from it at build time: `/apple-touch-icon.png` (180×180, opaque) linked on every page, so an iPhone's home screen shows the site's own icon, and `/icon-192.png` and `/icon-512.png` in the manifest. A site's own file under any of these paths is kept. `@rizom/brain` adds `@resvg/resvg-wasm` as a runtime dependency.

## 0.2.0-alpha.965

### Patch Changes

- [#1384](https://github.com/rizom-ai/brains/pull/1384) [`1041c91`](https://github.com/rizom-ai/brains/commit/1041c911a0f96f0d0746c79afdb1c5f9e6c1d3d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage editor: a picked picture is placed by hand on the stage. Drag it to move it, pull a corner or pinch to size it; it snaps to the nearest of the nine places and six sizes, and each gesture is one edit to undo. The "This picture" sheet is shorter: when it leaves (With this screen, On a press, Stays on), then More (how far back as Front, Middle, Back, Far; Fades, Grows or Slides in; on which press), Swap picture and Take it off. A new picture on a Plain screen leaves with that screen. Sheets no longer carry explanatory lines; the stage shows what each choice does.

## 0.2.0-alpha.964

### Patch Changes

- [#1324](https://github.com/rizom-ai/brains/pull/1324) [`5d6b22d`](https://github.com/rizom-ai/brains/commit/5d6b22db490292a703dbf9cb70bc241010d1674b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Anchor can now connect LinkedIn for publishing from Studio, instead of pasting a 60-day token into the brain's secrets. Add `linkedin-publishing` with the brain's own LinkedIn app (Share on LinkedIn and Sign In with OpenID Connect, separate from the profile import's app) and **Connect LinkedIn** under Publish → LinkedIn. The brain reads the token at each publish, so a new connection applies to the next post without a restart. With a `linkedin` section and no `accessToken`, `social-media` publishes with that connection; a post fails with "LinkedIn is not connected" or "LinkedIn connection expired" until the Anchor connects.

## 0.2.0-alpha.963

### Patch Changes

- [#1382](https://github.com/rizom-ai/brains/pull/1382) [`01a8ea7`](https://github.com/rizom-ai/brains/commit/01a8ea7605ba3a113c47744b04e8d9ad0a6e3fcc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage pieces get a drawing per drawing family. The AI service can edit an image (OpenAI GPT Image edits, cost measured like a drawing), and entity jobs reach it as `images.edit`. A `paperstage-piece:redraw` job redraws a piece from itself in cut paper, print or flat; a flat drawing is traced to an SVG whose four tones the stage colors. Talks show each piece in the stage's family where it has a drawing. In the editor, picking a stage in another family offers to draw the talk's pictures in it, through the same email and budget gate as drawing. Owners get `paperstage_shelf_drawings` and `paperstage_draw_shelves` to draw every shelf piece in the other families.

## 0.2.0-alpha.962

### Patch Changes

- [#1383](https://github.com/rizom-ai/brains/pull/1383) [`a3ec5c9`](https://github.com/rizom-ai/brains/commit/a3ec5c95f028c5169a94c676148b816eca99ed56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage 0.10.0: "Download" under a paperstage's ⋯ saves it as one `.html` file that plays in any browser without a connection, with its pictures and the fonts it shows inside.

- [#1379](https://github.com/rizom-ai/brains/pull/1379) [`505c7a6`](https://github.com/rizom-ai/brains/commit/505c7a6b671a9888850a69e3c468cf3c3ea1a3a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage stages come in four families by how their pictures are drawn: cut paper, print, one ink and flat. A new Flat stage is clean and modern in Paperstage's own colors. Drawing a piece now uses one style per family (cut paper, risograph print, or flat solid tones), so every stage gets a style, and the family is recorded on the drawn piece. The editor's stage picker groups stages by family. Noir and Cyanotype pictures are now recolored once on the brain and cached instead of filtered live in the browser, which keeps phones smooth.

- [#1381](https://github.com/rizom-ai/brains/pull/1381) [`97aa2da`](https://github.com/rizom-ai/brains/commit/97aa2daeff7ef4d8eef882800d5e4e2ee4db1525) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage editor: Add a picture starts with a search ("Find a picture: tree, person, phone…") across every shelf, with a count and Draw "…" when nothing fits. Under it, four pictures the screen's own words call for, then the shelves (People, Nature, City, Work, Objects, Sky) and Draw it; on a wide screen the same as a popover beside the +. A paperstage set puts a piece on a shelf with `shelf=<name>` in its line; a piece on no shelf is still served for the talks that use it, but not offered.

## 0.2.0-alpha.961

### Patch Changes

- [#1380](https://github.com/rizom-ai/brains/pull/1380) [`03f8dd1`](https://github.com/rizom-ai/brains/commit/03f8dd1b3da7286ef9ffe19e0975b457e069be4d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio has a Drawn pieces page under Library: the pieces visitors had the brain draw, newest first, each with its picture, what was asked, its stage, its shelves and the talks that use it. Add to shelf puts a piece on a set, as an edit of the set the owner confirms; Hide keeps it out of the list until shown again. A shelf can now hold drawn pieces, which the editor offers like any other.

## 0.2.0-alpha.960

### Patch Changes

- [#1378](https://github.com/rizom-ai/brains/pull/1378) [`117cbc5`](https://github.com/rizom-ai/brains/commit/117cbc5b4e5c32ee2dfa1bae71d123e17fbc36e9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's site can be installable: with `plugins.site-builder.installable` set (optionally `shortName`, `themeColor` and `backgroundColor`), every build writes `/site.webmanifest` from the site's title, description and icon, and `/site-sw.js`, a service worker that keeps the pages and files a reader opens so they read again without a connection. Every page links the manifest and registers the worker. The worker asks the network first, keeps only what the brain marks as cacheable (never `no-store` or `private`, so signed-in surfaces are not kept), serves versioned files and other sites' fonts from its copy, and shows an offline notice for a page never opened.

## 0.2.0-alpha.959

### Patch Changes

- [#1377](https://github.com/rizom-ai/brains/pull/1377) [`a2fed16`](https://github.com/rizom-ai/brains/commit/a2fed16fd71b57693a2f8c430fa7538fc8a9484b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage editor: a Screen setting now shows what it does as it is tapped. The stage plays into the next screen (Plain, Sets the scene), in from the screen before (Start clean) or turns the screen over (Two sides), then comes back; a look tilts the pictures at once, and is off with a short note on a screen with nothing to move. The opening has the Screen panel too, with the settings it can use. Above the outline, "Hide stage directions" shows only the words, kept per browser.

## 0.2.0-alpha.958

### Patch Changes

- [#1376](https://github.com/rizom-ai/brains/pull/1376) [`6470def`](https://github.com/rizom-ai/brains/commit/6470defae5077a5e241a555762ca77ced1a18858) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The paperstage editor counts a screen begun by --- as the stage does, opens a screen's details from under the stage, shows a screen with a detail as having one, and follows the stage when its keys or presenting move it.

## 0.2.0-alpha.957

### Patch Changes

- [#1375](https://github.com/rizom-ai/brains/pull/1375) [`406a2db`](https://github.com/rizom-ai/brains/commit/406a2dbcba8aa9673838c2e8dfe2d6b6d70956e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a wide screen, the paperstage editor shows the outline beside the stage with its steps, pictures, note and screens, opens its panels as popovers beside what opened them, and puts Present, the menu and Make in the top bar.

## 0.2.0-alpha.956

### Patch Changes

- [#1374](https://github.com/rizom-ai/brains/pull/1374) [`52d6d60`](https://github.com/rizom-ai/brains/commit/52d6d60be042e02da3b51c7223b651cefeaf0818) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, the paperstage editor has two modes, Write for the outline and Stage for the screen, with sheets for a picture, adding one, the screen and the menu.

## 0.2.0-alpha.955

### Patch Changes

- [#1373](https://github.com/rizom-ai/brains/pull/1373) [`b4d572f`](https://github.com/rizom-ai/brains/commit/b4d572f246b60dde3a2dd82bbcd9cbb374232ca1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, the paperstage gallery and the starter's samples show a light poster of each paperstage's opening instead of loading live previews, so the pages no longer crash the tab on an iPhone.

## 0.2.0-alpha.954

### Patch Changes

- [#1371](https://github.com/rizom-ai/brains/pull/1371) [`789502f`](https://github.com/rizom-ai/brains/commit/789502f355433c14a2e43abd51908dd30d4f5915) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Email triage no longer throws away newsletters and other list mail. Any message with a `List-Unsubscribe` or `List-Id` header, or marked as bulk, is now sorted like any other email and kept, filed as low priority with no reply needed and marked as bulk. It stays out of your Inbox and out of the default email triage list, so it doesn't crowd your attention, but you can still find it in Mail Items in Studio or by asking the triage list for bulk mail. A call for proposals or an open round that arrives by newsletter keeps its "opportunity" category. Spam is still dropped.

- [#1372](https://github.com/rizom-ai/brains/pull/1372) [`108d59b`](https://github.com/rizom-ai/brains/commit/108d59bcc3cf725e81ab04431aa141348a5eaf8d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor highlights the outline as it is written: screens, the title, details, directives, speaker notes and frontmatter each stand out.

## 0.2.0-alpha.953

### Patch Changes

- [#1369](https://github.com/rizom-ai/brains/pull/1369) [`4b96f4d`](https://github.com/rizom-ai/brains/commit/4b96f4def783c9b1dfe712302ad2b2bcbce132e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connecting a mailbox no longer triages its whole history. The first run starts from now: mail already in the mailbox is left alone, and only mail that arrives afterwards reaches the Inbox. To include recent mail, set `backfillDays` in the email interface's `imap` settings; the first run then reads the mail received within that many days, and nothing older. The same applies when the mail server rebuilds the mailbox.

- [#1370](https://github.com/rizom-ai/brains/pull/1370) [`c3d5d9e`](https://github.com/rizom-ai/brains/commit/c3d5d9e59a015878f2e39ba79a430858bbf50e28) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Paperstage drawing is now charged what it actually cost, as OpenAI reported it, instead of a fixed price: gpt-image-2's published rates are in the AI service, and the job that draws settles the visitor's reservation in the brain's budget. A drawing whose cost was not reported, or that failed, is charged its full quote; one the brain could not draw at all is charged nothing.

## 0.2.0-alpha.952

### Patch Changes

- [#1368](https://github.com/rizom-ai/brains/pull/1368) [`1547872`](https://github.com/rizom-ai/brains/commit/1547872fc0e83754313ff3f057b31baca3e96e0d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Email triage now sends the model a bounded version of each email. It reads the plain-text part, or the HTML turned into text when a message has no plain text, and only the first 12,000 characters of it; very long subjects, recipient lists and headers are shortened too. A large marketing email therefore costs about as much to sort as a short letter, and no longer fails because it is too big for the model, which used to file it as "Unclassified email". When an email is cut, the model is told so.

- [#1365](https://github.com/rizom-ai/brains/pull/1365) [`8412678`](https://github.com/rizom-ai/brains/commit/8412678ef307c5a4a5ef94856a5aa7d234d42fa9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Email triage no longer turns ordinary mail into "Unclassified email" because its summary names the sender's organization, a city or a date. The brain still refuses to store a copy of your mail: a summary that repeats eight or more words in a row from the message or its subject, contains an email address or message id, or simply repeats the subject is still rejected, so your mailbox stays the only place the mail itself lives.

- [#1364](https://github.com/rizom-ai/brains/pull/1364) [`035adef`](https://github.com/rizom-ai/brains/commit/035adefae8920350eeab197aa394a4287c420c50) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A failed AI call no longer writes its prompt to the brain's logs. Before, the log line for a failed text, structured or image generation carried the full request (your notes, a conversation, or an incoming email) and sometimes the model's own reply; now it names only the kind of failure and the provider's status code.

- [#1361](https://github.com/rizom-ai/brains/pull/1361) [`3c33606`](https://github.com/rizom-ai/brains/commit/3c3360689fcd992caca6c7fc758eadf6d28de15c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage 0.8.1: a `---` line, with a blank line above it, starts a screen without a heading, for a picture or a quote on its own. The editor's hint and Write it know it.

- [#1366](https://github.com/rizom-ai/brains/pull/1366) [`4821817`](https://github.com/rizom-ai/brains/commit/48218170ec0fa638ccc776a48fa77c00fe820a0d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's drawing, writing and answers on stage now count against the brain's one budget for calls made for other people, set in Studio under Brain → Spending, and show there as their own lines. The `spend.dailyCapUsd` option of `paperstage-intake` is gone: remove it from `brain.yaml` and set the budget in Studio. Until a budget is set, the editor says drawing and writing are paused.

- [#1367](https://github.com/rizom-ai/brains/pull/1367) [`ba279fb`](https://github.com/rizom-ai/brains/commit/ba279fb02e41be074011768a913c335b00664950) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Public Ask now spends from the brain's one budget. Each guest answer holds its cap on the budget set under Brain → Spending and is charged its measured cost there. Turning guest chat on no longer asks for an amount, and it is refused while no budget is set. A monthly budget set for guest chat before is handed to the brain once, with this month's charge.

## 0.2.0-alpha.951

### Patch Changes

- [#1363](https://github.com/rizom-ai/brains/pull/1363) [`f8c6037`](https://github.com/rizom-ai/brains/commit/f8c6037be58502d378af61da9ece3cc6c5c927d9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Email triage no longer gets stuck on one email. A message the model cannot classify, or a model call that hangs, is tried up to three times with a time limit and then filed as "Unclassified email" for you to review, so the mail after it keeps arriving. Only a failure to save the email holds the mailbox, and when that lasts more than 30 minutes the brain's health turns red and says how long. A brain with a mailbox configured but no email triage installed now reports this clearly at startup instead of silently reading nothing.

- [#1360](https://github.com/rizom-ai/brains/pull/1360) [`ee16357`](https://github.com/rizom-ai/brains/commit/ee1635730fbdd5af35e1a7a41c61a3f935594a09) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage 0.8.0: three new stages to play a paperstage on. `grocer` is kraft paper with block-print pictures and stamped headings, `noir` a 1940s picture house in black and white, `cyanotype` a sun print that exposes every picture white on Prussian blue.

- [#1362](https://github.com/rizom-ai/brains/pull/1362) [`782eb61`](https://github.com/rizom-ai/brains/commit/782eb61a3b437dc83e04d8f8aa9cd21c33ac68f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain has one budget for the model calls it makes for other people, set in Studio under Brain → Spending: a monthly budget and an optional daily ceiling, with what each feature spent this month and today. With no budget set, paid calls for others are refused and the dashboard says so. Features reserve their worst-case cost before a call and settle the measured cost after, through the new `spend:reserve`, `spend:settle` and `spend:status` contracts. Public Ask and the Paperstage editor move onto it in the next releases.

## 0.2.0-alpha.950

### Patch Changes

- [#1359](https://github.com/rizom-ai/brains/pull/1359) [`c3dfab5`](https://github.com/rizom-ai/brains/commit/c3dfab5ab2ea1e52dd42ba4c0b8bf85d90f197fc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask box answers in the brain's own name on a page that does not name whose brain it is, instead of "Brain". A page's own name still comes first.

- [#1358](https://github.com/rizom-ai/brains/pull/1358) [`507ce9c`](https://github.com/rizom-ai/brains/commit/507ce9c57b0a1a74bd83b08891dae497d433af64) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The paperstage gallery no longer closes on an iPhone: a card's live preview loads only while the card is in view and is let go after it leaves.

## 0.2.0-alpha.949

### Patch Changes

- [#1351](https://github.com/rizom-ai/brains/pull/1351) [`03c83d3`](https://github.com/rizom-ai/brains/commit/03c83d3951e1ef338fc65ec3e3a3b40ca7738a99) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Drawing on Paperstage is now free with an email. At the first "Draw it", the drawer asks for an address and mails a link. The link works once, within half an hour, and lets that browser draw for 90 days. Each address can draw five pieces or strips a day. A draw that fails isn't counted. Once the brain's daily spend on drawing is used up, the editor says drawing is back tomorrow. The outline you were writing waits for you when you come back from the link. The editor, sets, Write it, presenting and PDF stay open without an email.

  Unless the visitor ticks "No news, thanks", their address joins the brain's newsletter through its configured provider. The brain keeps when they chose, the notice they saw and what they chose. On a brain without a newsletter, the additions wait until one is set up. Other plugins can now add readers to the newsletter, or take them off, through `newsletter:subscribers`.

## 0.2.0-alpha.948

### Patch Changes

- [#1357](https://github.com/rizom-ai/brains/pull/1357) [`587524b`](https://github.com/rizom-ai/brains/commit/587524b56cc36aee55761fa5475227d5bbed4bc8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A page that shows the Ask box can offer questions to start from: clicking one puts it in the box and opens it, and the visitor still sends it. A brain's Ask copy (title, introduction, suggested questions and the heading over its FAQs) is now readable by a site through the `@brains/ask-content:content` data source, and `@rizom/site` exports `AskBox` and `AskQuestions` so any site package can present the box.

## 0.2.0-alpha.947

### Patch Changes

- [#1356](https://github.com/rizom-ai/brains/pull/1356) [`5499c70`](https://github.com/rizom-ai/brains/commit/5499c70d1df9945a4ca17bf800710e53be9f63b6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor says things once, in one way. How to write a screen (`##`, and `###` for a detail) now sits beside the outline at every width instead of disappearing on smaller screens. The paper picker is called Paper color, apart from the stage called Paper. A picture added before you place the caret goes on the title screen instead of into the outline's settings. On a phone, the description of a piece to draw gets its own row, and piece names wrap instead of being cut.

## 0.2.0-alpha.946

### Patch Changes

- [#1355](https://github.com/rizom-ai/brains/pull/1355) [`fb559f3`](https://github.com/rizom-ai/brains/commit/fb559f330fa511fee083bf069d82de50232178c6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Saving an opportunity works on a running brain. Before, every new opportunity was refused because its check looked for fields the brain never handed it; the status rules (a passed opportunity names why, a submitted one says when) are now checked with the record's fields.

- [#1354](https://github.com/rizom-ai/brains/pull/1354) [`f2f17c6`](https://github.com/rizom-ai/brains/commit/f2f17c6094738b8746a705e42e58f58116551767) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor's Effects become Screen: what the screen you are writing does, named for it, with what it does now marked. Plain, Sets the scene, Two sides, Detail behind it, Start clean, and Look down, level or up, each said in plain words and each undone by pressing it again. It changes the screen's settings wherever they are written, never adding a second set, and drops the choices that played as a plain opening. On a phone, the panels act on the place you were writing.

## 0.2.0-alpha.945

### Patch Changes

- [#1353](https://github.com/rizom-ai/brains/pull/1353) [`1741f56`](https://github.com/rizom-ai/brains/commit/1741f5642784299794d7d633e618878a40769b1f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's daily spend cap is now the brain's only daily limit on drawing, writing outlines and answering on stage. The fixed counts (a hundred pieces and a hundred outlines a day, forty answers an hour) are gone, so raising `plugins.paperstage-intake.spend.dailyCapUsd` for a launch day lets the brain draw as much as the new cap pays for. Each network still draws or writes at most six times an hour, and each showing asks at most five times an hour.

## 0.2.0-alpha.944

### Patch Changes

- [#1352](https://github.com/rizom-ai/brains/pull/1352) [`b2113b6`](https://github.com/rizom-ai/brains/commit/b2113b642653a3e7b8b29edab0f2fad8b42ae621) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor shows what stands on the screen you are writing, in a strip under the stage, including pictures an earlier screen keeps on stage. Click one to change it; its × takes it off this screen. A kept picture is taken off from here on, and stays on the screens before.

- [#1350](https://github.com/rizom-ai/brains/pull/1350) [`a87a23a`](https://github.com/rizom-ai/brains/commit/a87a23a63d467211cdb01ded67eaba278fc8f156) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage pages play on paperstage 0.7.0: a full-width picture hung from the top is a sky behind the scenery, clear of haze and reaching down to the scenery on a phone; words stand on a slip of paper each stage dresses; theatre hangs its headings on placards and riso knocks the paper out round them, so they read over any sky.

## 0.2.0-alpha.943

### Patch Changes

- [#1349](https://github.com/rizom-ai/brains/pull/1349) [`44cc808`](https://github.com/rizom-ai/brains/commit/44cc808cca2641c9770f86bd1a7a160a9133af00) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor lets you change a picture after you add it. Click it on the stage, or put the caret on its line, and "This picture" opens: where it stands, its size, how far back, how it comes in and on which press, when it leaves or that it stays for the next screens, and taking it off. Each change is one edit your browser's undo takes back. The stage now follows the caret, showing the screen you are writing with every press played, and a new picture goes after a screen's settings instead of between them and its heading.

## 0.2.0-alpha.942

### Patch Changes

- [#1346](https://github.com/rizom-ai/brains/pull/1346) [`eefe010`](https://github.com/rizom-ai/brains/commit/eefe01059dadab6dbb324277b2f573b7503e5587) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The link conversion (`system_convert-links`) now converts links in posts, decks, FAQs, newsletters, seminars and every other type whose fields sit in its header. It checked each rewrite against the body alone, which these types cannot read without their header, so it left every link in them as written. A FAQ's list of sources still stays as written.

- [#1344](https://github.com/rizom-ai/brains/pull/1344) [`1467405`](https://github.com/rizom-ai/brains/commit/146740598e1b79f9a0a544027602becdb613b1a6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can keep an opportunity pipeline: add `opportunity` to keep one restricted record per grant, fellowship, programme, call, client or partnership, with its status (watch, in, drafting, submitted, won, lost, passed), deadline, decision date, amount and who applies. A passed record keeps its reason and a submitted one its date. The Dashboard shows admins what is due in the next 30 days and what is waiting on a decision. `defaultApplicant` sets who a new record is for when the request names no one.

- [#1343](https://github.com/rizom-ai/brains/pull/1343) [`428892a`](https://github.com/rizom-ai/brains/commit/428892acd6799eddcc6791c32647df3817c670c1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage pages play on paperstage 0.6.3: the bar keeps to playing, with Presenter view and Save as PDF behind ⋯, and on a phone the stage is lit edge to edge instead of a narrow sheet down the middle.

- [#1341](https://github.com/rizom-ai/brains/pull/1341) [`935bcf4`](https://github.com/rizom-ai/brains/commit/935bcf4475ce11fe916cce5978f23000f3787181) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new paperstage's "ready" note folds away once you start presenting, so it no longer covers words placed at the top right; open it again from its heading.

- [#1347](https://github.com/rizom-ai/brains/pull/1347) [`4a72742`](https://github.com/rizom-ai/brains/commit/4a72742cec12f34f39d9d4754a90eae0ed644ad4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage's paid calls (drawing, writing an outline, answering on stage) now have a daily spend cap, $5 a day unless the owner sets `plugins.paperstage-intake.spend.dailyCapUsd`; once it is spent, they are refused until the next UTC day. Answer limits are now remembered across restarts and shared by every process, as drawing and writing already were.

- [#1345](https://github.com/rizom-ai/brains/pull/1345) [`ee0c3ed`](https://github.com/rizom-ai/brains/commit/ee0c3ed5d380cbe1e027ee8b798a7260bd829a3e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor opens on a starter instead of a sample talk: say what your talk is about and the brain writes it, start from one of the published samples (each shown as a picture of its opening), or write your own. The "Start from…" menu is gone.

## 0.2.0-alpha.941

### Patch Changes

- [#1342](https://github.com/rizom-ai/brains/pull/1342) [`ce18f06`](https://github.com/rizom-ai/brains/commit/ce18f06262492ad1c1f70016c6e1fb413079771d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - After an update, the Paperstage editor and player load the new version at once: their scripts are named by their content, so no browser or cache keeps running an old copy against a new page.

## 0.2.0-alpha.940

### Patch Changes

- [#1340](https://github.com/rizom-ai/brains/pull/1340) [`0cbe70f`](https://github.com/rizom-ai/brains/commit/0cbe70f8697c60a6eaa2684b3ae9b1938a34299c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Save as PDF on a paperstage page gives a small file that keeps the look: a deck of pictures prints at a few megabytes instead of tens or a hundred, with its shadows, the air before far scenery, the paper's grain and the lamp's fall-off still there (paperstage 0.6.2).

- [#1339](https://github.com/rizom-ai/brains/pull/1339) [`dd0fdd9`](https://github.com/rizom-ai/brains/commit/dd0fdd995980c91471eaed6685a6301913c7ac3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor writes an outline for you: open "Write it", say in a sentence or two what your talk is about, and the brain writes it as a paperstage staged with the pieces your stage offers, in scenes of layered scenery. Your own outline is one undo away, or one "Put mine back" on a phone. Each network can ask six times an hour and a brain a hundred times a day.

## 0.2.0-alpha.939

### Patch Changes

- [#1337](https://github.com/rizom-ai/brains/pull/1337) [`2c1348c`](https://github.com/rizom-ai/brains/commit/2c1348ccf3918ddeee15d3bb201ae7c984744198) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A replaced image now shows on the site: an image at its own address (`/images/<name>.png`) is cached like a page, for an hour, instead of for a year, so a new picture under the same name reaches visitors after the next build. Resized copies, which are named by their content, are still cached for good.

- [#1338](https://github.com/rizom-ai/brains/pull/1338) [`29837d2`](https://github.com/rizom-ai/brains/commit/29837d29de388f90ea720499f3476bad45b69be2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor can draw a layer of scenery as well as a piece: pick "A layer of scenery" and how far back it stands (far off, at the back, in the middle, near or up front), describe it, and the brain draws a full-width strip in the stage's style, cut shallow for its depth with a straight bottom, and puts it on the screen along the bottom, kept across screens. Near and front layers are drawn smaller and repeated once, mirrored, so their shapes stay whole.

## 0.2.0-alpha.938

### Patch Changes

- [#1336](https://github.com/rizom-ai/brains/pull/1336) [`1737e4e`](https://github.com/rizom-ai/brains/commit/1737e4e5761e9dfe0be988a761f82394f981103d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A file of a type that keeps its bytes as an asset, such as a drawn paperstage piece, now imports from the content repo: its bytes are read as bytes instead of as text, so a piece restored or added in git appears on the site.

- [#1335](https://github.com/rizom-ai/brains/pull/1335) [`9766151`](https://github.com/rizom-ai/brains/commit/976615166908d996f591ecef6449072628d13cf9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage pages play on paperstage 0.6.1: a paperstage names the `paper` it is played on (cream, white, kraft, black or indigo) instead of a backdrop, the editor offers the papers, and scenes can stand in five depths with the far ones in the stage's air. The presenter view and Save as PDF from 0.5.0 come with it.

## 0.2.0-alpha.937

### Patch Changes

- [#1334](https://github.com/rizom-ai/brains/pull/1334) [`b596f14`](https://github.com/rizom-ai/brains/commit/b596f145f20dc283ad0a80216030755795dd2e9a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The paperstage editor works on a phone: the stage is a 16:9 strip above the outline, so you write and watch at once; Pictures, Effects and Look sit along the bottom and open a full-width panel over the outline; and the editor fits itself above the keyboard.

## 0.2.0-alpha.936

### Patch Changes

- [#1332](https://github.com/rizom-ai/brains/pull/1332) [`5731bde`](https://github.com/rizom-ai/brains/commit/5731bde51595ef1a9a81b2fee9397896107451c2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A drawn paperstage piece survives being read back from its file, as on a new server or after a sync: its format and size come from the picture itself, and what was asked for it is kept when known. A WebP with transparency now reports its real width and height instead of zero.

## 0.2.0-alpha.935

### Patch Changes

- [#1331](https://github.com/rizom-ai/brains/pull/1331) [`dee1013`](https://github.com/rizom-ai/brains/commit/dee1013e8d6d3f86f1cf6332ab82f05b2ed5448c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Drawing a piece works on a hosted brain: behind the brain's own proxy, the editor's request is recognized as coming from the brain's own https page, and each visitor's hourly limit is their own instead of shared by everyone.

## 0.2.0-alpha.934

### Patch Changes

- [#1330](https://github.com/rizom-ai/brains/pull/1330) [`9ffc3e9`](https://github.com/rizom-ai/brains/commit/9ffc3e9cb917a2e23fce3c66db948f01d59d22c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor can describe a piece in the paperstage editor and have the brain draw it in their stage's style: it comes back as a cut-out, goes on the screen being written, and plays from the paperstage's link. Each network may draw six pieces an hour, and the brain a hundred a day.

## 0.2.0-alpha.933

### Patch Changes

- [#1326](https://github.com/rizom-ai/brains/pull/1326) [`e65a3da`](https://github.com/rizom-ai/brains/commit/e65a3da95e25c0ef5ed3a5883cfe5bf83990c0ca) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Social previews use an image's stored file (JPEG or PNG) instead of its optimized WebP variant, so LinkedIn and other crawlers that read only JPEG, PNG or GIF show the card.

- [#1328](https://github.com/rizom-ai/brains/pull/1328) [`b057665`](https://github.com/rizom-ai/brains/commit/b05766501af09623f6007020cd441bc2e4f0c367) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A published paperstage names the pieces of published sets by the files the site serves, instead of carrying each picture inside the page: pages that weighed megabytes now load their pictures separately, and the browser caches them.

## 0.2.0-alpha.932

### Patch Changes

- [#1323](https://github.com/rizom-ai/brains/pull/1323) [`3fcbbb7`](https://github.com/rizom-ai/brains/commit/3fcbbb72edcc2a183f84f25a3d2755e81b02505c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Paperstage sets: a brain's own sets of cut-out pieces are content (`paperstage-set`, published to offer them). The editor's drawer shows one set at a time, the brain's sets first and those suiting the stage before the rest, and their pieces can be backdrops. Pasted paperstages show those pieces and still no other pictures.

## 0.2.0-alpha.931

### Patch Changes

- [#1327](https://github.com/rizom-ai/brains/pull/1327) [`3cf043c`](https://github.com/rizom-ai/brains/commit/3cf043c60185e58aeb478b449903af4ad6a804f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Following a link to another brain's entry now opens what your brain can show you, not only a page.

  - **A copy your brain holds opens from here.** When your brain keeps a shared copy of the entry a link names, following the link opens that copy without asking the other brain: in Studio, the copy's entry, read-only; in Obsidian and Neovim, its file at `@brain/type/id.md`. A copy whose owner stopped sharing it does not count, and the copy's own visibility decides who sees it.
  - **An entry a trusted brain shares with yours opens as its text.** When a brain that trusts yours shares an entry with it and your brain keeps no copy, following a link to it shows the entry's text, read-only: in Neovim, in a buffer named `brain://@brain/type/id`; in Obsidian, in a window over your note; in Studio, in a new tab. Only people at trusted or above see it, as with shared copies. Nothing of it is kept.
  - **Older editors keep working as before.** The drive's `.brain/resolve` gives copies and shared text only to an editor that asks for them with `readable=1`. An older Obsidian or Neovim plugin, or an older `brain vault`, gets the same answers as before: a page, or that there is none.

## 0.2.0-alpha.930

### Patch Changes

- [#1322](https://github.com/rizom-ai/brains/pull/1322) [`fe692e7`](https://github.com/rizom-ai/brains/commit/fe692e7ad571a1ebf608480c7cb02cd95c0c7944) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Another brain's entry now has one address everywhere: `@brain/type/id`, as in a link like `[[@yeehaa.io/post/x]]`.

  - **References and shared copies hold that address.** Their `sourceBrain`, `sourceEntityType` and `sourceEntityId` fields are replaced by one `address` field. A reference keeps `sourceUri` as where it came from. Your stored references and shared copies are moved to the new form once, when the brain starts after this update; nothing else about them changes. A reference's brain is the domain its author's `did:web` names, or else the host of its page.
  - **Shared copies on the drive.** A copy of another brain's entry sits on the drive and in a synced vault at its address, `@brain/type/id.md`, as its owner wrote it. A link to the entry then opens the copy in Obsidian and Neovim, read-only. The drive refuses to save, delete or add anything there, and the vault puts back any edit made there. Connected brains' own records (`agent/`) are no longer on the drive.
  - **Shared entries resolve between trusted brains.** A link to an entry another brain shares with yours, not only a public one, now resolves when that brain trusts yours. Brains from before this update answer as they did.
  - **A link that stops resolving is flagged in the Inbox.** When an entry a link points at is gone, or its brain stops answering, the Inbox says so. The link itself is left as you wrote it.

## 0.2.0-alpha.929

### Patch Changes

- [#1315](https://github.com/rizom-ai/brains/pull/1315) [`5577ad7`](https://github.com/rizom-ai/brains/commit/5577ad76cc46eec0a5209dbbcb7f7201a5c299c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can now tell when people discuss its work on Hacker News. Add `discussions` and `hacker-news` to a brain: every 15 minutes it looks for Hacker News stories and comments that link to the brain's domain (and any listed under `plugins.hacker-news.domains`), and lists each thread in the Inbox under **Discussions** with its points, comment count and what is new. Opening a thread shows its newest comments; **Done** quiets it until more comments arrive, and **Dismiss** quiets it for good. Comments are read from Hacker News when a thread is opened and never stored.

## 0.2.0-alpha.928

### Patch Changes

- [#1320](https://github.com/rizom-ai/brains/pull/1320) [`2651f57`](https://github.com/rizom-ai/brains/commit/2651f577847fadc40e99cfa6042ae562c9f76e40) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor has a Backdrop picker beside the Stage picker: ridges, none, or one of the drawn pieces, written into the outline's frontmatter and shown behind its opening screen.

- [#1321](https://github.com/rizom-ai/brains/pull/1321) [`f73cb9e`](https://github.com/rizom-ai/brains/commit/f73cb9efd9a5eb676e8fe6833b2415ec83545aea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor works on a phone: the controls wrap, the stage gets most of the screen, and the outline follows below it.

## 0.2.0-alpha.927

### Patch Changes

- [#1317](https://github.com/rizom-ai/brains/pull/1317) [`191aeeb`](https://github.com/rizom-ai/brains/commit/191aeeb5a90fe3fefb57c74e91a206d639e6b278) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site can name the image its links preview with: `ogImageId` in its site info names an image entity, and every page that has no preview image of its own (`og:image`, `twitter:image`) uses it, as an absolute URL.

## 0.2.0-alpha.926

### Patch Changes

- [#1319](https://github.com/rizom-ai/brains/pull/1319) [`0d876ea`](https://github.com/rizom-ai/brains/commit/0d876eab6c344e292a9a55321aae39b644ad616c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor who keeps a paperstage they made can also ask to show it in the site's gallery. The ask arrives with the claim in the owner's Inbox, which offers "Show in the gallery": approving publishes the paperstage under a slug of its own, and it appears on the paperstages page.

- [#1318](https://github.com/rizom-ai/brains/pull/1318) [`160f535`](https://github.com/rizom-ai/brains/commit/160f5353a719bab8b05f7c3264844b57b3e3b688) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The paperstages page is a gallery: each card shows the paperstage's own opening screen, live and scaled down, with its title, line, occasion and date, and opens it on a click.

## 0.2.0-alpha.925

### Patch Changes

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`fab4df0`](https://github.com/rizom-ai/brains/commit/fab4df056ec6b280f37fb7a483d481fd0f793d18) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor has an Effects drawer that writes the format's comments for the screen being written: Turn over (a counter screen and its back), Context, Detail (a `###` behind the screen), Keep in view, and how the screen arrives (slide, lift, turn, fold, stay).

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`b59f6c8`](https://github.com/rizom-ai/brains/commit/b59f6c8dbea991e0f97a1c82eb4c549fa309e2a4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A paperstage made in the editor can name a drawn piece as its backdrop (`backdrop: landscape-mountains`), shown behind its opening screen in its stage's inks; before, only `ridges` and `none` were kept.

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`05d7b17`](https://github.com/rizom-ai/brains/commit/05d7b17e0751e4ef3894ce40f8f151c24f711f48) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Paperstage outline can show drawn cut-outs without an image of its own: the try page's editor has a Pictures drawer with the `paperstage` library's landscape set (0.4.0), and a click puts a piece on the screen being written. A pasted paperstage shows these pieces, in the inks of its stage, and still no other pictures. The pieces are served at `/paperstage/cutouts/<palette>/<id>.svg`.

  A made paperstage's link previews when shared: its page carries Open Graph and Twitter tags with its title and the Paperstage card (`/paperstage/card.jpg`), and its note has a Copy button for the link.

- [#1316](https://github.com/rizom-ai/brains/pull/1316) [`b7c63c3`](https://github.com/rizom-ai/brains/commit/b7c63c3ee1d005e7c81ca5de2c1336dc83fb4cbc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage editor can start from a published paperstage: a "Start from…" menu lists the brain's published paperstages (`/paperstage/examples.json`) and loads one's outline, with its title and stage (`/paperstage/source/<slug>.md`); it asks before replacing an outline already written. A published paperstage's page shows the drawn cut-outs too, inline in its stage's inks.

## 0.2.0-alpha.924

### Patch Changes

- [#1314](https://github.com/rizom-ai/brains/pull/1314) [`fd431b1`](https://github.com/rizom-ai/brains/commit/fd431b19dc44d92ac5e01749497d6c50c83a871a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A link on a Paperstage screen can be clicked again when a cut-out stands over it: cut-outs no longer take clicks (the `paperstage` library 0.3.3).

- [#1314](https://github.com/rizom-ai/brains/pull/1314) [`4a33573`](https://github.com/rizom-ai/brains/commit/4a33573a37d889906cce21648ba50b60b866a540) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Paperstage try page (`/paperstage/new`) is an editor: the outline on the left, the stage playing it on the right as it is written, a stage picker that writes `stage:` into the outline, and one button that makes it a paperstage. It posts through the forms engine as before. A built-in form may now render its own section (`render`); the engine still issues the token and handles the post. Paperstage now uses the `paperstage` library 0.3.3, whose stage sizes its words by itself, so it plays in a panel.

## 0.2.0-alpha.923

### Patch Changes

- [#1313](https://github.com/rizom-ai/brains/pull/1313) [`302ba22`](https://github.com/rizom-ai/brains/commit/302ba229eb74a4abcebf6d2d38cbdc60fce4c0dc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The link conversion (`system_convert-links`) no longer rewrites a link that is part of what an entry stores, such as an item in a FAQ's list of sources. A link is converted only when the entry still reads back with it converted. A confirmed conversion now names any entry that refused its rewrite, and still writes the others.

## 0.2.0-alpha.922

### Minor Changes

- [#1311](https://github.com/rizom-ai/brains/pull/1311) [`5938265`](https://github.com/rizom-ai/brains/commit/5938265e403262dd6f39f253e8ef0e9576727b72) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Storyfold is renamed Paperstage: the library is `paperstage` on npm (0.2.0, stylesheet `paperstage.css`, script `paperstage.js`, CSS prefix `ps-`), the entity type `paperstage`, the capabilities `paperstage`, `paperstage-intake` and `paperstage-answer`, the routes `/paperstages` and `/paperstage/…`, and a claim's `paperstageId`. A brain's `storyfold` content moves to a `paperstage` directory, its images and prompt with it.

## 0.2.0-alpha.921

### Patch Changes

- [#1312](https://github.com/rizom-ai/brains/pull/1312) [`8e790b1`](https://github.com/rizom-ai/brains/commit/8e790b13f6921d899f6e989fc705932e6959329d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The link conversion (`system_convert-links`) now also converts Markdown links that point at one of the brain's own entries, whether written as `[words](type:id)`, as a page path like `/docs/some-page`, or as a full address on the brain's own site. Each becomes `[[type/id|words]]`, keeping its words and any heading. Links to other brains and other sites stay as written. As before, the first call only reports what it would change, and nothing is written until it is confirmed.

- [#1309](https://github.com/rizom-ai/brains/pull/1309) [`b37a06c`](https://github.com/rizom-ai/brains/commit/b37a06c5f4564d78e836d79186fa8201f0a50aac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Searching connected brains costs the brains you ask less: when both brains use the same embedding model, the brain asked compares meaning directly instead of embedding your words again.

  - Your brain embeds your words once per search across brains, and only when at least one brain will be asked. It sends that vector beside the words to every brain it asks.
  - The vector is of exactly the words sent, at most 500 characters: what you typed, or for Related across brains the note's title and opening. It is never the stored meaning of a whole note.
  - A brain on the same model, size and prompt revision compares the vector and makes no embedding call of its own. Any other brain, including one from before this release, searches your words as it did.
  - The brain asked still sets its own limits: 60 searches an hour from one brain, the daily budget, and `busy` past either.
  - If embedding fails or is slow, your brain sends the words alone, and the search goes on.

## 0.2.0-alpha.920

### Patch Changes

- [#1310](https://github.com/rizom-ai/brains/pull/1310) [`6301cce`](https://github.com/rizom-ai/brains/commit/6301cce8018ed9b6620a96d9af5e39858713526d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Administration page now offers "Add a person" on the People tab as well as on Invitations, so you can add someone from the list of everyone who has access.

## 0.2.0-alpha.919

### Patch Changes

- [#1304](https://github.com/rizom-ai/brains/pull/1304) [`054803d`](https://github.com/rizom-ai/brains/commit/054803de949b11759e2bda080d304f053d0b0843) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Opening Ask beside an entry no longer rebuilds the editor, so the writing keeps its cursor, scroll and undo history. Ask now puts the cursor in its message box when you open it, and gives focus back to the Ask button when you close it. A dropdown's hint in an entry's fields now shows below it, as other fields' hints do. On the dashboard, the empty network message, the topic list's numbers and counts, and the network map's key are easier to read, and screen readers read each map label once.

## 0.2.0-alpha.918

### Patch Changes

- [#1308](https://github.com/rizom-ai/brains/pull/1308) [`19122c2`](https://github.com/rizom-ai/brains/commit/19122c27d0473ac7363131f02daeb9b8e4291cdc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Related can show what the brains yours is connected with hold near the note you are in, when you turn it on.

  - It is off by default, and nothing leaves your brain while it is off. Turn it on per editor: **Related across connected brains** in Obsidian's plugin settings, `related = { other_brains = true }` in Neovim's setup.
  - When it is on, the related panel or pane lists their entries under "Other brains", below your own brain's, each marked with its brain. A click in Obsidian, or Enter in Neovim, opens one as a link to it opens.
  - Your brain asks them with the note's title and opening, at most 500 characters in all, never the whole note. It asks only after you have stayed on a note for two seconds, and once until you save the note. A brain that is busy or does not answer is named there, and not asked again for now.
  - The drive's `.brain/related` takes `&brains=all`, or a comma list of domains, as `.brain/search` does, and answers with `others`, `notAnswering` and `busy`; `brain vault --json` passes `brains` on in a `related` line.

## 0.2.0-alpha.917

### Patch Changes

- [#1305](https://github.com/rizom-ai/brains/pull/1305) [`f9c463e`](https://github.com/rizom-ai/brains/commit/f9c463ea0e8609c0912f941c0fe5ba7306f64cc2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A source your brain's answer drew from another brain now opens as a link to that brain's entry does.

  - When your brain asks a brain it is connected with, each source that brain cites carries its address, `@yeehaa.io/post/scale`, made from that brain's domain and the entry's type and id.
  - In Neovim's Ask pane such a source shows its address. Enter opens it as `gf` opens a link to it: its page in the browser, or why it cannot open. `i` on it inserts `[[@yeehaa.io/post/scale|Its Title]]` at the cursor in the note beside the pane.
  - In Obsidian's Ask panel a click on such a source opens it the same way, and **Insert link** puts that link at the cursor in your note.
  - In Studio's chat a source with a page still opens that page. One without a page opens through its address, in a new tab.
  - The drive's Ask answer gives such a source as `address` beside its `url`, never as a file of yours; `brain vault --json` passes it on.

- [#1306](https://github.com/rizom-ai/brains/pull/1306) [`a5a4fc2`](https://github.com/rizom-ai/brains/commit/a5a4fc29440e2f6f7ed042d31fbb85981dc46ec8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The newsletter signup in a site's footer is easier to read: its small label is a little larger and in the site's muted text color instead of a faded accent. Filled buttons set their words in the color each theme picks to read on its accent, and a hovered button's color shifts away from its words instead of toward them, so the words stay readable at rest and under the pointer in light and dark mode. Themes that don't pick their own colors look the same at rest.

- [#1307](https://github.com/rizom-ai/brains/pull/1307) [`e3e771e`](https://github.com/rizom-ai/brains/commit/e3e771eb709b0e083c4610d0ed26d877d956bac4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A followed folder that you delete stays deleted.

  - Before, a sync running at that moment could write into the folder and so make it again. `brain vault` then took it for still there and kept following. Files and the sync state are now only written into a folder that still exists, so following stops and says the folder is gone.

## 0.2.0-alpha.916

### Patch Changes

- [#1299](https://github.com/rizom-ai/brains/pull/1299) [`db7735f`](https://github.com/rizom-ai/brains/commit/db7735f58704c5b911775c6e31f5799203036fdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Link to an entry of a brain yours is connected with, from your editor: `[[@yeehaa.io/post/scale|Scale Without a Center]]`.

  - In Neovim, type `[[@` and completion offers the brains yours is connected with. Pick one and type a few words: completion offers that brain's entries, and picking one writes the link with its title. `gf` on such a link opens the entry's page in the browser, or says that its brain does not answer or shows no such entry.
  - In Obsidian, the same after `[[@`. Clicking such a link opens the entry's page in the browser, where Obsidian would otherwise make a new file of it.
  - In Studio's editor, a ⌘-click on such a link opens the entry's page in a new tab.
  - The page comes from what your brain last heard of a link you saved, or from asking that brain now. Only the words you type are sent to it.
  - The drive answers `.brain/brains` with the brains you may link to and `.brain/resolve?address=@brain/type/id` with an entry's title and page; `brain vault --json` passes both on as `brains` and `resolve` lines.

## 0.2.0-alpha.915

### Patch Changes

- [#1302](https://github.com/rizom-ai/brains/pull/1302) [`454aee9`](https://github.com/rizom-ai/brains/commit/454aee97746485f80e31525f1f61c5bce1316be3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Small words in a site's accent color (labels, links, dates, the current page in a list, words that light up on hover) can use a deeper shade of the accent when the accent itself is too light to read at that size. Large headings, buttons, borders and other colored shapes keep the accent itself. Themes that don't name a deeper shade look exactly as before.

## 0.2.0-alpha.914

### Patch Changes

- [#1301](https://github.com/rizom-ai/brains/pull/1301) [`1afee20`](https://github.com/rizom-ai/brains/commit/1afee20a470570468962b7dc922215e0d53ee551) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site's `themeMode` can be `system`: its pages follow each visitor's own light or dark preference (and its changes) until the visitor picks one with the theme switch. The markup still states a theme, dark until the script settles it before paint; a form's own page follows the visitor the same way, and a deck carousel, an image with no visitor to follow, is drawn dark.

- [#1303](https://github.com/rizom-ai/brains/pull/1303) [`dc1782e`](https://github.com/rizom-ai/brains/commit/dc1782efe465a2fe0761d91a45ac17ce859b7139) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A file moved in a synced folder or vault while a sync is reading it is no longer mistaken for a deletion.

  - Before, the sync could list the folder before the move and read it after, see the old file gone with no new one, and hold its deletion for your yes, or stop with an error. It now leaves a file that went away while it was being read to the next sync, which the move itself starts, and which moves the entry in your brain.

## 0.2.0-alpha.913

### Patch Changes

- [#1300](https://github.com/rizom-ai/brains/pull/1300) [`222bd53`](https://github.com/rizom-ai/brains/commit/222bd532d3b5cf4eb706b40d2382dab4af06da9f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The board declares the lifecycle of action items:

  - A lifecycle can name the one entity type it governs, for a workspace that links every type; the shell refuses its steps on any other type.
  - A step whose action asks a fixed question carries it, and Studio asks it before taking the step.
  - The board declares To do → Doing → Blocked → Done, with Dropped off the path, and its steps as their own actions (start, block, finish, reopen, drop) in place of `move`. A card's moves and drop targets come from the declaration, and an action item's own page in Studio offers the same steps.
  - `@rizom/brain/services` exports `entityLifecycleSchema`, `lifecycleStepsFrom` and their types.

## 0.2.0-alpha.912

### Patch Changes

- [#1213](https://github.com/rizom-ai/brains/pull/1213) [`1ba01a6`](https://github.com/rizom-ai/brains/commit/1ba01a6cc12a9f820df7ca2aa20cb0bfd27ff1ae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An agent's file no longer carries its ATProto card refresh state: `cardCid`, `cardLastError`, `cardFailureCount`, `cardUnavailableAt` and `cardStaleAfter` are retired fields. An agent file that still has them imports as before and is written back without them on the next start. The card refresh keeps its state in the brain's runtime state, as it has since those fields stopped being written, and no longer starts an agent's record from the fields in its file.

## 0.2.0-alpha.911

### Patch Changes

- [#1296](https://github.com/rizom-ai/brains/pull/1296) [`7606608`](https://github.com/rizom-ai/brains/commit/76066082b68edb22bd50ec9c4d0441424247b8e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard explains itself:

  - Plain words for the maps: "Topics", "placed by meaning", "Reference" and "Other"; on the network "Connected agents", "This brain", "seen through a peer" and "group".
  - The knowledge map says how many of the public entries it holds, and an empty map or network drops its legend and zeros. An empty network says how to connect one instead of an amber "Waiting".
  - On a tablet the topic index sits under the map, so the map keeps its size. Crowded labels stay near their topic, and two shortened labels never read the same.
  - System says each thing once: one health band, empty maps as a state rather than a fault, no repeated entity counts.
  - "What is this" says what a brain is; "What I hold" adds up the rest past four types; linked rows carry an arrow.

## 0.2.0-alpha.910

### Patch Changes

- [#1298](https://github.com/rizom-ai/brains/pull/1298) [`83c4148`](https://github.com/rizom-ai/brains/commit/83c41489b4859810d1103478738289bfbbace59c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Storyfold 0.1.2: the `riso` stage (a risograph print, with fluorescent inks on black at night), the `theatre` stage (a paper theatre, light and dark) and the `dusk` stage, and a stage's typefaces load on its page.

## 0.2.0-alpha.909

### Patch Changes

- [#1297](https://github.com/rizom-ai/brains/pull/1297) [`ad7eec6`](https://github.com/rizom-ai/brains/commit/ad7eec601ed0f88066c6fa6cc128b4ebf87b0753) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Search the brains yours is connected with, from your editor.

  - In Neovim, `:Brain search! tea ceremonies` searches your brain and every brain it is connected with. Their entries follow yours in the quickfix list, each marked with its brain (`@yeehaa.io  Tea Ceremonies`); Enter on one opens its page in the browser, or says it has none. `:Telescope rizom_brain search across=true` picks from the same.
  - A brain that does not answer within five seconds is named as not answering, and one past its limits as busy; your brain leaves a busy one alone until it takes searches again.
  - Only the words you typed leave your brain, never your notes. No AI model runs on either side.
  - Any brain may search yours: it finds your public, published entries, and your shared ones too when your brain trusts it, each as its title, the passage that matched and its page, never its text.
  - Your brain sets what being searched costs it: at most 60 searches an hour from any one brain (`a2a.searchesPerCallerPerHour`), and each counts against the daily allowance of public questions (`a2a.publicAsks`). Past either, a search is answered as busy.
  - `brain vault --json` takes `brains` on a `search` line (`all`, or a comma list of domains) and answers with what each brain found.

## 0.2.0-alpha.908

### Patch Changes

- [#1295](https://github.com/rizom-ai/brains/pull/1295) [`c267c1e`](https://github.com/rizom-ai/brains/commit/c267c1e8df267d8c8f2dc3e1df0913a8ebe2ad5d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A note can link to another brain's entry, and the site links to that entry's page.

  - Write the link as `[[@yeehaa.io/post/scale-without-a-center|words]]`: the brain's domain after `@`, then the entry's type and id, as a link to your own brain's entry is written.
  - When an entry with such a link is saved, your brain asks that brain where the entry is, and asks again every day. The site links the words to the entry's page there once that brain answers. An entry that brain does not show publicly stays as its words, never a dead link.
  - Any brain may ask yours where one of your public, published entries is. It gets the title and the page, never the text, and no AI model runs to answer.
  - Studio shows such a link as its words for now.
  - A type name is lowercase letters, digits and dashes, starting with a letter, so it is never mistaken for a brain's domain. A plugin registering any other name is refused.

## 0.2.0-alpha.907

### Patch Changes

- [#1293](https://github.com/rizom-ai/brains/pull/1293) [`1316e87`](https://github.com/rizom-ai/brains/commit/1316e8753c4ca20e845f589989d29f68a2087552) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent and knowledge maps can be used without seeing the drawing or holding a mouse.

  - Under the agent map, on the dashboard and on the site, a "List of agents" button opens a list of every agent the map draws, nearest first, with its status (approved, pending review, archived, or a sighting and who introduced it), its kind, its distance and its constellation.
  - On a phone, the dashboard's maps can be scrolled sideways from the keyboard: Tab reaches the map, which shows a focus ring, and the arrow keys pan it. Where a map fits its card, Tab passes it by.
  - The agents on the map no longer take keyboard focus one by one inside the drawing, where a screen reader could not name them. Pointing at or tapping an agent still shows its details.
  - On a site with no theme, the agent section's button and accents use a darker amber, so the button's text is easy to read.
  - On the site, the agent map is drawn as a block again, without a few pixels of extra space under it.

- [#1294](https://github.com/rizom-ai/brains/pull/1294) [`ab81d6b`](https://github.com/rizom-ai/brains/commit/ab81d6bd3a4d7c85db86b630dbab5515925879cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Entity types declare their lifecycle:

  - A Studio workspace declares `lifecycle`: its entity types' states in path order and the steps its actions take between them. It replaces `publishesEntityTypes`.
  - The shell runs the declaration as a state machine (xstate) and refuses a step the entry's current state does not allow, before the action runs.
  - content-pipeline declares draft → queued → published, with failed off the path; its own per-action status checks are gone.
  - Studio draws the path on the entry, with the steps open from where it stands, and asks first for a step whose action needs a confirmation.

## 0.2.0-alpha.906

### Patch Changes

- [#1292](https://github.com/rizom-ai/brains/pull/1292) [`4450e7b`](https://github.com/rizom-ai/brains/commit/4450e7b86067b3354583675ad7ed7902fea31d43) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Names on the agent map and the knowledge map site sections are readable at every screen width.

  - The names on both maps used to shrink with the map: on a phone they were 3 to 5 pixels tall, and on a wide screen 5 to 8. They now render at the site's small text size, never below 11 pixels, on a phone, a tablet and a desktop. This needs no script.
  - On a narrow screen, a name that does not fit is left off the map, not shrunk or set over another name. The map's tooltips and the agents page still carry every agent's name.
  - A topic's name on the knowledge map sits on its own territory, not beside a neighbor's.
  - The knowledge map's key moves under the map as text, in the same size, and wraps on a narrow screen.

## 0.2.0-alpha.905

### Patch Changes

- [#1290](https://github.com/rizom-ai/brains/pull/1290) [`7847d0b`](https://github.com/rizom-ai/brains/commit/7847d0be6b21cd4461f7413aff70241036f0c47c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Publish page has a Calendar under its board: what is scheduled and what went out, in time order, each marked Scheduled or Published and shown in the reader's own time.

## 0.2.0-alpha.904

### Patch Changes

- [#1289](https://github.com/rizom-ai/brains/pull/1289) [`7a19f30`](https://github.com/rizom-ai/brains/commit/7a19f3084838b1361370435e536bb7aa756b15eb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every name on the agent and knowledge maps is easy to read, in light and dark mode, in every theme.

  - Each name on a map now sits on a thin outline in the color of the ground behind it, so a glow, a mist, a ring or a thread passing underneath no longer makes it hard to read.
  - On the agent proximity map site section, agent names, ring distances and second-order sightings used to be drawn in see-through ink. They now use the theme's own text colors.
  - A second-order sighting's name is no longer half-faded. It is set one step quieter than the name of an agent the brain has met, still easy to read, and its mark stays the half-light dot the map's key shows.
  - Ring distances on the agent map are drawn above the threads and glows that cross them.
  - Constellation and topic territory names use the secondary color as text: on the public dashboard it is pulled slightly toward the text color, so it reads on the map's ground in every theme.
  - The knowledge map's key is no longer faded: its names use the theme's muted text color.

- [#1291](https://github.com/rizom-ai/brains/pull/1291) [`e701740`](https://github.com/rizom-ai/brains/commit/e70174088cdd090f6155438b51d486f41ae9c629) Thanks [@yeehaa123](https://github.com/yeehaa123)! - ⌘K does more:

  - Before anything is typed, a Recent group lists the entries last opened in this browser.
  - An action that asks for something can be offered too: choosing it opens its page with its form showing. Invite someone opens Administration's Invitations with Add a person open.
  - With an entry open whose type can be published, Publish this goes through the entry's own confirmation; Ask about it shows only where it can be asked about.

## 0.2.0-alpha.903

### Patch Changes

- [#1288](https://github.com/rizom-ai/brains/pull/1288) [`f5966b0`](https://github.com/rizom-ai/brains/commit/f5966b00a044f94e4593bf3469f8135733d9e344) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entry can be published at a chosen time. On the Publish board, Schedule… on a draft or a queued entry asks for a date and time, in the browser's own time; the entry then waits under Scheduled and goes out when its time comes, whatever its type's usual schedule. A scheduled entry can change its time, go back to publishing in its turn, or back to drafts. The time is kept across restarts. Action forms gain a date-and-time control.

## 0.2.0-alpha.902

### Patch Changes

- [#1286](https://github.com/rizom-ai/brains/pull/1286) [`bafe2fb`](https://github.com/rizom-ai/brains/commit/bafe2fb9a71912058324cae5d5a52cdea858f9c4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Open items and lists read well on a phone:

  - An open Inbox, Memory or Board item has the screen to itself: the list's counts, filters and pager step aside, and the top bar leads back without offering the page's own action.
  - An open Inbox item shows who it is from, when it came and its priority; Inbox actions say "Mark done".
  - An open Board card can be moved, dropped, opened in the editor and traced to its conversation, and no longer repeats its title as its text.
  - Entries without an editable title keep their name on the page.
  - While entries are picked for Refine, the top bar says how many.
  - List pages lose the empty band under the top bar; Library's Compact moves into the filter panel and the pager stops repeating the total.
  - Ask's send button sits at the end of the composer; Save and Publish are shorter in the top bar.
  - Chat's link to an entry names it; Memory's kind filter reads "All kinds".
  - The Library sheet counts images and documents.
  - A chart with marked days names them under it, and the marks show in dark mode.

- [#1287](https://github.com/rizom-ai/brains/pull/1287) [`b0159e6`](https://github.com/rizom-ai/brains/commit/b0159e6652af514f72a7e1b7951bf9298f27cebf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio lays out well on a tablet and a desktop:

  - Filter panels in Library and Chat open in place instead of floating over the results; a pressed control such as Compact is filled, not ringed like focus.
  - The conflict card folds to its title and offers Use latest version and Keep mine directly, each confirmed first.
  - Add a person uses Studio's own selects, and its Delivery label and mode say what they are for; action forms can carry a hint per field.
  - Tag chips sit in line, at one height.
  - Images: the open image is ringed without crossing its title, the grid leaves no empty columns, the details are titled, and an image no entry uses can be deleted.
  - Forms are capped at a readable width and list rows keep their actions near their titles.
  - Home's badge counts each item once.
  - An entry's cover image keeps its own title and alt text folded away.
  - Chat's header links the entry it is about in one pill, so the title keeps its room.
  - The format bar wraps instead of overlapping in a narrow editor.
  - The anchor profile's fields are described in plain words.

## 0.2.0-alpha.901

### Patch Changes

- [#1285](https://github.com/rizom-ai/brains/pull/1285) [`c0aade0`](https://github.com/rizom-ai/brains/commit/c0aade0dc08fee0879b3e0d159c6cb10dc94fceb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Archived agents are readable again, on a site's agents page and on the agent maps.

  - Agents page: archived cards used to be faded, which left the name, domain and description too faint to read comfortably. Archived cards now keep full-strength text and are marked instead with an "Archived" chip in the card's top corner, a dashed border and the page background in place of the card fill, so they still stand apart from connected agents.
  - Agent maps (the dashboard's Network tab and the agent proximity map site section): an archived agent's name used to fade along with its mark until it was barely visible. The faint trace that marks an archived agent stays, matching the map's key, but the name now keeps full contrast and is set in italic so it still reads as archived.

## 0.2.0-alpha.900

### Patch Changes

- [#1283](https://github.com/rizom-ai/brains/pull/1283) [`1aaa75b`](https://github.com/rizom-ai/brains/commit/1aaa75b771b0541bcfaedaaec427174a4bc17c20) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio speaks in plain words, one vocabulary throughout:

  - Labels Studio makes from field and type names read in sentence case, as written labels do ("Published at", "Site info"), keeping acronyms ("OG image"). Prompt titles the brain generated in the old case are corrected at start; Obsidian base files keep their names.
  - Publishing and Site name a type as Library does, from the site's labels ("Field note", not "post").
  - A read-only field shows a date as a date, a choice in words and a field's label rather than its key.
  - A field's schema description shows under it.
  - Skill examples are written one sentence to a box, not as tags.
  - Chat's conversation details name the entry a conversation is about, with a link to open it, and list the files sent in it.
  - The Properties summary names the fields people see, never hidden ones, and counts the rest.
  - Directory sync says "Modified" or "New file" and "Needs attention", not Git codes.
  - The Inbox calls it priority throughout; Memory says Holds and Overturned throughout; every date is written day first.
  - A save says "Saved.", and the conflict card says "This entry changed elsewhere".

## 0.2.0-alpha.899

### Patch Changes

- [#1284](https://github.com/rizom-ai/brains/pull/1284) [`0da8a02`](https://github.com/rizom-ai/brains/commit/0da8a025dfea5eff4a6b8f18d232b099550c1352) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Two syncs of one folder started at once in the same process no longer both win its lock: they now take it one after another. Before, the second could read this process's id in the lock the first had just made, take it for one left behind, and take it over.

## 0.2.0-alpha.898

### Patch Changes

- [#1282](https://github.com/rizom-ai/brains/pull/1282) [`cf08c46`](https://github.com/rizom-ai/brains/commit/cf08c46051d6499bb3331d0b2ae4716079f8e0d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Map legends now show exactly the marks each map draws. Each legend marker is drawn from the same definition the map draws with, instead of being guessed from the entry's wording:

  - Dashboard knowledge map: "High signal" is the hollow ring the map draws, not an amber dot, and "Background" is the small faint dot, not a ring. Published, Skill and Topic zone keep their marks, now at the map's relative sizes.
  - Dashboard agent proximity map (when no network widget draws it): "Pending review" is the purple circle the map draws, not an amber dot. "Second-order sighting" is the purple diamond. "Archived" is faded as on the map. "Constellation" is new in the legend, and "Other agents" appears when an agent with another status is on the map.
  - Network tab's agent map: the key draws the map's own marks instead of text symbols (lit bulbs for a person, a team and an organization, the faint trace of an archived agent), and now also lists pending review, second-order sightings and constellations.
  - The knowledge map drawn by the knowledge-map plugin: its legend lists the same categories as the dashboard's (Published, Skill, High signal, Background, Topic zone), each drawn with the plugin's own mark. Background marks were missing, published lacked its bright core, and the topic border was drawn dashed where the map draws a faint line.

- [#1269](https://github.com/rizom-ai/brains/pull/1269) [`9a15db1`](https://github.com/rizom-ai/brains/commit/9a15db14ace37ba2169caf1306831d2684cd14e1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The storyfold format comes from the `storyfold` library on npm (Apache-2.0): its parser, outline renderer, stage script and stylesheet. `@brains/storyfold-format` keeps only the brain's side: the frontmatter schema, the page template and where the script is served. Markdown in a storyfold is now rendered with raw HTML escaped and unsafe links dropped, and the stage script plays on in a frame without an address.

## 0.2.0-alpha.897

### Patch Changes

- [#1281](https://github.com/rizom-ai/brains/pull/1281) [`9eea980`](https://github.com/rizom-ai/brains/commit/9eea9806e435e286f42e4680210c97a4e86cc5a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The shell now encrypts the secrets a brain stores. It reads the deployment's key from `BRAIN_ENCRYPTION_KEY`, which replaces `ACCOUNT_SETTINGS_ENCRYPTION_KEY`; the old name is no longer read. For each purpose the shell derives a separate key, and it gives plugins a sealer for their purpose, never the key itself. Per-account plugin settings and the Matrix keys a brain holds now use these sealers. Matrix keys stored before this still open. A stored value that isn't sealed is refused. Account settings switch to the shared sealed format: none were stored in the fleet.

## 0.2.0-alpha.896

### Patch Changes

- [#1280](https://github.com/rizom-ai/brains/pull/1280) [`26fff80`](https://github.com/rizom-ai/brains/commit/26fff802dbf25518ea7b5f1d9cd38731bf301bc0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each fleet brain's encryption key is now named `brainEncryptionKey` in its encrypted secrets, and reaches the brain as `BRAIN_ENCRYPTION_KEY`. The key encrypts every secret the brain stores, not only account settings. `secrets:ensure-keys` moves a key stored as `accountSettingsEncryptionKey` to the new name, keeping its value. Until a brain's file is moved, deploys read the key under its earlier name.

## 0.2.0-alpha.895

### Patch Changes

- [#1278](https://github.com/rizom-ai/brains/pull/1278) [`61cc76a`](https://github.com/rizom-ai/brains/commit/61cc76a4887fd020a2e50f4c93ae2a09f7715293) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sync clients can search the brain. The drive answers `GET .brain/search?q=…&limit=…` with the entries found, by meaning where the brain keeps an index of it and by their words where it does not, each as its file, title, type, score and excerpt, as the person may see them. `brain vault --json` passes it on: `{"type":"search","id":1,"query":"…"}` is answered by `{"type":"found","id":1,"status":"ok","entries":[…]}`. Rizom Brain for Neovim uses it for `:Brain search` and `:Telescope rizom_brain search`.

- [#1279](https://github.com/rizom-ai/brains/pull/1279) [`33cb794`](https://github.com/rizom-ai/brains/commit/33cb79424b56bfb4d384d91bdbde255b5b061ff7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A deploy no longer leaves a brain's Matrix bot chatting without encryption. During a deploy the previous process still runs for a moment, and its routine removal of old bot devices also removed the new start's devices. That cut off the new start's encryption setup with a 401. A new start now records its chat device in shared state before it creates any device. An older process that sees a newer device recorded stops tending the bot's devices and removes nothing.

## 0.2.0-alpha.894

### Patch Changes

- [#1274](https://github.com/rizom-ai/brains/pull/1274) [`5f9aeef`](https://github.com/rizom-ai/brains/commit/5f9aeefade4641efb103844faaab0db75cb55070) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A form's tables can be filled in from a file in the owner's own layout. Each table in Studio's form editor now offers "Read your own file": the brain reads a spreadsheet saved as CSV, or a text or Markdown file, and proposes the changes it finds for that table, in the language the editor is showing.

  The review lists each change beside the current value, with a box to leave it out, and lists under "Not placed" anything the brain found but could not match to a row and column. Nothing changes until "Apply". Every review of a sheet brought back now has the same boxes.

- [#1272](https://github.com/rizom-ai/brains/pull/1272) [`98669e7`](https://github.com/rizom-ai/brains/commit/98669e7e814c7dc59bfce9190537ba988f8e4355) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a brain's Matrix bot chats with encryption, the adapter no longer stores its session. The bot gets a fresh device on every start and never reuses a session, so the stored copy only left a live access token in the brain's state. A session stored earlier is removed. A bot chatting without encryption still stores its session, which it reuses across starts.

- [#1275](https://github.com/rizom-ai/brains/pull/1275) [`1fd0246`](https://github.com/rizom-ai/brains/commit/1fd0246b9ef7af2b5fbb6d27d693687c9fe807c1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Words on colored buttons and small colored labels meet WCAG AA contrast (4.5:1):

  - In the Rizom theme's dark mode, words on the bright amber (the public dashboard's Ask button, Studio's buttons, forms) are dark instead of white. In light mode the amber is a shade deeper, so white words on it and amber text on paper both read clearly.
  - The docs pages' main button sets its words in the theme's ink for the accent instead of always white, which was hard to read on a bright accent.
  - A site footer's column labels use the full accent color instead of a faded one.

## 0.2.0-alpha.893

### Patch Changes

- [#1270](https://github.com/rizom-ai/brains/pull/1270) [`f09d260`](https://github.com/rizom-ai/brains/commit/f09d260a1bfcf2bcc6863760bb82d1c196c80c90) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault --json` makes new entries' text for an editor: `{"type":"shapes","id":1}` answers the types an entry can be made of, and `{"type":"template","id":2,"entityType":"post","title":"…"}` answers that type's template with the title and today's date filled in, as Obsidian's templates are. Rizom Brain for Neovim uses them for `:Brain create`.

## 0.2.0-alpha.892

### Patch Changes

- [#1268](https://github.com/rizom-ai/brains/pull/1268) [`b3672ac`](https://github.com/rizom-ai/brains/commit/b3672aca42f28facd998fd94601dcc1d3ccddff3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In the Rizom theme's dark mode, small muted text (dates, labels, counts) is a shade brighter, so it meets WCAG AA contrast (4.5:1) on every dark background, including the public dashboard. Light mode is unchanged.

## 0.2.0-alpha.891

### Patch Changes

- [#1264](https://github.com/rizom-ai/brains/pull/1264) [`76b316a`](https://github.com/rizom-ai/brains/commit/76b316a3cbe467a7b9a30b8a0ba7b3ab95722ebe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - All of a form's tables can be filled in in a spreadsheet, as its points can. In Studio's form editor:

  - **Results:** "Download texts" gives a row per type of each part with the text a visitor reads.
  - **Lines:** "Download lines" gives a row per type and a column per type it meets.
  - **Comparisons:** each table offers "Download values".

  Lines and texts come and go in the language the editor is showing, so a translation can be written in a spreadsheet too. A table of distances is refused when a pair holds different values both ways, or a type is not 0 from itself. Every sheet brought back lists its changes beside the current values, and nothing changes until "Apply".

## 0.2.0-alpha.890

### Patch Changes

- [#1266](https://github.com/rizom-ai/brains/pull/1266) [`5dec89e`](https://github.com/rizom-ai/brains/commit/5dec89e9d64958b7289b535a081bc1f28263f638) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The public dashboard is easier to read. Muted text is darker on paper and lighter on the dark climate, so it now meets the WCAG AA contrast minimum on every background the default console theme draws, including the footer, map labels and stat labels. No text that carries meaning is smaller than 11px any more: header buttons, tab counts, card labels, stats, table heads, status badges, map summaries, legends and the footer all grew to the floor. Map labels are sized for the scale the map is drawn at, so they stay 11px on a phone or tablet. A label that would then collide with another, or with the words laid over the map, is hidden instead of shrunk; the territory list, legend and tooltips beside each map still name everything. Studio screens that share these components and the default theme pick up the same darker muted text and larger small labels.

- [#1265](https://github.com/rizom-ai/brains/pull/1265) [`f61db53`](https://github.com/rizom-ai/brains/commit/f61db533114f0aed741da7bfa6b8ad298d6b9b3f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every fleet brain gets its own encryption key, for its account settings and the Matrix keys it holds. The new `brains-ops secrets:ensure-keys` command, run by the Reconcile workflow with the pilot's age identity, generates the key for any brain that lacks one and stores it in that brain's encrypted secrets file. Deploys pass it to the brain as `ACCOUNT_SETTINGS_ENCRYPTION_KEY`, and the Kamal secret list includes it. `secrets:encrypt` keeps an existing key. It now refuses to rewrite an encrypted secrets file it cannot read, where it used to drop that file's stored secrets without a word.

## 0.2.0-alpha.889

### Patch Changes

- [#1262](https://github.com/rizom-ai/brains/pull/1262) [`71c3b45`](https://github.com/rizom-ai/brains/commit/71c3b45f96868407af5a064c3c09370b5f57e0b4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A form's points per answer can be filled in in any spreadsheet app. In Studio's form editor, Questions offers "Download points": a CSV with a row per answer and a column per type, each keyed, holding today's points. "Bring in points" reads a filled-in sheet back and lists every change beside the current value; nothing changes until "Apply". Applying puts the changes in the unsaved form, so Try it shows their effect before the form is saved. A sheet that doesn't fit the form, such as one with a missing answer, an unknown type or a cell that is no number, is refused whole, naming each problem. Sheets saved with semicolons or tabs are read too.

- [#1263](https://github.com/rizom-ai/brains/pull/1263) [`8b86321`](https://github.com/rizom-ai/brains/commit/8b86321a48f4deb8dcf2f28d89cb4aa3fcc912b7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A storyfold reads cleanly at any size. When the words at a row's places (left, centre, right) would overlap, on a phone or with long lines, they stack top to bottom instead. A thread stands behind the words in its plane, so a line never covers text, and a screen that keeps its layers on lets its heading go when the next screen names itself. In portrait, a player hung from the top stands below the narration, and what stands on the ground grows, so a scene reaches up the screen.

## 0.2.0-alpha.888

### Patch Changes

- [#1261](https://github.com/rizom-ai/brains/pull/1261) [`03251bf`](https://github.com/rizom-ai/brains/commit/03251bfbf496ff2baea37193a6ff1c4e7712890c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Matrix recovery keys and device tokens a brain holds are now stored encrypted. The key comes from `ACCOUNT_SETTINGS_ENCRYPTION_KEY`, derived for this use only. Keys stored earlier are encrypted the next time the brain starts. A brain without that secret no longer holds any Matrix keys: its bot chats without encryption, and people set up their keys in their own Matrix app.

- [#1260](https://github.com/rizom-ai/brains/pull/1260) [`4aa315d`](https://github.com/rizom-ai/brains/commit/4aa315ddd0ad64347d231ef1f72d0f0dd0618c12) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a touch screen, Present takes the whole screen where the browser allows it (not iPhone Safari), hiding the browser's bars during a talk; Reading mode gives the screen back. On a desktop nothing changes; `f` still toggles full screen there.

## 0.2.0-alpha.887

### Patch Changes

- [#1259](https://github.com/rizom-ai/brains/pull/1259) [`59d822e`](https://github.com/rizom-ai/brains/commit/59d822e80f82fdedf64ffbd6a38c91632d2e4011) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The public dashboard now tells the truth about the brain. The "alive" mark on the overview follows what the brain reports about itself: it turns amber when the brain is degraded, red when it is not ready, and says "status unknown" when the brain could not be asked. The System tab's verdict follows the same signal and adds a readiness check with the time it was taken. Web Chat now advertises its public Ask as a way in: open while guest chat is on, off while it is off. The dashboard's Ask button and its "Ways to connect" follow that door, so Ask shows whenever guest chat is on and disappears when it is switched off. A surface that is coming soon or switched off is still listed, as "Soon" or "Off", but no longer counts as down. The content pipeline no longer claims everything is published, and checks without a time of their own no longer show the page's render time as their update.

## 0.2.0-alpha.886

### Patch Changes

- [#1258](https://github.com/rizom-ai/brains/pull/1258) [`bc9a8b4`](https://github.com/rizom-ai/brains/commit/bc9a8b4f4f7cccf5aabe003d32ef3ed753787a20) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's form editor splits its Page part in two, following the visitor's path. Start holds what the visitor finds before the first question: the address, the name and the introduction. End holds what happens when they send it: the button, the thanks page, the owner's alert and where submissions go. End sits after Lines, before Report.

- [#1257](https://github.com/rizom-ai/brains/pull/1257) [`5757b32`](https://github.com/rizom-ai/brains/commit/5757b329dee6b98195e3a25a3cb0f3fb45333e54) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a touch screen a tap on the stage turns the page: the left third goes back, the rest goes on. Links, buttons and form fields keep their own taps, and a mouse click does what it did.

## 0.2.0-alpha.885

### Patch Changes

- [#1256](https://github.com/rizom-ai/brains/pull/1256) [`fa887ff`](https://github.com/rizom-ai/brains/commit/fa887ff3af9052cd4d6f7d5ff1803b1be93ad9e1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can rename their own passkeys, such as "MacBook" or "Phone", to tell them apart. On Studio's account page each passkey has a quiet Rename link beside its name: it turns the name into a field, Enter saves and Escape puts it back. A name is 1 to 60 characters. Nobody can rename another person's passkey. Administration shows the same name in People. A passkey that was never renamed keeps "Synced passkey" or "Device passkey".

## 0.2.0-alpha.884

### Patch Changes

- [#1255](https://github.com/rizom-ai/brains/pull/1255) [`a147aaf`](https://github.com/rizom-ai/brains/commit/a147aafb11ad32ec8bfa53fd8e1845bac803aefd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signed-in sessions are named by the browser and system they signed in from, such as "Firefox on macOS" or "Chrome on Android". The brain keeps only that short name, never the full browser identification string. Studio's account page shows the name on each session, and the current session shows it next to its sign-in date. Sessions from before this change, or from a browser the brain doesn't recognize, keep today's wording.

## 0.2.0-alpha.883

### Minor Changes

- [#1246](https://github.com/rizom-ai/brains/pull/1246) [`48788ee`](https://github.com/rizom-ai/brains/commit/48788ee6cc001d0f1ed10af781249220483cd13c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Your account in Studio is now one page you scroll instead of four tabs: Profile, Sign-in, Linked identities, then each personal setting such as your mailbox, then AI tools and Drive where the brain offers them. An index beside the page jumps between the sections and marks the one you are reading; on a tablet or phone it is a row of short buttons. The page says once what it is for, dates read "Added 1 Jan 2025", your current browser is marked "You're here", and linked identities read "Email" or "Discord" with a note that an admin links them. Save stays outlined until there is something to save, and disconnecting a mailbox now asks first. The top bar names the page "Your account".

## 0.2.0-alpha.882

### Patch Changes

- [#1253](https://github.com/rizom-ai/brains/pull/1253) [`ce3954c`](https://github.com/rizom-ai/brains/commit/ce3954cd797ae3c6d9bd37d0bd18cc77eff52cb1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's form editor writes translations through the same parts. In another language each part shows its texts, each original over its translation, and each part's tab counts the texts it has left to translate. A page text's translation, such as the form's title, is now written under that text's own name; before, it could land in the wrong place.

## 0.2.0-alpha.881

### Patch Changes

- [#1251](https://github.com/rizom-ai/brains/pull/1251) [`aceaddf`](https://github.com/rizom-ai/brains/commit/aceaddf3fd951702d829f95e32af5ce49e7d887e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that starts fresh from its content repository keeps the peers its agent files approve. The one-time carry-over of approvals into runtime state ran after the startup import had already corrected each imported entry to discovered, so it found nothing to carry over. Correcting an entry now waits for the carry-over.

- [#1250](https://github.com/rizom-ai/brains/pull/1250) [`d1a9a78`](https://github.com/rizom-ai/brains/commit/d1a9a78845e7e824dce561eebdca415021ce4d09) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In Studio's form editor, Comparisons writes each comparison out with choices from the form's own parts and tables: what it compares, what it looks up and in which table, what a profile is drawn from. Each comparison's bands are named with the least each starts from, and a profile's axes and values are edited in place. A table's rows and columns are the types of the parts it is read with, and a table of distances is entered once per pair, both halves and the zero diagonal kept for it. Types can be added and removed in Types: a new type joins every part beside it, and removing one first names the answers, table rows and lines it takes with it.

- [#1252](https://github.com/rizom-ai/brains/pull/1252) [`f567749`](https://github.com/rizom-ai/brains/commit/f567749b865fc1c1d6b91274b039e24cac15e704) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's form editor can try the test. "Try it" opens a panel beside the parts: choose answers, or answer at random, and the brain scores the form as it is being edited, the way the site scores a submission. The panel shows each part's result with every type's points, each comparison's band and value, and the line a visitor would get. Nothing is saved or sent. When the draft breaks a rule the site needs, the panel names it. The forms package that takes the form's submissions does the scoring. Lines and the trial now read a comparison's bands as the site does: from the top, the first band whose least the value reaches.

## 0.2.0-alpha.880

### Patch Changes

- [#1248](https://github.com/rizom-ai/brains/pull/1248) [`daa7e2e`](https://github.com/rizom-ai/brains/commit/daa7e2e825fa7550a2e795c9e8d7def62e62102e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In Studio's form editor, Questions shows each step and question as the visitor answers it. Every answer shows what it counts for by name, such as "Brand type: The Cartographer +2"; the type is picked from the form's own types and the points change with − and +. Answers, questions and steps can be added, moved and removed in place, and new ones take the next free id. How each part decides between close types is now set in words: the question that settles a tie, the type when no answer counts, and the shares as percentages.

- [#1249](https://github.com/rizom-ai/brains/pull/1249) [`39e18a1`](https://github.com/rizom-ai/brains/commit/39e18a11d87bb343645f7112684561335d64e5af) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's Matrix bot reads and answers encrypted rooms. The brain sets up the bot's encryption once and keeps its recovery key. On each start the bot chats on a fresh device, which the brain signs with the bot's cross-signing key, so Matrix apps trust it. Devices from earlier starts are removed. Matrix apps reject a device whose keys change, and the bot's crypto lives in memory, so the bot never reuses an old device. The chat starts once the bot's encryption is ready, trying again in the background meanwhile. The brain's homeserver now allows 20 successful password sign-ins per account, then one every 20 seconds, because the brain signs its bot in several times as it starts; the limits on wrong passwords and per address are unchanged.

- [#1249](https://github.com/rizom-ai/brains/pull/1249) [`422b45f`](https://github.com/rizom-ai/brains/commit/422b45fa153bc2c033e7291daad60da06fb11838) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Matrix account a person links from another server joins the rooms they already share with the brain's bot. When the link completes, the bot invites the new account into each of those rooms. It skips the person's direct room with the brain, which the new account opens for itself, and rooms the account is already in. A failed invite is logged, and the link stands.

## 0.2.0-alpha.879

### Patch Changes

- [#1247](https://github.com/rizom-ai/brains/pull/1247) [`5099084`](https://github.com/rizom-ai/brains/commit/509908439989a0eab392d652684eee412a90bce9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A generated storyfold now builds a scene: layers stay on stage across screens and come off when their part is done, threads join layers that really exist, and at least two screens have detail behind them. A thread or a remove that names no layer in the storyfold is now reported as a warning, instead of silently showing nothing.

## 0.2.0-alpha.878

### Patch Changes

- [#1244](https://github.com/rizom-ai/brains/pull/1244) [`82d7c41`](https://github.com/rizom-ai/brains/commit/82d7c41b6d0526803856118bfa69dd9a2604f077) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits a form as the test it is, part by part: Page, Types, Questions, Results, Comparisons, Lines and Report, each shown only when the form has it. Types shows parts that share their types side by side, each with its own name, and every name is edited in place. Results shows what a visitor reads for each type. Lines picks one row type and shows its lines in full, each with its column type and the rating its table gives. A refused save names the part and the titles that lead to the problem, and goes there.

- [#1245](https://github.com/rizom-ai/brains/pull/1245) [`c2c0f27`](https://github.com/rizom-ai/brains/commit/c2c0f27895054b608a2b148e12879e841b7ac720) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A storyfold fills a phone better. On a portrait stage the ground is wider than the screen, which shows its middle, and everything standing on it grows with it; the controls stay on one row, the next button saying "Next →" without the screen it leads to, and a long detail link is cut short.

- [#1243](https://github.com/rizom-ai/brains/pull/1243) [`8d50b3f`](https://github.com/rizom-ai/brains/commit/8d50b3f18ccd3f2fb4e503366820b05f93c46b1e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A storyfold that looks down or up plays on a phone: the room a view travels is measured by the stage's width as well as its height, as its players are, so on a portrait stage the ground and everything standing on it are in sight instead of below the screen.

## 0.2.0-alpha.877

### Patch Changes

- [#1242](https://github.com/rizom-ai/brains/pull/1242) [`553cac3`](https://github.com/rizom-ai/brains/commit/553cac3b39320c4354abee8c55681a40039b2726) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can approve their new Matrix devices in their brain. When a Matrix app asks to confirm their identity and they choose "Use another device", the brain's device on their account answers. The Matrix page in Studio then shows the new device with the emoji to compare, and "They match" verifies it. "They don't match" refuses it, and a request left unanswered for five minutes is cancelled.

- [#1242](https://github.com/rizom-ai/brains/pull/1242) [`79f87e8`](https://github.com/rizom-ai/brains/commit/79f87e8cadb05f65ca1f565784ace8ce0c0d48ac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A person can link a Matrix account from another server to their account on a brain, and unlink it. On the Matrix page in Studio they enter the account, and the brain's bot sends it a one-time link. Opening that link while signed in to the brain records the account as theirs, so messages from it count as theirs there. A link is valid for 30 minutes, once, and only for the person who asked for it. Unlinking leaves the person signed in. That uses a new `detachOwnIdentity` on the auth backend; `listUserIdentities` is now on the plugin contract too.

- [#1239](https://github.com/rizom-ai/brains/pull/1239) [`d5faaf3`](https://github.com/rizom-ai/brains/commit/d5faaf39ad4d7877616e6c2603fc1c9413c53f3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain finds its database migrations in a folder whose path has a space, and on Windows. The folder was taken from a file URL's pathname, which keeps `%20` and, on Windows, a slash before the drive.

- [#1241](https://github.com/rizom-ai/brains/pull/1241) [`02c0e78`](https://github.com/rizom-ai/brains/commit/02c0e78709eedc4025ba83107e96211683daea52) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Storyfold are played as layers: each part slides in from the edge it is attached to, layers can be kept across screens and removed one by one with `<!-- .remove: name -->`, and layers at one anchor stack with the newest in front. A storyfold can be generated from a prompt and the brain's notes, converted from a deck, has a social card and Studio columns, and with `storyfold-answer` a signed-in presenter can ask a question during a showing and get a detail screen written from the brain's notes.

- [#1241](https://github.com/rizom-ai/brains/pull/1241) [`02c0e78`](https://github.com/rizom-ai/brains/commit/02c0e78709eedc4025ba83107e96211683daea52) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can add `storyfold`: presentations in layers, written as markdown outlines whose screens keep their place, turn over and hold detail behind them, with cut-outs that move on beats. Each storyfold gets a full-screen page on the site, readable without JavaScript and printable as an outline.

- [#1241](https://github.com/rizom-ai/brains/pull/1241) [`02c0e78`](https://github.com/rizom-ai/brains/commit/02c0e78709eedc4025ba83107e96211683daea52) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fusuma is renamed Storyfold (the entity type `storyfold`, the capabilities `storyfold`, `storyfold-intake` and `storyfold-answer`, the routes `/storyfolds` and `/storyfold/…`). Storyfold stages are open: a stage is a stylesheet rule, `.storyfold[data-stage="name"]`, that the format or a site's theme defines, setting colour and font tokens and switches the script reads (`--sf-motion`, `--sf-pushed-back`, `--sf-spotlight`, `--sf-flats`); a stage the site does not define plays on paper with a console warning. Threads (`<!-- .thread: from="a" to="b" -->`, `straight` for a line of light) join named layers; `<!-- .screen: view="down|level|up" -->` moves the scene to look into the ground or up into the sky while the words stay put; `depth="back|middle|front"` puts a layer in a plane, so one can be taken out of the middle of the scene; an actor may stand `on` one from an earlier screen; `raise` and `turn` are new moves. A counter's words slide instead of flipping and its heading stays through the turn, and a quoted attribute may hold an apostrophe. Generation knows threads, views and depth.

- [#1241](https://github.com/rizom-ai/brains/pull/1241) [`02c0e78`](https://github.com/rizom-ai/brains/commit/02c0e78709eedc4025ba83107e96211683daea52) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain with `storyfold` can add `storyfold-intake`: a try-it page at `/storyfold/new` where anyone pastes an outline and gets a link to a storyfold, kept for 30 days unless they claim it with an email, which reaches the owner's Inbox. The forms engine takes longer fields and bodies when a form asks for them, and can send a saved post to its record's own page.

## 0.2.0-alpha.876

### Patch Changes

- [#1240](https://github.com/rizom-ai/brains/pull/1240) [`c7f3521`](https://github.com/rizom-ai/brains/commit/c7f35218c1b541ca195fccf3aff7d3ad3baeaa64) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain with its own Matrix homeserver now sets up each person's Matrix encryption before their Matrix app does. It signs in to the person's account as a device named "your brain", sets up cross-signing, secret storage and key backup, and keeps the recovery key. A person's first Matrix sign-in then asks them to confirm their identity instead of to create and keep a recovery key. On each start the brain replaces its previous device, so a person's device list holds one "your brain". An account whose keys another app already set up is left alone.

## 0.2.0-alpha.875

### Patch Changes

- [#1238](https://github.com/rizom-ai/brains/pull/1238) [`295e382`](https://github.com/rizom-ai/brains/commit/295e382c05f216c28e6c25e9e60be2792169fa6d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every page's words live in the brain: a section's starting copy in a site package is written there once and from then on only the brain's text is shown, without the page opting in. A route that still says `copy: "brain"` loads as before; the setting no longer does anything.

## 0.2.0-alpha.874

### Patch Changes

- [#1236](https://github.com/rizom-ai/brains/pull/1236) [`089efc4`](https://github.com/rizom-ai/brains/commit/089efc4f198d4b29d391c7ce9ae28c7a9de25c66) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site built on another with `extendSite` keeps its `layoutCopy`, its layout's words in the brain; before, they were dropped and the layout kept its words in code.

## 0.2.0-alpha.873

### Patch Changes

- [#1235](https://github.com/rizom-ai/brains/pull/1235) [`7f4ae9f`](https://github.com/rizom-ai/brains/commit/7f4ae9f7b750c18379e290519dfcc8398c5bdc2f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A failed job on Home links to its plugin's page, "See what failed", where it can be read and run again. A failed site build opens the Site page with its diagnostics and the build actions. It used to lead to History, which only repeated the failure. A job whose plugin has no page still links to History. History's job lines now keep the job type they came from.

## 0.2.0-alpha.872

### Patch Changes

- [#1234](https://github.com/rizom-ai/brains/pull/1234) [`d9bf1aa`](https://github.com/rizom-ai/brains/commit/d9bf1aaa37aeb4a12bc83f265ad07f9a8aa62a39) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's desktop navigation keeps its current-page mark on the section you are in. Opening another section to look at its list no longer moves the mark there, and the collapsed rail points at the section you are in. The current section carries `aria-current="page"`.

## 0.2.0-alpha.871

### Patch Changes

- [#1233](https://github.com/rizom-ai/brains/pull/1233) [`0a55d84`](https://github.com/rizom-ai/brains/commit/0a55d84b2b51f8650f1f7d5974acf9ebdb617804) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A refused save says what to do in plain words. The footer reads "1 field needs a change; your edits are still here." instead of the server's "Validation failed" glued to "Your draft is unchanged". The title's issue says "Last save:", as the fields' issues do.

## 0.2.0-alpha.870

### Patch Changes

- [#1232](https://github.com/rizom-ai/brains/pull/1232) [`6e34274`](https://github.com/rizom-ai/brains/commit/6e34274a25c5d95344932274e80d306b860f4f94) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard's agent row opens the brain's agent card (`/.well-known/agent-card.json`), not `/a2a`, which answers a browser with 405. Its description says so. A plugin whose interaction the dashboard shows no longer has its raw endpoint listed as a second way to connect.

- [#1231](https://github.com/rizom-ai/brains/pull/1231) [`6869451`](https://github.com/rizom-ai/brains/commit/686945174e08c4fd3a1bdf3b67c7de5aa07aa5dd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault --json` publishes for an editor: `{"type":"publish","id":1,"path":"post/brewing.md"}` sends up what changed in the file, asks the brain to publish its entry, and answers `{"type":"published","id":1,"status":"published","url":"…"}`, or the brain's reason for not publishing. After a publish it syncs, so the file shows what the brain changed. Rizom Brain for Neovim uses it for `:Brain publish`.

## 0.2.0-alpha.869

### Minor Changes

- [#1228](https://github.com/rizom-ai/brains/pull/1228) [`22db4dc`](https://github.com/rizom-ai/brains/commit/22db4dc0b507720924d040aa9184144678c57d76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An action that asks for confirmation is no longer drawn as a danger button for that reason alone. A workspace action, or one control of it, declares `destructive: true` when it deletes, cancels or revokes something, and only that draws the red button. "Publish site" and "Publish now" are primary again. Deleting a person, cancelling an invitation, revoking passkeys or sessions, detaching a channel, unlinking a peer, dropping an action item and suspending a person are red. Reactivating a person is not.

## 0.2.0-alpha.868

### Patch Changes

- [#1223](https://github.com/rizom-ai/brains/pull/1223) [`385a578`](https://github.com/rizom-ai/brains/commit/385a578865e1706851a6b1f074204c58c7d8d4b4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Deleting a conversation reads as destructive: "Delete conversation" and "Delete permanently" are red destructive buttons, no longer ghost buttons beside Rename and Archive. When an unsent draft blocks archiving and deleting, the reason is on screen and describes both buttons, instead of a tooltip.

## 0.2.0-alpha.867

### Patch Changes

- [#1222](https://github.com/rizom-ai/brains/pull/1222) [`2e61146`](https://github.com/rizom-ai/brains/commit/2e61146b7964f8fee2f86fc4905aa7c386382b40) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A section's group with more than one text field now writes each under its own heading even when only one has a value, so it reads back as written. The docs home's "Where to start" doors could not be stored in the brain before.

- [#1219](https://github.com/rizom-ai/brains/pull/1219) [`1a4cd6b`](https://github.com/rizom-ai/brains/commit/1a4cd6b24d6c3397c0f4bfe3944e851ad05b7504) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain writes its defaults, such as a site's starting texts and site-info's default record, only after its startup content has been imported. The plugin that imports it says so once, up front (`withStartupImport`; directory-sync with initial sync), and the shell waits for that import. When the import fails, or that plugin cannot start, no default is written over content that may still be on disk. site-info now creates its default record once startup content settles instead of after any finished sync, a failed one included; a brain that imports no content at startup gets that record at boot, as it gets its other defaults.

## 0.2.0-alpha.866

### Patch Changes

- [#1220](https://github.com/rizom-ai/brains/pull/1220) [`ff5b87d`](https://github.com/rizom-ai/brains/commit/ff5b87d86fb772a1f8628d0a107036c2393b480f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault --json` asks the brain for an editor: `{"type":"question","id":1,"question":"…","conversation?":"…","path?":"…"}` and `{"type":"approval","id":2,"conversation":"…","approval":"…","confirmed":true}` are answered by `{"type":"reply","id":…,"status":"ok","turn":{…}}`, or the reason it cannot be asked. Neither waits for a sync. Rizom Brain for Neovim uses them for `:Brain ask`.

- [#1221](https://github.com/rizom-ai/brains/pull/1221) [`c52078c`](https://github.com/rizom-ai/brains/commit/c52078cf6cae8266577ce0ef76aa9df2aa6b04f4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refine's confirmation is the red destructive button, since refining removes the entries it uses. A picked entry that is on the site is marked "on the site", and the dialog says refining takes it off the site.

## 0.2.0-alpha.865

### Patch Changes

- [#1217](https://github.com/rizom-ai/brains/pull/1217) [`0a55afd`](https://github.com/rizom-ai/brains/commit/0a55afd3c06fdfb8ef665d88d67ce1f24e024230) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_convert-links` sees every entry its admin caller may see. It listed entries without a scope, which the entity service reads as public only, so on a team brain it found none of the links that sit in team-only notes and reported nothing to convert.

- [#1216](https://github.com/rizom-ai/brains/pull/1216) [`e26df4d`](https://github.com/rizom-ai/brains/commit/e26df4db77dbcbe3e1e35f2a7cf70f770da45897) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site can keep its layout's own words, such as its menu's and footer's, in the brain: `layoutCopy` names the section template they are written in and their starting words per language. They are written once on start, like a page's section, edited in Studio as that section's fields, and handed to the layout as `copy` in the page's language.

## 0.2.0-alpha.864

### Patch Changes

- [#1212](https://github.com/rizom-ai/brains/pull/1212) [`530ecc6`](https://github.com/rizom-ai/brains/commit/530ecc69bf5cf99bc63a05551c44bd5f3bdae90e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A page of site texts in a language other than the default says in Studio how many of its sections still have no text there, and which; the page is built in that language once every section has its text.

## 0.2.0-alpha.863

### Patch Changes

- [#1211](https://github.com/rizom-ai/brains/pull/1211) [`06446c5`](https://github.com/rizom-ai/brains/commit/06446c51af30982abf9395127eeb592f8fe61a0f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio shows the default language's words under each field of a translated site text, for reference. A site section's text that its schema lets be empty is no longer asked for: clearing it keeps an empty text, so a translation that leaves a line empty saves.

## 0.2.0-alpha.862

### Patch Changes

- [#1210](https://github.com/rizom-ai/brains/pull/1210) [`14bec36`](https://github.com/rizom-ai/brains/commit/14bec36bead5e57a8d2924eb9ca13099f88147da) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits a site text as the fields of the section it is the copy of, in every language, and its section's template writes the text back. A text no page has, or one that does not fit its section, is still edited as text. An optional group left with only empty values, such as a section's link that defaults to an empty label and address, no longer blocks a save.

## 0.2.0-alpha.861

### Patch Changes

- [#1207](https://github.com/rizom-ai/brains/pull/1207) [`66e22b2`](https://github.com/rizom-ai/brains/commit/66e22b21391d4c7b553f3a7f2f009ad97ffbc9e9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault --json` answers what the brain relates to a file: an editor sends `{"type":"related","id":1,"path":"tea.md"}` and gets back `{"type":"related","id":1,"status":"ok","entries":[…]}`, or the reason it cannot tell. It is asked at once, not after a sync. Rizom Brain for Neovim uses it for its Telescope picker of related entries.

- [#1209](https://github.com/rizom-ai/brains/pull/1209) [`37309e4`](https://github.com/rizom-ai/brains/commit/37309e48b17ec1b1454b802e9faa951aafc6bc7c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A newsletter sent through Resend now ends with an Unsubscribe link, in its HTML and its plain text. Resend fills it with each reader's own link and handles the opt-out. Issues sent through Buttondown are unchanged, since Buttondown adds its own footer.

## 0.2.0-alpha.860

### Patch Changes

- [#1206](https://github.com/rizom-ai/brains/pull/1206) [`9a5609c`](https://github.com/rizom-ai/brains/commit/9a5609c04b55aca085ae2a15ca57247e1b635a6d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Images are generated with `gpt-image-2` when `imageModel` is not set. OpenAI retired the old default, `gpt-image-1.5`, so every brain without an `imageModel` failed to generate images.

## 0.2.0-alpha.859

### Patch Changes

- [#1203](https://github.com/rizom-ai/brains/pull/1203) [`d0f43d5`](https://github.com/rizom-ai/brains/commit/d0f43d54d793c8417b49b1523785000cf27349b4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site's page can have its words live in the brain. For a page that says so (`copy: "brain"` on its route), each section's default text is written to the brain once, as `site-content/<route>/<section>.md`, when its startup content has settled. From then on the brain's text is the only one the page is built from: a release of the site never changes it, and a text the owner deletes leaves its section out instead of bringing the default back. A saved text that does not fit its section stops the build, naming the section, where a section without a default used to be dropped from the page without a word; this holds for translated pages too.

## 0.2.0-alpha.858

### Patch Changes

- [#1202](https://github.com/rizom-ai/brains/pull/1202) [`0fe97bd`](https://github.com/rizom-ai/brains/commit/0fe97bd5e47bc618c298b82918bd010b11bac6c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that starts from its files reads every language version, also those next to an entry stored as markdown, such as `site-info/site-info.zh-TW.yaml`. A full scan of the content folder passed over these, so a brain rebuilt from its content had no translated site.

## 0.2.0-alpha.857

### Patch Changes

- [#1197](https://github.com/rizom-ai/brains/pull/1197) [`53ca9dc`](https://github.com/rizom-ai/brains/commit/53ca9dc07523b279ea9afe88ae08f17aa5095f9f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio translates an entry through its language versions. Any type that marks translatable texts gets a language switch listing the entry's versions: in a language, each text shows its original above an input for its translation, everything else is hidden, and lists keep their shape. Saving writes each changed version as the file next to the entry, such as `form/brand-test.zh-TW.yaml`, and deletes a version left with no text; a version the brain refuses is named under the switch. A step, question or option added in Studio gets an id of its own, so its translations stay matched to it. Language versions are not listed in Studio as entries of their own.

- [#1195](https://github.com/rizom-ai/brains/pull/1195) [`9c40bee`](https://github.com/rizom-ai/brains/commit/9c40bee68d2731a644c68b4b96bd071da11643ee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Translations are language versions of an entry. A form or the site's info in another language is now a file next to it, such as `form/brand-test.zh-TW.yaml` or `site-info/site-info.zh-TW.yaml`, holding only the translated text in the entry's own shape: steps, questions, options and outcomes are matched by their ids, never by position. On start, a brain moves each form's and site-info's old `translations` block into these files once and gives form steps ids; forms and sites are served in every language as before. Every site now includes the `translation` type that stores them, kept out of search and the Library.

  An entry's language versions are deleted with it, and follow it when its visibility changes.

## 0.2.0-alpha.856

### Patch Changes

- [#1193](https://github.com/rizom-ai/brains/pull/1193) [`3b4eac6`](https://github.com/rizom-ai/brains/commit/3b4eac6b3ed6af72c4e8b25dd7fb076fa28f85aa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A public entry that arrives new, such as a doc an import creates, gets its ATProto record right away. Records followed edits, publishes and deletions but not creation, so a new public doc had no record, and no other brain could reference it, until the next restart or edit.

## 0.2.0-alpha.855

### Patch Changes

- [#1192](https://github.com/rizom-ai/brains/pull/1192) [`7c4f905`](https://github.com/rizom-ai/brains/commit/7c4f905fdba6fcc1906edde19caa73955b58d0b7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits fields that a type's file keeps in its body, not its header, and Site Info's translations are now edited in place. A stored form can name the body fields an editor should present beside the header. Studio reads their values from the stored file, and on save the type writes them back into its body, with the header and the rest of the file left as they were. A field left out of a save is removed, as a cleared header field is. Site Info presents its section blurbs and translations this way, so its editor gets the language switch: the copyright and call to action show their original over the translation, and saving changes only the translated line in `site-info.md`. A refused translation now says which language and text above the fields. In a language, a text with no original no longer leaves an empty place in the editor.

- [#1190](https://github.com/rizom-ai/brains/pull/1190) [`ef185f7`](https://github.com/rizom-ai/brains/commit/ef185f762fe9786fe76f3555f151444c95c3c6e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits a form's translations in place. A form's editor now has a language switch at the top: the original, each language the form is translated into, and Add language. In a language, the same fields show in the same places. Each text shows its original, muted, over a box for its translation, and what is not translated (ids, switches, numbers, scores, kinds) is hidden. The switch counts the texts not yet translated. What is typed is saved into the form's existing `translations` block, in the shape the site already reads: steps by position, questions by id, options by value, and dimensions and outcomes by id. A cleared text is removed, and so is a language left with none. The separate Translations section is gone for types that work this way. A type opts in by declaring, on its translations field, where each text's translation is kept. The site's own metadata declares its title, description, copyright and call to action the same way.

## 0.2.0-alpha.854

### Patch Changes

- [#1186](https://github.com/rizom-ai/brains/pull/1186) [`ab1e5f6`](https://github.com/rizom-ai/brains/commit/ab1e5f6b363d8e4243a7b6342bdbac4e926faf62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits a map of maps as a table. A field whose values are themselves keyed values, such as a lookup table by row and column, shows a row for each outer key and a column for each inner key. A plain cell, like a number, a short text or a choice, is typed or picked in the cell. A cell with fields of its own shows its first text and opens its fields under the table. Rows and columns that are not a fixed set are added by name and removed whole, and an emptied cell or row is removed from the saved entry. The table scrolls sideways inside the field on a phone. A map, a grid or a value of several kinds that may not be edited now reads as content instead of showing an empty text box.

## 0.2.0-alpha.853

### Patch Changes

- [#1188](https://github.com/rizom-ai/brains/pull/1188) [`fe9679f`](https://github.com/rizom-ai/brains/commit/fe9679fbe13a0c185a2da122ddfe03397e627729) Thanks [@yeehaa123](https://github.com/yeehaa123)! - New forms in Studio can start from a ready-made form. With the contact or quiz package installed, Library → Forms → New offers a contact form (name, email and message, delivered to your Inbox) and a short scored quiz with results on its thanks page, beside an empty form. The chosen form opens filled in, with its own path, and saves as it is. The ⌘K palette offers the same starters, as "New form: …" beside "New form". Any package can offer starters for a type through the new `entities:starters` contract, and Studio offers them wherever that type can be created. Studio also no longer refuses to save a form whose optional report is left out: an optional group of fields asks for none of them until one is filled in.

## 0.2.0-alpha.852

### Patch Changes

- [#1187](https://github.com/rizom-ai/brains/pull/1187) [`4987ce1`](https://github.com/rizom-ai/brains/commit/4987ce11e7091ba1343051037dbc02c1b9253957) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A quiz can now carry a fuller scoring method, all of it defined in the form and worked out by the brain. A dimension can break ties by a deciding question, name a second outcome next to its result, need a clear result, and fall back to a default. A quiz can also take readings from its results: how alike two parts scored (in bands such as aligned, drifting or split), a value and a line looked up in a table for a pair of results (such as a brand type with an audience type), and a profile on a set of axes. Weights can be fractions. Each quiz result keeps its readings and second outcomes in the words the taker saw; the report is written from them, and the Inbox lists them. Readings, their bands, axes and lines can be translated like the rest of the form.

## 0.2.0-alpha.851

### Patch Changes

- [#1184](https://github.com/rizom-ai/brains/pull/1184) [`1e4d938`](https://github.com/rizom-ai/brains/commit/1e4d938a8f98018b8575ffcb6f501f3f47be7f47) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A form no longer sets its own admission limits. How often a form may be opened or submitted is an operating setting of the package that serves it (its `intake` settings in `brain.yaml`), so a form holds only what it asks and says. A form file that still names `limits` is refused when saved, with the reason.

## 0.2.0-alpha.850

### Patch Changes

- [#1183](https://github.com/rizom-ai/brains/pull/1183) [`6cd4829`](https://github.com/rizom-ai/brains/commit/6cd4829a97740a5e7ce960b0f736414cb63c3f39) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's Resend newsletter key now reaches the deployed brain. The deploy config passes `RESEND_API_KEY` to the container, and a fleet keeps it per user: `resendApiKey` in `users/<handle>.secrets.yaml` is encrypted with the user's other secrets and set at deploy time. `secrets:encrypt` takes it only from that file or the existing encrypted secrets, never from the operator's own `RESEND_API_KEY`. `brains-ops upgrade` adds the key to fleet files generated before it existed, including an `.env.schema` that never had an optional block.

## 0.2.0-alpha.849

### Patch Changes

- [#1181](https://github.com/rizom-ai/brains/pull/1181) [`81c1e08`](https://github.com/rizom-ai/brains/commit/81c1e08ee7fa0512b68727a16e180095492fdddc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits a map of values by key, such as a form's translations: each key opens to its value, edited as that value's own kind, maps inside it too. Keys are added by name and removed; a map whose keys are a fixed set shows every key. A key added holds no value until one is given, so nothing empty is saved. A form's Chinese wording and a site's translated information are now editable in Studio.

## 0.2.0-alpha.848

### Patch Changes

- [#1178](https://github.com/rizom-ai/brains/pull/1178) [`427b867`](https://github.com/rizom-ai/brains/commit/427b867e1c7ab8a25d3e7f27004b569403a47c66) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits groups of fields and lists of them in place, where it only showed them before: a form's thanks text and alert settings, its steps and scoring dimensions, a quiz's report instructions, and any other entry whose fields nest. Each item of a list can be moved up or down or removed, and a new one starts from its defaults. A value that can be one of several kinds, such as a form's question, stays read-only for now instead of showing as a text box.

- [#1179](https://github.com/rizom-ai/brains/pull/1179) [`53a3615`](https://github.com/rizom-ai/brains/commit/53a3615cfe9bd28c55b7009b352dbd7a2e1fed23) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits a value that is one of several kinds, such as a form's question: choose its kind, then fill in that kind's own fields. Changing the kind keeps what the new kind shares and drops the rest. A list of such values, like a step's questions, adds a new one of the first kind. A form's questions, their options and the points each option scores are now editable in Studio.

## 0.2.0-alpha.847

### Patch Changes

- [#1177](https://github.com/rizom-ai/brains/pull/1177) [`7a4d743`](https://github.com/rizom-ai/brains/commit/7a4d7433441a38a84cbd7b2613d183795323d97c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio no longer shows an empty Markdown section on a form or a traffic snapshot. Both are stored as YAML files of fields, so they open as fields alone; a form's introduction is one of them, edited as long text.

- [#1175](https://github.com/rizom-ai/brains/pull/1175) [`8608689`](https://github.com/rizom-ai/brains/commit/8608689bca784b991f491d7e30ad6b3a4b072aaf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A quiz report is part of its quiz result: one entry per quiz taken, with the answers, scores and results, and the report last, under "Report". The separate `quiz-report` type is gone; a brain that holds `quiz-report` files from 0.2.0-alpha.830 to 0.2.0-alpha.840 no longer reads them.

## 0.2.0-alpha.846

### Patch Changes

- [#1174](https://github.com/rizom-ai/brains/pull/1174) [`fd586d5`](https://github.com/rizom-ai/brains/commit/fd586d57a87fe0b4f8e94dc37696294a7388c453) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain whose database still holds entries of a type no loaded plugin registers answers questions again. Since alpha.841 such an entry made the startup check of the search index fail on every try, so Chat, the site's ask box and the MCP chat tool kept replying "I'm still getting the knowledge base ready". Those entries are now left out of the index.

## 0.2.0-alpha.845

### Minor Changes

- [#1171](https://github.com/rizom-ai/brains/pull/1171) [`242f039`](https://github.com/rizom-ai/brains/commit/242f039872a39fc5fc50a536342e693d473c03a6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Drafts save as you type in Studio. A second and a half after the last change, a draft saves itself, and the head says Saving…, Saved, Unsaved changes or Not saved where Save changes stood. Ctrl+S or ⌘S saves at once. A refused save waits for the next change, and a conflict waits for you to settle it. A published entry changes on the site only through its button, now named **Publish changes**. Types without publication, such as settings, keep Save changes.

## 0.2.0-alpha.844

### Minor Changes

- [#1170](https://github.com/rizom-ai/brains/pull/1170) [`30de608`](https://github.com/rizom-ai/brains/commit/30de6083789106cb49e014ced559087c336409fb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Details say what each thing does, in a writer's words:

  - The publication switch reads **On the site**, with what its state means: "Draft: only you and your team see it." or "Published: anyone can read it on the site."
  - The slug is the **Web address**, "the last part of its address on the site".
  - A summary says it is "one or two lines that show in lists and when shared", and its assist reads **Write one for me**.
  - A list adds one of what it holds ("Add a topic") without a "tags" marker.
  - A cover image is one group, the picture with **Change** and **Remove**, without its id or an "image entity" marker.

## 0.2.0-alpha.843

### Minor Changes

- [#1163](https://github.com/rizom-ai/brains/pull/1163) [`19896e0`](https://github.com/rizom-ai/brains/commit/19896e02417d44a40fb954ad2a67ffa23493e95b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Feeds carry each body as the site renders it: HTML, with links to entries resolved to their pages, images rendered, and every address absolute, instead of the Markdown source, which feed readers showed as `## ` headings and `[[…]]`. The site build hands extensions a `renderMarkdown` beside `generateEntityUrl`.

## 0.2.0-alpha.842

### Minor Changes

- [#1161](https://github.com/rizom-ai/brains/pull/1161) [`9537af7`](https://github.com/rizom-ai/brains/commit/9537af7ec22a3dc90cb4d302982788bc9c625192) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_convert-links` writes a brain's links to entries in the one form, `[[type/id|words]]`. A short `[[id]]` gains its type, and a link without words gains the entry's title. The first call reports every change and every link it cannot place (no such entry, or an id several types share) and writes nothing. Only the confirmed call rewrites, and each entry only if it is unchanged since it was read. Admin only: an admin asks for it in chat, and its report comes as the confirmation.

### Patch Changes

- [#1162](https://github.com/rizom-ai/brains/pull/1162) [`3498dae`](https://github.com/rizom-ai/brains/commit/3498dae5b5ff3c6bd3d595651b86c4cb605938f3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Uploaded documents get a one-line description. Once a document's text is read, the brain writes what it is and covers from that text; documents read before are described at the next start. Studio shows the description on each document's card and in its details panel, where a person can rewrite it, and the brain never replaces theirs.

## 0.2.0-alpha.841

### Minor Changes

- [#1159](https://github.com/rizom-ai/brains/pull/1159) [`20470e1`](https://github.com/rizom-ai/brains/commit/20470e18a37d7fc60d82f184b414f2bd8f373a27) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Links to entries are written one way everywhere, `[[type/id|words]]`, the form Obsidian follows to the entry's file:

  - **Writing in Studio.** ⌘K, or the formatting bar's link button, searches the brain's entries by title, or takes a web address. A chosen entry is written as `[[type/id|words]]`. Live preview draws it as its words, and ⌘-click opens the entry.
  - **Reading in Studio.** Rendered Markdown links each entry to its Studio page. A short `[[id]]` is found when it is followed.
  - **The site.** Each link to an entry with a page becomes a link to that page. A link to one without a page shows as its words, and no `[[…]]` reaches a reader.
  - **Refine.** When Refine uses up an entry, links to it, short or full, point at what it wrote, in the full form.

## 0.2.0-alpha.840

### Patch Changes

- [#1158](https://github.com/rizom-ai/brains/pull/1158) [`83ae431`](https://github.com/rizom-ai/brains/commit/83ae431754874ae1ad4eee85f9f27698b4631925) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The mail settings are named for what they carry: `MAIL_TO`, `MAIL_API_KEY` and `MAIL_FROM` replace `SETUP_EMAIL_TO`, `SETUP_EMAIL_API_KEY` and `SETUP_EMAIL_FROM`. `brain init`, the deploy files and the fleet templates use the new names. Until 0.3.0 a brain reads each under either name, so an existing `.env` or `brain.yaml` keeps working, and a brain started with only a former name set says so once. A regenerated `.env.schema` asks for the new names.

- [#1160](https://github.com/rizom-ai/brains/pull/1160) [`ebecffe`](https://github.com/rizom-ai/brains/commit/ebecffe24324e8e5a0c97f5aba37816835ec80db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain's own mail shares one look: setup links and invitations, form alerts and quiz reports come on the same white card, with the brain's name above the heading. Form alerts, plain text until now, also arrive as HTML, with a button to the Inbox, and a quiz report's footer names the brain and its site in no language of its own.

## 0.2.0-alpha.839

### Patch Changes

- [#1157](https://github.com/rizom-ai/brains/pull/1157) [`df5b886`](https://github.com/rizom-ai/brains/commit/df5b8867b9e5dd639a8d515e3ad3c3247cb4a2c4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's contact address has one definition: the anchor profile's email, or else the address of its email link. The agent now knows that address when the profile lists it only among its links, and quiz reports are answered to it as before.

## 0.2.0-alpha.838

### Patch Changes

- [#1156](https://github.com/rizom-ai/brains/pull/1156) [`5bb3df2`](https://github.com/rizom-ai/brains/commit/5bb3df25071f0aea97a3560b4d10656e26a82d30) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's email goes out under its own name: a brain named The Fourth sends as `The Fourth <brain@example.com>`, whatever name the `from` setting carries. The `email` interface can also send through any SMTP relay: set `transport: smtp` with the relay's `host`, `port`, `user` and `password`. A temporary refusal is tried again, and a permanent one fails at once.

- [#1155](https://github.com/rizom-ai/brains/pull/1155) [`404bae7`](https://github.com/rizom-ai/brains/commit/404bae7526dee2b6826ba9c8d240ff0b24cb0f17) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A stored public document is published, so a site visitor's Ask box can quote it, unless it is still rendering or its render failed. Documents uploaded through Studio or Chat were withheld before because their stored status, `draft`, read as unpublished. Entity types can declare the statuses that withhold a record with `withUnpublishedStatuses`.

## 0.2.0-alpha.837

### Minor Changes

- [#1154](https://github.com/rizom-ai/brains/pull/1154) [`7a1cd82`](https://github.com/rizom-ai/brains/commit/7a1cd823509b4fa5a7a0ece5d16290a792cb7aa1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Images go into Studio's writing by pasting or dropping them, by the formatting bar's image button, or by Image… in the / menu: Add an image offers the brain's recent images, upload from this device, and on a phone a photo taken now. Each is saved as an image entry and written as `![words](entity://image/<id>)` on its own line.

## 0.2.0-alpha.836

### Patch Changes

- [#1152](https://github.com/rizom-ai/brains/pull/1152) [`1b1ec46`](https://github.com/rizom-ai/brains/commit/1b1ec46835395784517bf54841713be84178bee9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Uploaded documents are found by their text. A background job reads each uploaded PDF's pages or EPUB's sections, up to 200, once per file; search, Chat and embeddings use that text, and Studio's details panel says how far it was read. Documents stored before this are read once at startup. Entity types declare it with `readText` on `defineEntity`.

## 0.2.0-alpha.835

### Patch Changes

- [#1150](https://github.com/rizom-ai/brains/pull/1150) [`4d159ff`](https://github.com/rizom-ai/brains/commit/4d159ffd22aee2c5baa539b8d11f347d00a763df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The web and worker roles collect their garbage in full every 30 seconds. An import burst's garbage no longer stays resident: in the import-burst soak, memory growth drops from ~300 MB to ~200 MB, for a ~30 ms pause every 30 seconds.

## 0.2.0-alpha.834

### Patch Changes

- [#1149](https://github.com/rizom-ai/brains/pull/1149) [`1944ba1`](https://github.com/rizom-ai/brains/commit/1944ba1ec094969b3f44821eff943efb0e6a7707) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A deploy rebuilds the production site even when the previous container's worker runs the new process's startup import. In a rolling deploy both workers share the job queue, and the startup import's progress reached only the web process paired with the worker that ran it. The new web process then never learned that the import had finished, never settled its startup content, and never rebuilt the site. It now asks the shared queue about the import every few seconds until it settles.

## 0.2.0-alpha.833

### Patch Changes

- [#1148](https://github.com/rizom-ai/brains/pull/1148) [`8832507`](https://github.com/rizom-ai/brains/commit/883250733a620b482699f495fda695bd4435855a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A running brain uses about 270 MB less memory. The supervisor no longer loads the brain: it runs the migrations in a child that exits, then starts web and worker. Loading `brain.js` no longer evaluates every command and the whole canonical brain, so `brain --version` and every command but `start`'s app roles load a fraction of it.

## 0.2.0-alpha.832

### Minor Changes

- [#1141](https://github.com/rizom-ai/brains/pull/1141) [`6d12a5d`](https://github.com/rizom-ai/brains/commit/6d12a5d3938c48f47957e2f85ab8c4209e20c973) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A public book's EPUB is kept as a document. The book makes it when the book or one of its sections changes, over one document per book, and the site build carries the kept file instead of rendering one; a book whose EPUB is not kept yet offers no download until the build after it is. An attachment provider may name what its output depends on (`key`), a document attachment may be an EPUB, and a media provider can read a container's members as stored. A brain composed with `book` needs `document` beside it.

## 0.2.0-alpha.831

### Minor Changes

- [#1143](https://github.com/rizom-ai/brains/pull/1143) [`c708da4`](https://github.com/rizom-ai/brains/commit/c708da45ee6e7e5d5c820340443758b68e62a305) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's editor gets its writing tools: a formatting bar (style, bold, italic, strikethrough, code, lists, checklist, quote, divider) beside the writing, and above the keyboard on a phone; a / menu at the start of a line for headings, lists, a checklist, a quote, code, a table or a divider; a small bar beside selected words (bold, italic, quote, Ask); ⌘B, ⌘I, ⌘E and ⌘⇧X; and undo and redo, which the editor did not have.

### Patch Changes

- [#1144](https://github.com/rizom-ai/brains/pull/1144) [`41cdd98`](https://github.com/rizom-ai/brains/commit/41cdd985608f0c0aeec583f8ca2a33fb61839bf3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A quiz report is written for the person who took the quiz. The prompt `quiz:report` said the owner would review it first, which was no longer true once reports were emailed straight to takers. A taker's reply also reaches the owner when the profile lists its email among its links. A brain whose prompt is unedited gets the new wording on its next start.

- [#1145](https://github.com/rizom-ai/brains/pull/1145) [`74aa138`](https://github.com/rizom-ai/brains/commit/74aa138d925ba5a557cabe032913c93a34073055) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The home page of a brain that holds seminars opens on its newest seminar. The question is the page's heading, and under it sit the speakers as they answered: each under his name with his opening line and the first words of his own he quotes, the one who stood set above those who answer him. The brain's claim becomes a line under that table, and the earlier seminars follow below. While no seminar has been held, the page opens on the claim alone.

- [#1142](https://github.com/rizom-ai/brains/pull/1142) [`e685f5c`](https://github.com/rizom-ai/brains/commit/e685f5c8509e05b72559537b02d1dfa1afc3f480) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's upload answers a file its type refuses, such as a file that is not what its name says, with 422 and the reason instead of 500.

## 0.2.0-alpha.830

### Minor Changes

- [#1140](https://github.com/rizom-ai/brains/pull/1140) [`cd99d1d`](https://github.com/rizom-ai/brains/commit/cd99d1d0e49c5eecdacd6524ff12745469d3e04c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's editor opens on the writing, with live preview: headings, emphasis, links, quotes, lists, checklists, images, code and tables read as they will on the page, their Markdown marks showing faintly only on the line being written, and the file kept exactly as typed. The plain Markdown is one quiet step away: M↓ at the body's head, ⌘/, or "Show Markdown" in the ••• menu, remembered in this browser.

### Patch Changes

- [#1139](https://github.com/rizom-ai/brains/pull/1139) [`03a1087`](https://github.com/rizom-ai/brains/commit/03a10871fec2f29242082102da5ca204d5a62ebf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The web and worker processes can open the auth database at the same moment, on a new brain or after an upgrade with a new auth migration. The one that lost used to fail with "table already exists", and its process came up without auth. It now sees the migrations the other process applied and starts.

- [#1134](https://github.com/rizom-ai/brains/pull/1134) [`d720673`](https://github.com/rizom-ai/brains/commit/d720673f51dc1b4c3034ae79f54bfa33fedf29cf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A quiz can have a report written from each result. Add a `report` block with your `instructions` to the quiz's form: your own method for the report, in your own words. Each time the quiz is taken, the brain writes a report from that result, in the language it was taken in, files it beside the result, and emails it to a taker who left an address, without your reading it first. A taker's reply reaches the address on your profile, and a result taken before the quiz had a report offers Send report in the Inbox. A result now keeps what every outcome scored, so a report can quote the numbers, and says where its report stands. The answers and results go to the brain's AI provider; the taker's name and email never do. How every report is written is the prompt `quiz:report`, editable under Prompts. A quiz without a `report` block behaves as before.

## 0.2.0-alpha.829

### Patch Changes

- [#1136](https://github.com/rizom-ai/brains/pull/1136) [`3a85d0e`](https://github.com/rizom-ai/brains/commit/3a85d0e8d4e7f0dc46091964107060e2a76906a4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book brain answers every question as its author. When no section of the imported works addresses a question, it no longer declines: it answers as the author would, reasoning from positions his works do hold, says plainly that no passage addresses the question directly, and quotes or cites only what a section it found contains.

## 0.2.0-alpha.828

### Minor Changes

- [#1133](https://github.com/rizom-ai/brains/pull/1133) [`95fd69f`](https://github.com/rizom-ai/brains/commit/95fd69f39222756c4eb4c81655543fef97a6d0b9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's top bar is a floating command: the brain named once at the head of the sidebar, the page as a path, one capsule for search, commands and Ask, a light and dark switch, and an account menu with Appearance and the public pages. Search, Ask and the account are within reach on every page and at every width.

## 0.2.0-alpha.827

### Minor Changes

- [#1132](https://github.com/rizom-ai/brains/pull/1132) [`2b36e22`](https://github.com/rizom-ai/brains/commit/2b36e229352a1627e4141d3f5d37eff40e2fcfa3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Documents can be EPUBs as well as PDFs. An `.epub` in the `document` folder is taken from Studio's upload, the drive, Obsidian and a synced folder, checked by its bytes (a zip whose first entry is the EPUB media type, with a readable package), and stored with the sections of its spine. A file that is not what its name says is refused with the reason. Studio lists an EPUB with its format and sections and opens it with its table of contents and Download. A post's document attachments stay PDFs.

## 0.2.0-alpha.826

### Minor Changes

- [#1131](https://github.com/rizom-ai/brains/pull/1131) [`7d10395`](https://github.com/rizom-ai/brains/commit/7d1039528398f0c89e10112581726dec3abb3a1f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A document declares where it came from: `origin` is `uploaded` for a file a person put in the brain (upload, the drive, Obsidian, a synced folder) and `rendered` for a view the brain made of another entry. Documents stored before the field read as `rendered` when they name a source entry and `uploaded` otherwise, through `documentOrigin`; their files are left as they are until their next save.

## 0.2.0-alpha.825

### Minor Changes

- [#1129](https://github.com/rizom-ai/brains/pull/1129) [`ff3596f`](https://github.com/rizom-ai/brains/commit/ff3596f31013f1b0a2da9670f640255f967b0f5d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio has a Documents page under Library › Media: the brain's PDFs as a list, upload from the page, and each one opened with its file, an editable title, its facts, the posts that attach it and the entry it was made from. A document's address opens there instead of the editor. Uploads take up to 25 MB for documents, record their page count, and an entity's `create.fromUpload` may name its own `maxBytes`.

### Patch Changes

- [#1130](https://github.com/rizom-ai/brains/pull/1130) [`c6f7d98`](https://github.com/rizom-ai/brains/commit/c6f7d98b45e8fb4b1c4275d91cc31bdfd928a52b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A deploy rebuilds the production site even when the brain's startup import had a failure. Before, one file the import could not read meant the startup content never settled, so production kept the pages the previous version built while preview, which builds on content changes, moved on. The site is now built again from stored content, and the failure is logged. The directory-sync status reports the last startup import (when it ran, whether it succeeded, what it imported and failed) and the open issues with their paths, kept apart from the recent runs that periodic syncs push it out of.

## 0.2.0-alpha.824

### Minor Changes

- [#1128](https://github.com/rizom-ai/brains/pull/1128) [`06dfac6`](https://github.com/rizom-ai/brains/commit/06dfac6aa51c01a53612b55148a3092ac04f5582) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard on a phone: full width at Studio's 16px gutter, readable faint text, maps that pan instead of cropping, one inset for every card, and stat captions that turn amber with their value.

## 0.2.0-alpha.823

### Minor Changes

- [#1127](https://github.com/rizom-ai/brains/pull/1127) [`d536ca5`](https://github.com/rizom-ai/brains/commit/d536ca5bf0842f2b731b17d5b9b888406f41eadb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's screens, one by one, made consistent on a phone.

  - An open item (an inbox message, a board card) is a screen of its own on a phone: the top bar leads back to the list, and the item sits at the page's gutter without a card around it. Hosts can carry a detail's way back in their own bar through the renderer's new `onDetailChange`.
  - The top bar stays at the top of long screens as they scroll; the Studio frame no longer stops at the screen's height.
  - Agents and skills are called by their name rather than their id; a record named for its type (SWOT) by the type.
  - A chosen image's details are a sheet over the grid, with Done; its preview is as wide as its fields.
  - Account's tabs are one row that scrolls, keeping the open tab in view, and a tab no longer repeats its own name as a heading.
  - A page head keeps its height whether a tab offers an action or not.
  - A text block (a card's text, notes, a message) reads in the interface face rather than mono.
  - A column's edge is one weight all round; only a column with a tone marks its top.
  - In Chat, Filter stays beside the search when it opens, and an empty list offers no search.
  - Traffic's share bars sit under their own rows, each row opening its entry; a published day stays visible in the dark climate.
  - Open and Download on a chat attachment read as buttons, without an underline.

## 0.2.0-alpha.822

### Patch Changes

- [#1126](https://github.com/rizom-ai/brains/pull/1126) [`c10e1ba`](https://github.com/rizom-ai/brains/commit/c10e1baf57657e7e68c95b2f31108a58991f211f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Inbox offers "Track as action item" on an opened item again. The Board registered the follow-up, but the Inbox had no link for it and left it out.

## 0.2.0-alpha.821

### Minor Changes

- [#1125](https://github.com/rizom-ai/brains/pull/1125) [`8326e5f`](https://github.com/rizom-ai/brains/commit/8326e5f04f7311a3ef2451acc277dc465bea50de) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, everything that opens over a page is the same sheet.

  - The tab bar's section sheet is the shared sheet: the same backdrop, a title in the display face and the same 44px close as dialogs, confirmations and forms.
  - Sheets keep the phone's 16px gutter.
  - Fields in a sheet or an action form read as fields on a page: sans labels, inputs on the card, and 16px text on a phone so it does not zoom in on focus.
  - Deleting an entry marks its confirmation with ⌫ rather than a ×, which read as a close.

### Patch Changes

- [#1124](https://github.com/rizom-ai/brains/pull/1124) [`294fdcf`](https://github.com/rizom-ai/brains/commit/294fdcfc8e9809027d9b8c5765d04899b7185694) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Inbox item for a pickup notice that could not be posted offers "Open in Memory", which opens Memory on that channel with the notice's first decision or insight open. Views can link to Memory through the `memory` launch, optionally on a `channel` and a `selected` entry.

## 0.2.0-alpha.820

### Minor Changes

- [#1121](https://github.com/rizom-ai/brains/pull/1121) [`6706e59`](https://github.com/rizom-ai/brains/commit/6706e595caeec513970f926893998d7dd059bd55) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio on a phone shares one set of foundations.

  - One 16px gutter on every phone screen, as the mockups set (pages, the editor, Brain's pages, the preview, collection members, the chat composer, the tab bar's sheet).
  - No scrollbars drawn on a phone, so a page's right edge and the tab bar stay put between screens.
  - A finger's width for row actions (Open in editor, Move, Done, Review…), the header's mark and tag removal; small buttons read at the same size as the rest.
  - Folds read alike: Properties, Sync details and folded cards are one ruled row with a semibold summary.
  - Borders and outlines written as a shorthand never drew. Tag chips have their border again, the rule under Source and Preview runs the full width, quotes have their accent bar, and focus rings are the accent ring rather than the browser's. A test keeps them written longhand.
  - Filter and sort is on in the accent, as Compact is; keyboard hints are hidden on a phone; the editor's footer rule is the same hairline in both climates; Brain's fields sit closer together.

### Patch Changes

- [#1122](https://github.com/rizom-ai/brains/pull/1122) [`c748fb0`](https://github.com/rizom-ai/brains/commit/c748fb0c402ade994f9815b0f85868e7db136932) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A search in Memory offers "Ask the brain about this", which opens Chat with the question in the composer for the person to send. A Studio workspace link can do the same through the `ask-in-chat` launch, which carries a `question`.

## 0.2.0-alpha.819

### Minor Changes

- [#1120](https://github.com/rizom-ai/brains/pull/1120) [`0486d53`](https://github.com/rizom-ai/brains/commit/0486d53ce932c784da722bf5f290154a299b3fc0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, the editor is the writing with Details pulled up when needed.

  - The top bar leads back to the collection and holds Save and the document menu. The back link and actions no longer take a row of their own above the title.
  - Source and Preview are the body's own tabs, as on every other width, instead of a Properties / Source / Preview menu.
  - Details opens as a sheet over the writing from the bottom bar, beside Ask, and Done puts it away. Opening Details is no longer remembered as where the next entry opens.
  - Brain's single pages (Style Guide, Anchor profile, Brain character, Site info) are pages, not open entries: the tab bar stays below them, and their name is in the top bar instead of repeated as a title.
  - Fixed: a page with a way back made the desktop brand mark wrap, and Details' sheet styles reached the desktop inspector.

## 0.2.0-alpha.818

### Patch Changes

- [#1118](https://github.com/rizom-ai/brains/pull/1118) [`7f1381d`](https://github.com/rizom-ai/brains/commit/7f1381d535c40842ed8eea9294ae208669745069) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault` connects to a brain the way Obsidian does: with `--connect`, or on a terminal when no app password is kept, the brain opens in the browser on Account → Drive, and once you confirm there, Studio hands `brain vault` an app password of its own. It waits on this computer only (`127.0.0.1`, a free port), and the password goes over in a form post, never in an address. In Neovim, `:Brain connect` does it. Studio's Connect card now takes requests from Obsidian and from `brain vault`.

## 0.2.0-alpha.817

### Minor Changes

- [#1117](https://github.com/rizom-ai/brains/pull/1117) [`8ec2ede`](https://github.com/rizom-ai/brains/commit/8ec2edefad8f0499218000299d1ad719855b8234) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, Studio's top bar carries the page.

  - The bar shows the page's name, its one primary action in the accent, and, under another page, a back chevron. The large title no longer repeats it below.
  - Library's New field note shows on a phone again; the tab bar had covered the old bottom bar it lived in. The entry count shows there too.
  - Chat's thread has one bar: back to the conversations, its title, Open entry and its details. While the conversations are the screen, the bar is theirs, with New.
  - Board's New card is the page's primary action, in the head on every screen.
  - A collection names its section in the bar ("Brain · Agents"), as Library's already did.

## 0.2.0-alpha.816

### Patch Changes

- [#1115](https://github.com/rizom-ai/brains/pull/1115) [`4d09106`](https://github.com/rizom-ai/brains/commit/4d091069be133cdf0f495b21cffcb2ee8dfcf7a2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault --json` tells an editor the conflicts waiting for a choice, as it starts and whenever a sync makes or settles one, and settles one on the editor's word: `{"type":"settle","copy":…,"keep":"mine"|"brain"}`. The Neovim plugin shows a conflict as a diff with `:Brain conflicts` and settles it with `:Brain keep mine` or `:Brain keep brain`.

- [#1114](https://github.com/rizom-ai/brains/pull/1114) [`6497481`](https://github.com/rizom-ai/brains/commit/649748167d481e9f6f6dadb297f50f354ca77684) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio gets a Memory page under Home, beside the Board, for trusted members. It lists what the brain's channels decided and found out, newest first, filtered by kind, channel and whether it still holds. An entry opens with its text, who decided or stated it, where it came from, and what it replaced or was replaced by. The page marks what was recorded since each member was last there and counts it in the navigation.

  An entry shows how the team got there: what it replaced, and the insights, decisions and cards picked up from the same stretch of conversation.

  A pickup notice that could not be posted in its channel becomes an Inbox item, cleared by posting it.

  Memory can be searched: the answer leads with what holds and ends with what no longer does. A Studio workspace's query block takes an optional `search`, one text field written to the query when the person submits it.

  A Studio workspace's loader is told why its data is read (`reading`: `"page"` when a person opened the workspace, `"navigation"` when the host counts its badge or lists its attention), so a workspace that remembers a visit records one only for the page.

## 0.2.0-alpha.815

### Patch Changes

- [#1113](https://github.com/rizom-ai/brains/pull/1113) [`9af234a`](https://github.com/rizom-ai/brains/commit/9af234a1f878a3467dda6f3efbd46082517db632) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault` no longer misses a change made in the brain right after its first sync: once it starts asking the brain for changes, it compares everything once, so a change made in between arrives within a moment instead of at the next half-hourly compare.

- [#1113](https://github.com/rizom-ai/brains/pull/1113) [`5c9ecb4`](https://github.com/rizom-ai/brains/commit/5c9ecb4230427dc1de5ae2223a9d1323d0b526d1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault <folder> --json` talks to an editor in JSON lines: what it plans, reports and asks goes out on standard output, and answers, saved files, files held unsaved, `sync` and `stop` come in on standard input. A file the editor says it saved goes up at once, and a file it holds unsaved is left alone. The Rizom Brain plugin for Neovim, in `packages/neovim-plugin`, runs it.

## 0.2.0-alpha.814

### Patch Changes

- [#1112](https://github.com/rizom-ai/brains/pull/1112) [`c7fb0ac`](https://github.com/rizom-ai/brains/commit/c7fb0ac3feb442262fae43928a7732e8bb6ba682) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault <folder>` now keeps following the brain after the first sync, until it is stopped with Ctrl+C: changes made in the brain arrive within a moment, a saved file goes up once it has not changed for two seconds, a file deleted in the folder is deleted in the brain, and a note renamed in the folder (while following, or between runs) is renamed in the brain, keeping the entry. Everything is compared every 30 minutes. While the brain is away it is asked again, and what was saved meanwhile goes up once it answers. `--once` still syncs once and exits. Only one `brain vault` syncs a folder at a time.

## 0.2.0-alpha.813

### Minor Changes

- [#1111](https://github.com/rizom-ai/brains/pull/1111) [`2187e01`](https://github.com/rizom-ai/brains/commit/2187e01eeedcb642ba62917dad1ca07c1a14fad4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Chat keeps its conversations in view.

  - The conversations sit beside the open one, by day (Today, Yesterday, This week, Earlier). One about an entry carries the entry's title under its own; the others say when ("2 hours ago", "Thursday").
  - The head says what a conversation is about ("About: Notes from the rhizome"), with Open entry to go to it. History and its dialog are gone.
  - Your brain's answers read in the manuscript face, marked as your brain's, as in Ask.
  - Ways to start sit just above the composer while a conversation is empty.
  - On a phone the conversations are their own screen, which Chat opens on when no conversation is open; a conversation opens over them, with a way back.

## 0.2.0-alpha.812

### Minor Changes

- [#1108](https://github.com/rizom-ai/brains/pull/1108) [`bcc97a0`](https://github.com/rizom-ai/brains/commit/bcc97a0dec23b6c283bbec9ffe365490c4ef2662) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A sync client's person can ask the brain from their notes app.

  - `agent:ask` and `agent:ask-confirm` in `@brains/contracts`: one turn with the agent, and a yes or no to a change it waits to make, for a person who reached the brain a way that holds no agent. Web Chat answers both: it runs the turn as that person, in a conversation of theirs that it made (an id the asker names is continued only when it exists and is theirs), with the entry they have open framed as reference material it cannot break out of. Chat stays for admins and trusted people.
  - `POST /dav/.brain/ask` with `{ question, conversation?, path? }` and `POST /dav/.brain/ask/confirm` with `{ conversation, approval, confirmed }`, for sync clients with an app password that may save. The drive says who is asking and reads the open file at their scope. The answer is the text, each source as its file on the drive where the asker may see one, and each waiting change by its summary; a change's arguments and a failed turn's error text stay in the brain. Bodies and ids are bounded.
  - Conversations asked this way are recorded under the interface type `obsidian`.
  - The Rizom Brain plugin for Obsidian has an "Ask your brain" panel that uses both, and saves a captured web address as a link through it.

- [#1105](https://github.com/rizom-ai/brains/pull/1105) [`d23cae4`](https://github.com/rizom-ai/brains/commit/d23cae458380fee94c98efd06f25c297f5b86635) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A sync client's person can publish an entry from their notes app.

  - `publish:request` in `@brains/contracts`: publish one entry now, as a person. The publishing pipeline answers it with what its publish action does once confirmed: the person must be an admin, as for that action, and hold the publish permission; the entry must be public, complete and not yet published; and its provider publishes it. Why not, when not, is passed on.
  - `POST /dav/.brain/publish` with `{ "path": "<file>" }`, for sync clients with an app password that may save: the drive names the entry the file is and sends that request. It is the only thing a POST does on the drive, and WebDAV clients are not told of it. Its body is bounded, and nothing below `.brain/` can be locked.
  - The Rizom Brain plugin for Obsidian has a "Publish this entry" command that uses it.

- [#1109](https://github.com/rizom-ai/brains/pull/1109) [`dfac03d`](https://github.com/rizom-ai/brains/commit/dfac03d683045ff29739080e53cfb802c8a39dff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Traffic reads as a page, not four tables.

  - One sentence says how the period went against the one before ("1,240 readers in the last 30 days, 12% more than the month before."), with your own visits named and left out.
  - The period is a switch in the head: 7, 30 or 90 days, or All. All now really covers every recorded day; it used to fall back to 30.
  - The chart marks its busiest day and names it under the bars.
  - Most read lists your entries by title, each opening the entry; other pages follow by path. Where readers came from shows as shares, and countries as chips by name.
  - Views can put one choice in the head (`headQuery`), and lists gain `ranked` (bars that keep their links) and `chips` presentations, with an optional count `unit`.
  - The dates under a chart are muted rather than faint, so they stay readable in the dark climate.

### Patch Changes

- [#1110](https://github.com/rizom-ai/brains/pull/1110) [`4816b42`](https://github.com/rizom-ai/brains/commit/4816b4226066958a4aef76367a86aa38636afb57) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain vault <folder> --once` keeps a folder of files in step with a brain, the way the Rizom Brain plugin keeps an Obsidian vault: notes at the top, every other entry in its type's folder, through the brain's drive. Name the brain once with `--address`; the first sync shows what it will download, send up and replace, and starts on a yes (or `--yes`). The app password comes from `BRAIN_VAULT_USERNAME` and `BRAIN_VAULT_PASSWORD`, or is asked on a terminal and kept in `~/.config/rizom-brain/credentials.json` for its owner only. Deleted files go to the folder's `.rizom-brain/trash`. Following the brain without `--once` comes later.

## 0.2.0-alpha.811

### Minor Changes

- [#1107](https://github.com/rizom-ai/brains/pull/1107) [`1a339c7`](https://github.com/rizom-ai/brains/commit/1a339c72e4ecf6554503ccb51479d73bfd9e592b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site leads with the site itself.

  - The preview is drawn beside how it stands against the live site ("The preview is 3 changes ahead of your live site."), with the entries changed since the last publish listed as links that open them.
  - Publish site is the page's one head action; Build preview sits beside the preview it rebuilds.
  - Builds are a short history in words with lights; builds that changed nothing are left out. Routes, rebuild timing and environment details fold under Technical.
  - A new `webpage` view block shows a web page as it renders: drawn at a desktop width and scaled into its frame, sandboxed apart from Studio and out of the tab order. Only http and https addresses are accepted.

## 0.2.0-alpha.810

### Minor Changes

- [#1106](https://github.com/rizom-ai/brains/pull/1106) [`b7ef250`](https://github.com/rizom-ai/brains/commit/b7ef2508ab1bb5ecd4d1679cc58fe60da493a89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, Studio's sections are a tab bar along the bottom, replacing the Browse sheet.

  - Home, Library, Publish, Chat and Brain each open their first page; the tab of the section you are in is marked, and a light shows when anything in it needs you.
  - Tapping the tab you are in opens that section's other pages in a short sheet, with counts and what needs you.
  - An open entry keeps its own bar and way back, so the tab bar steps aside while editing.
  - The header keeps the brand mark where Browse was.

## 0.2.0-alpha.809

### Minor Changes

- [#1102](https://github.com/rizom-ai/brains/pull/1102) [`560f1c2`](https://github.com/rizom-ai/brains/commit/560f1c27e5f55856e8691a16899ec8c125b5a582) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A sync client can ask the drive which entries are nearest to one.

  - `GET /dav/.brain/related?path=<file>&limit=<n>`, for sync clients (`X-Brain-Sync: 1`): the entries with text nearest the entry at that path, closest first, as the asker may see them, each as its file on the drive with its title, type and distance. At most twenty-five, ten when not said.
  - A path that names no entry the asker may see has none. A brain that keeps no index of meaning answers `indexed: false`.
  - The Rizom Brain plugin for Obsidian shows them in a side panel beside the open note.

### Patch Changes

- [#1100](https://github.com/rizom-ai/brains/pull/1100) [`48670e2`](https://github.com/rizom-ai/brains/commit/48670e28fe180895962135ceef9e4ec3734b70ba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - One side panel at a time beside an entry: opening Ask puts Details away, and showing Details closes Ask. Details comes back when Ask closes, as it was.

- [#1099](https://github.com/rizom-ai/brains/pull/1099) [`0c00e47`](https://github.com/rizom-ai/brains/commit/0c00e470630730f238b789f78eb0caf78f84420c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site whose sections bring their own drawing per language loads: the brain no longer refuses its definition for carrying those drawings.

## 0.2.0-alpha.808

### Patch Changes

- [#1089](https://github.com/rizom-ai/brains/pull/1089) [`5bab74a`](https://github.com/rizom-ai/brains/commit/5bab74a90547a12f8c6b4b73f52a1a398784ec2c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new entity type, the insight: what a conversation learned or concluded, stored like a decision with the conversation it came from, who stated it and whether it still holds. An insight can be recorded by hand at `shared` or `restricted` visibility, the brain draws on insights from the same space when it answers there, and the dashboard lists recent ones. In the team bundle, trusted users may act on insights as they may on decisions.

  With `captureInsights` set in the conversation-memory configuration, the brain also picks insights up from its configured chat spaces as people talk, announces them beside the batch's cards and decisions with an Undo, and supersedes one it wrote when a later finding overturns it. The setting is off by default.

## 0.2.0-alpha.807

### Patch Changes

- [#1082](https://github.com/rizom-ai/brains/pull/1082) [`933e473`](https://github.com/rizom-ai/brains/commit/933e4734a58794d658b516a4cfe2f96a827c8ed5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Decisions from team channels. In a configured chat space the brain picks up what the team decides as people talk, beside the action items it already picks up, and stores each decision at the brain's memory visibility with who decided it. It announces them in the channel beside the batch's cards, each with an Undo; a decision someone has edited since is kept. When later messages overturn a decision the brain picked up and nobody has edited, it is marked superseded and names the decision that replaced it; taking the new one back makes the old one active again.

  A pickup run that died after writing cards now still announces them when its range is processed again.

  Record a decision by hand: asking the brain to note what was decided now stores a valid decision, taking the conversation it was said in as its source. A decision is never public, so the request states `shared` or `restricted` visibility. A decision's conversation and time range are optional in its stored metadata; decisions already stored read unchanged. Create routes learn the caller's conversation id.

## 0.2.0-alpha.806

### Minor Changes

- [#1093](https://github.com/rizom-ai/brains/pull/1093) [`53ff509`](https://github.com/rizom-ai/brains/commit/53ff5094be9e95fbfa5ff39d1e0b153dac72b736) Thanks [@yeehaa123](https://github.com/yeehaa123)! - ⌘K runs the actions a page offers, from any page.

  - A workspace action can be offered in Studio's palette with `palette: true`, when it needs no input and asks for no confirmation. Studio lists it for whoever the workspace admits at the action's permission.
  - Site's Build preview (trusted) and Content sync's Sync now (admin) are offered. Choosing one runs it and opens its page; if it fails, the palette stays open and says why.

### Patch Changes

- [#1094](https://github.com/rizom-ai/brains/pull/1094) [`5b50c1c`](https://github.com/rizom-ai/brains/commit/5b50c1cbfc2c686db2eb85db628a694f3c9d8247) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The page a palette action belongs to ("Site") reads at full contrast in both themes.

## 0.2.0-alpha.805

### Minor Changes

- [#1092](https://github.com/rizom-ai/brains/pull/1092) [`070c8f6`](https://github.com/rizom-ai/brains/commit/070c8f6843cfd68eb75fd2a9dbbe7ebf8e2284dd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The drive takes PDFs.

  - A PDF saved to `document/<id>.pdf` on the drive is stored as a document, the way an image saved to `image/` is stored as an image: only in that folder, only when the bytes are a PDF, under the action policy, and over the version the save was based on. A new one records its file name and page count; replacing one keeps what described it.
  - The Rizom Brain plugin for Obsidian syncs the `document` folder both ways with it.

- [#1091](https://github.com/rizom-ai/brains/pull/1091) [`7bbb709`](https://github.com/rizom-ai/brains/commit/7bbb7098ebba7af06fd004e70001ee6754d70cd3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - ⌘K lives in Studio and answers trusted members, not only admins.

  - The palette opens with ⌘K or the chrome's search chip. It leads with what is open (Ask about this entry, ⌘J), then what can be done (start a new entry of a type you may create, ask your brain what you typed, switch light and dark), then the pages and entries you may open.
  - Studio answers the pages and entries itself, for any trusted member or admin, reading entries at the caller's visibility. It no longer depends on the dashboard plugin or its admin-only jump route.
  - The dashboard keeps its own palette.

## 0.2.0-alpha.804

### Minor Changes

- [#1090](https://github.com/rizom-ai/brains/pull/1090) [`8ccdfbe`](https://github.com/rizom-ai/brains/commit/8ccdfbea7d7fd7384d1757fc50c35190312ba4da) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A sync client can tell the drive a conflict is settled.

  - `DELETE /dav/.brain/conflicts/<id>`, for sync clients (`X-Brain-Sync: 1`) with an app password that may save: the conflict is dismissed as that person, by the conflict service's own rules. The answer is the same whether the conflict was theirs, another person's, already settled or never there.
  - The Rizom Brain plugin for Obsidian uses it: when a conflict is settled in Obsidian, its Inbox entry goes too.

## 0.2.0-alpha.803

### Patch Changes

- [#1085](https://github.com/rizom-ai/brains/pull/1085) [`302efdc`](https://github.com/rizom-ai/brains/commit/302efdcf06093fb2d1b1d543ad279990da6c0b6f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The `brain` CLI rejects flags a command does not take, instead of dropping them.

  - An unknown or removed flag, such as `brain start --cli`, stops with an error that names the flag and the command, suggests the closest flag when one is near, and points to `brain <command> --help`.
  - Each command takes the global flags (`--remote`, `--token`, `--help`, `--version`) and its own. `brain eval` still passes its flags to the eval runner.
  - A brain-specific command also takes a flag for each input field of its tool, such as `brain build --environment preview`; a switch field takes the flag alone. Before, such a flag was dropped and its value read as the next argument. Once the brain has found the tool, a flag that names none of its fields is refused, with the nearest field suggested.
  - `--preview` is a flag of brain-specific commands whose tool has an `environment` input: `brain build --preview` builds the preview site, as `brain build preview` does. Before, it reached no tool input and did nothing. Built-in commands, and brain-specific commands without an environment, now refuse it.
  - `--outputDir` is gone: no brain command took it. The site builder writes where its plugin config says.
  - The `--remote` refusal on built-in commands gives `brain status --remote <url>` as its example, a command with the same name locally and remotely.

## 0.2.0-alpha.802

### Patch Changes

- [#1088](https://github.com/rizom-ai/brains/pull/1088) [`49c9689`](https://github.com/rizom-ai/brains/commit/49c9689db3ade60a14c1a37e17a6ef2ce23768ec) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that holds seminars shows its notes on its site. The note type has no pages of its own, so the seminar capability brings them: `/notes` lists every public note by title under its opening sentence, and `/notes/<id>` shows a note as written, its quotes and links kept. Brains without the seminar capability are unchanged.

## 0.2.0-alpha.801

### Minor Changes

- [#1083](https://github.com/rizom-ai/brains/pull/1083) [`5e2c373`](https://github.com/rizom-ai/brains/commit/5e2c3736ff82b900ecfb6f689fe067b94cb4766c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ask beside the editor, and the selection bar folds into it.

  - Ask (⌘J, or the Ask button in the editor's head; on a phone, in the bar below the writing) opens Chat beside the open entry, already about it. The conversation is the entry's own: one per person and entry, and full-page Chat shows it too.
  - Selecting a passage makes Ask about the selection. Review, Fact-check, Related and Rewrite are starters, as the rewrite bar's presets were, and the bar above the body is gone.
  - Who to ask is picked in the panel: your brain, or a brain you are connected to, which answers from what it has published.
  - An answer can propose text for one of the entry's fields, the body or the selection. A proposal is a card with Apply or Replace selection; it puts the text in the draft, and nothing is stored until you save.
  - Web Chat takes an open entry as a conversation's context, read through Studio as the asker may read it, and tells the model how to propose a field's text.

## 0.2.0-alpha.800

### Patch Changes

- [#1081](https://github.com/rizom-ai/brains/pull/1081) [`4d0bbff`](https://github.com/rizom-ai/brains/commit/4d0bbffe63ac05f5dcc25d2b9fbb5c0c59e9e2bb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An owner can show a peer under a name of their own. An agent in the directory takes an optional `shownAs`; where it is set, `network_ask` attributes the peer's answer and sources to that name, and a seminar is held and stored under it, so a brain that reads with Karl's brain can call him Marx in chat, in its seminars and on its pages alike. A card refresh and a reconnect keep the name, and a reconnect now keeps the owner's notes too. `plugins.seminar.peers` no longer carries names: it is the list of agent ids that orders the peers on the brain's pages.

## 0.2.0-alpha.799

### Patch Changes

- [#1080](https://github.com/rizom-ai/brains/pull/1080) [`9eefbe6`](https://github.com/rizom-ai/brains/commit/9eefbe6f5cda5493d8eb00f8967630b6ff6554a7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that holds seminars answers a live question as a seminar would. Its instructions tell it to put a question about its peers' ideas or texts to them, to give each peer's answer under his name without merging them into one voice, to add no quotation or citation a peer did not give, to say so when a peer had nothing, and to close with where they meet and where they part. The rules come with the seminar capability, so no brain has to carry them in its character.

## 0.2.0-alpha.798

### Patch Changes

- [#1079](https://github.com/rizom-ai/brains/pull/1079) [`4c69639`](https://github.com/rizom-ai/brains/commit/4c6963952a1f77602a93f2a47b425b3caa80cf96) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A source another brain gave in Chat opens on that brain and names it, instead of linking to an entry this Studio does not have. Its title in the answer stays plain text.

## 0.2.0-alpha.797

### Minor Changes

- [#1078](https://github.com/rizom-ai/brains/pull/1078) [`ffbdddc`](https://github.com/rizom-ai/brains/commit/ffbdddcfbbf7ac874cf8bfb4afeb9bd22a996d5a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Chat links what it names, and a new conversation offers ways to start.

  - An answer that names an entry it drew on links that name to the entry in Studio, and its sources are chips that open each entry in place. A source that is not an entry opens where it lives, in a new tab.
  - A new conversation offers up to four ways to start, from what the brain has: its inbox, its publishing, its posts and notes. Choosing one fills the composer; nothing is sent until you send it.

## 0.2.0-alpha.796

### Minor Changes

- [#1077](https://github.com/rizom-ai/brains/pull/1077) [`bc2a12d`](https://github.com/rizom-ai/brains/commit/bc2a12dd42e5b90b532d2212f1b5ca92e23ca5d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publishing is one board, a post starts as a draft, and Site leads with the site itself.

  - Studio starts a new entry of a publishable type as a draft, and leaves the fields its type needs to publish empty instead of required, so creating a post asks only for its title and body. Stored posts are read as before.
  - An entity type's `publish` declaration can name `requiredFields`. Posts name excerpt and author. content-pipeline refuses to queue or publish an entry until those are filled, saying what to add ("Add excerpt and author before publishing.").
  - In Studio the status field is read-only for types a publishing workspace handles: the publish control moves it. That control names what a draft still needs, and keeps Queue and Publish unavailable until it is filled.
  - Publishing is a board: Drafts, Queued, Published and Failed. A card moves on by its button or by dragging it to the next column: a draft is queued, a queued entry goes back to drafts, and a failure is retried. Each card shows its type and destination, a draft shows what it still needs, and a publication shows when it went out. The pipeline snapshot lists recent drafts and publications instead of only counting them.
  - Site leads with one sentence on how the preview stands against the live site, the links to open either, and Build preview and Publish site. Build details, routes and automation follow under Technical.

## 0.2.0-alpha.795

### Minor Changes

- [#1076](https://github.com/rizom-ai/brains/pull/1076) [`fd4b85e`](https://github.com/rizom-ai/brains/commit/fd4b85e54f30fdfdfb84a8485d23c0d95dc480c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio opens on Home, and the event log moves to History.

  - Home replaces Overview. It opens on one sentence that says how much needs you, and a box that saves a note or asks Chat. Below are three bands. "Needs you" lists only what waits, each item with the verb that clears it. "Continue" brings back recent drafts and conversations, and "Recently published" lists what went out. The brain's health is one line at the bottom, linking to History.
  - Workspaces can say what needs the person. A registration's `attentionProvider` (or a declarative workspace's `attention`) returns items with a title, detail, severity and the verb that opens the page that clears them. The inbox and Administration provide theirs. A plugin that provides its own items keeps its dashboard widget out of "Needs you". Home's sidebar count is the number of items it lists.
  - History, under Brain, keeps what happened over the last week instead of the last day. Repeated saves of one entry read once, and a run of the same change reads as one line.
  - Overview's 24-hour timeline and its column of widgets are gone.

## 0.2.0-alpha.794

### Minor Changes

- [#1075](https://github.com/rizom-ai/brains/pull/1075) [`6cf28c6`](https://github.com/rizom-ai/brains/commit/6cf28c6fe5e38b4569b4ff0dc9b328cff20c0205) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio lists what a collection holds.

  - A series or a topic lists its entries when opened, and its row in the list says how many it holds ("12 posts"). A series' members are the entries in its Series group. A topic's are worked out by the topics plugin from extraction's votes, the same sources the topic distribution counts.
  - Which types are collections now comes from their registrations: a type with a member group, or one whose plugin answers the new `collectionTypesContract` and `collectionMembersContract`. The hardcoded name list is gone, so projects are no longer treated as a collection.
  - Library lists its types as one list ordered by recent use, without the Content and Collections headings.

## 0.2.0-alpha.793

### Patch Changes

- [#1074](https://github.com/rizom-ai/brains/pull/1074) [`5d5e590`](https://github.com/rizom-ai/brains/commit/5d5e5900e3b912b63fa3419c9da25b1d86529cff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The chair of a seminar reads the brain's own notes on the question before it decides who stands. It is given the public notes nearest the question, at most three, as its own background: it judges the openings and writes its follow-ups with them, and puts none of their passages to a participant as his. A seminar is held without them when the notes cannot be read.

## 0.2.0-alpha.792

### Patch Changes

- [#1073](https://github.com/rizom-ai/brains/pull/1073) [`a52afd8`](https://github.com/rizom-ai/brains/commit/a52afd851a87a7333c51dfec485d59136dbf418e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain answers another brain's Matrix bot only when that bot mentions it. Matrix marks everyone but a brain's own bot as unknown, so a peer brain's bot, `@_brain` on its own server, counted as a person: once it mentioned a brain in their shared room, that brain answered everything it said after, and two brains could keep answering each other. A brain's bot on any server is now a bot to routing, like a bot on Discord or Slack.

## 0.2.0-alpha.791

### Patch Changes

- [#1072](https://github.com/rizom-ai/brains/pull/1072) [`6307fc5`](https://github.com/rizom-ai/brains/commit/6307fc553464f6ac37d4fff71c83e68a8b926dc4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Signing in to Matrix with your brain now completes. Approving the sign-in kept the request's OIDC nonce out of the approval form, so the brain rejected its own approval with "Invalid authorization approval token". The approval form now carries the nonce, and the ID token the homeserver receives includes it.

## 0.2.0-alpha.790

### Patch Changes

- [#1071](https://github.com/rizom-ai/brains/pull/1071) [`cb6b480`](https://github.com/rizom-ai/brains/commit/cb6b48053df482998b19859cf60c0c406bbf668b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The model runtime a brain with `local:` models deploys beside it is Ollama 0.40.18 (was 0.40.11), the first release that runs Inkling 2 Mini (`local:inkling-2-mini`) on Linux. The models a brain already names keep working on it.

## 0.2.0-alpha.789

### Minor Changes

- [#1070](https://github.com/rizom-ai/brains/pull/1070) [`a5be1aa`](https://github.com/rizom-ai/brains/commit/a5be1aa11f9f800c98551ee091ac3ef6fb397158) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A post joins a series through the Series group.

  - A post holds `series`, a list of one series name, in place of `seriesName` and `seriesIndex`. Content with the old fields must be converted: `seriesName: X` becomes `series: [X]`, and `seriesIndex` is removed. The old fields are no longer read.
  - A post's place in its series is worked out, not stored: published posts in order of publication, then drafts in the order they were made. The series page, "Part X of N", the blog lists and the Bluesky record all use this order.
  - A collection type can bring its own group with `memberGroup`. The series type brings Series, offered over the types that declare `series` as a list of names, so Studio lists each series with its member count, and choosing a post's series is the same as choosing any group.
  - A type's `list` view can read other entries, so a listed post knows its place in its series.

## 0.2.0-alpha.788

### Patch Changes

- [#1068](https://github.com/rizom-ai/brains/pull/1068) [`18e53a6`](https://github.com/rizom-ai/brains/commit/18e53a639047a5ebdbabdc9874c79e9743ba3ff3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A seminar has its pages. `seminar:seminar-list` lists the seminars a brain has held, newest first, each with its question, the day, who stood and who answered him, and the first sentence of where they meet. `seminar:seminar-detail` sets one seminar to be read top to bottom: the openings side by side, the chair's turn, the challenges, the rejoinder and the closing, with every source a turn returned linked where its text names it. `plugins.seminar.peers` names the brain's peers and orders them, as its pages show them and as the chair writes of them. `seminar:ask` is the Ask page of such a brain: the guest box while asking is open, and whom a question reaches.

## 0.2.0-alpha.787

### Patch Changes

- [#1067](https://github.com/rizom-ai/brains/pull/1067) [`9ce3ffd`](https://github.com/rizom-ai/brains/commit/9ce3ffd923fb508b04866baeec08a6fb3bff16b9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Two brains that trust each other now share rooms in both directions, whichever grants trust first. Trusting a peer also joins the room the peer keeps for this brain, so an invite that arrived before this brain's grant, and was left pending, is taken up.

## 0.2.0-alpha.786

### Minor Changes

- [#1066](https://github.com/rizom-ai/brains/pull/1066) [`d7c683c`](https://github.com/rizom-ai/brains/commit/d7c683c94c2b1dce52ff205736602f34ce94e043) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's navigation is one sidebar with five sections: Home, Library, Publish, Chat and Brain.

  - A Studio workspace names its section with `section` (`home`, `library`, `publish`, `chat` or `brain`). It is Brain when none is named, and an unknown section is refused, so plugins place their pages without adding sections:
    - Inbox and Board are in Home.
    - Publishing, Site and Traffic are in Publish.
    - Guest chat is in Chat, listed under it beside Chat itself.
    - LinkedIn import is in Library.
    - Content sync and Administration are in Brain.
  - The section you are in lists its destinations under its heading. Library, Publish and Brain open in place to browse without leaving the page; Home and Chat open their pages. The ordinals and the second column are gone, and Administration is no longer a special case.
  - Library lists the types that hold something, the ones opened most recently first. Empty types are under All types.

## 0.2.0-alpha.785

### Minor Changes

- [#1065](https://github.com/rizom-ai/brains/pull/1065) [`cb60a08`](https://github.com/rizom-ai/brains/commit/cb60a08f9fce15bc93c936eec65a5b34fd5f979a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's lists say more about each entry:

  - A row states its entry's own status (Draft, Queued, Published) and its meaningful date. That is the day it was published, or when it was last edited ("Edited 2 days ago"), not the import time.
  - A row shows its entry's excerpt and, for types with covers, a cover thumbnail. Thumbnails are served at 160px, so a page of rows never loads full images.
  - A Compact toggle lists one line per entry. The choice is kept in this browser.
  - Prompts, Skills and Agents use the same row as the Library.
  - A schema names the fields a row shows with `.meta({ studioColumn: "date" | "excerpt" })`. Covers come from the adapter's cover support, read through the new `hasCoverImage` entity shape.
  - The Library has an Images page. It is a grid of the brain's images, each marked when it has no alt text. Opening one shows its title and alt text to edit, and the entries that use it. Images can be uploaded there.
  - A note whose body starts with `# Untitled` is named by the prose under it.

## 0.2.0-alpha.784

### Minor Changes

- [#1064](https://github.com/rizom-ai/brains/pull/1064) [`428d4ca`](https://github.com/rizom-ai/brains/commit/428d4caa4a9162dc49f48d462a9581b3d85f3e50) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's editor is built around writing:

  - An open entry folds the navigation to its rail, and Properties sit beside the document as an inspector. Ctrl/⌘+\ puts them away for that type, and ? lists the editor's shortcuts.
  - A document's title is its heading, edited in place. A new entry's file is named after its title, shown as "Saves as …" with a Change link.
  - Entries open in Source, which reads like the document: the reading face, headings at their size, and only code in monospace. Phones open an entry on its writing.
  - Unsaved edits are kept in this browser for a week, for each person and entry, and are offered back after a reload. Saving, Discard and signing out clear them, and fields that hold credentials are never kept.
  - The footer is one line. Delete and sync details are in the ••• menu.
  - A new entry says what it still needs: an empty required field is named as required, and the file name shows only its own issues.
  - Ctrl/⌘+S saves wherever focus is while an entry is open.

## 0.2.0-alpha.783

### Patch Changes

- [#1063](https://github.com/rizom-ai/brains/pull/1063) [`375b33c`](https://github.com/rizom-ai/brains/commit/375b33c14e11cbef1e3caef02fced51f2fd6039b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Permission to publish is no longer permission to edit. A write that moves a record into one of its publish statuses, or writes a record already in one, needed only the `publish` action, so it could change the record's body or other fields on a type whose `update` was refused. Such a write now needs `update` as well when it changes anything besides the status, on every path: `system_update`, a Studio save, a save on the drive, a conflict resolution and a generation over a published destination. A type nobody may update is published as it stands.

## 0.2.0-alpha.782

### Patch Changes

- [#1062](https://github.com/rizom-ai/brains/pull/1062) [`72ad2b1`](https://github.com/rizom-ai/brains/commit/72ad2b10b10d2ea5f2067f988ef5b5f75c4082aa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can ask all its approved peers. With `askAllApproved: true` under `plugins.agents`, `network_ask` asks every approved peer whatever its skills, the nearest first and three at most, and its description tells the model so; without it a question still goes to the peers whose skills fit it. A book brain answers in the language a question is asked in, or the one it asks for: a question that quotes another language, or names works in it, is not asked in that language.

## 0.2.0-alpha.781

### Patch Changes

- [#1060](https://github.com/rizom-ai/brains/pull/1060) [`6a9fe95`](https://github.com/rizom-ai/brains/commit/6a9fe9533aa608c32c586f3eb10d27fc532f58b9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A background job can ask another brain. The worker process runs no interfaces, so a job that asked a peer through an A2A contract was told the brain could not reach other brains: a seminar's turns, and the daily refresh of what peers share with this brain. A first-party interface can now declare the contracts it answers for the brain's own packages (`withAnswers`), which the worker registers alone, as it registers an interface's channels; A2A answers its ask, turn and shared-entity contracts that way.

- [#1060](https://github.com/rizom-ai/brains/pull/1060) [`b1b08de`](https://github.com/rizom-ai/brains/commit/b1b08de76f5779cbb32b6f0d0e5e5f20a798f7ab) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can hold a seminar: with the `seminar` capability added, the owner's `seminar_hold` tool puts one question to every approved peer at once, the chair (the brain itself) reads their openings and decides whose stands, the others are asked to answer him from a work of their own, he answers them, and the chair closes with where they meet. Every peer's turn is kept verbatim, with the sources it returned, and every follow-up as the chair wrote it, as a draft `seminar`. Nobody edits a seminar: the owner reads it, redoes a draft from the chair's turn or from the closing (`seminar_hold` with `seminar` and `from`), and publishes it. A peer that does not answer is recorded with the reason. `plugins.seminar.guidance` tells the chair what it should know of its peers, such as the works a peer's brain does not hold. A site reads seminars through the `seminar:entities` data source. Turns reach peers through a new A2A turn contract, which sends the message as written, carries up to 32,000 characters and has its own budget, `turnTimeoutMs` (90 seconds by default).

## 0.2.0-alpha.780

### Patch Changes

- [#1061](https://github.com/rizom-ai/brains/pull/1061) [`f9aae55`](https://github.com/rizom-ai/brains/commit/f9aae553b12c1de03839ef758e1321cf6b86c5cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A fleet cohort can name the `matrix` bundle. The canonical bundle ids now live in one list in `@brains/contracts`, which the brain's model is pinned to by a test and the fleet's cohort schema reads, so a new bundle is named in one place. `brains-ops init` scaffolds `deploy/scripts/reload-homeserver.ts`.

## 0.2.0-alpha.779

No changes in this release.

## 0.2.0-alpha.778

### Patch Changes

- [#1057](https://github.com/rizom-ai/brains/pull/1057) [`04e551f`](https://github.com/rizom-ai/brains/commit/04e551ff5ecff57754f8aba1dccd26df56db55d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio fixes from the UX review:

  - Library rows, group members and navigation destinations are links, so they open in a new tab, middle-click and copy like any other link; a plain click still navigates in place.
  - The browser tab names the open page, such as "Event Sourcing for Sustainability Metrics — Posts — Alex Chen", instead of "Content Studio" everywhere.
  - Studio follows the system color scheme until a climate is chosen. The Dashboard and the guest Ask page keep their own.
  - Overview's activity survives a restart and names entries by their title. Topics now name themselves by their header's title everywhere, including ⌘K.
  - A note body's leftover frontmatter previews as YAML instead of a large heading.
  - An unfiltered empty Inbox no longer blames its filters, the first Groupings visit no longer asks for types, and the save state and why it cannot save no longer run together.

## 0.2.0-alpha.777

### Patch Changes

- [#1055](https://github.com/rizom-ai/brains/pull/1055) [`0a8b563`](https://github.com/rizom-ai/brains/commit/0a8b5632c175ac618101aed5ae9fa727a6408743) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain provisions its own Matrix homeserver: nobody sets a Matrix secret. `matrix-server` writes the homeserver's configuration and secrets into the directory it shares with the homeserver (`MATRIX_DATA_DIR`), keeps them across restarts, and answers the bot's credentials over `matrix:bot-credentials`, which the chat interface asks for when its config names no password. Chat keeps trying to start until the bot can log in, so a homeserver that comes up after the brain is picked up without a restart. A deploy whose brain.yaml includes the `matrix` bundle runs Tuwunel as a Kamal accessory on `/opt/brain-matrix`, restarts it when the brain writes it a new configuration, and takes an online backup of it before each deploy. The homeserver now listens on port 6167; `MATRIX_REGISTRATION_TOKEN` and `MATRIX_OIDC_CLIENT_SECRET` are gone.

## 0.2.0-alpha.776

### Patch Changes

- [#1053](https://github.com/rizom-ai/brains/pull/1053) [`fab1f73`](https://github.com/rizom-ai/brains/commit/fab1f73985b8fc7f63f332f252d233b20c5f4be5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can talk on Matrix. The chat interface gains a `matrix` platform on Beeper's Chat SDK adapter, configured by `MATRIX_BASE_URL`, `MATRIX_USER_ID` and `MATRIX_PASSWORD`; it answers direct messages, posts approvals as text, and delivers invitations and notifications to a Matrix user by DM. The new `matrix` bundle adds the `matrix-server` plugin, which fronts a Tuwunel homeserver at the brain's own domain: it forwards `/_matrix`, serves the Matrix well-known documents, registers the brain's bot, and lets people sign in to the homeserver with their brain account, which records their Matrix id as theirs. Each peer brain trusted at `trusted` gets a room open only to the two servers, and the bot joins a room only when a trusted peer's bot invites it. A provisioned OAuth client can declare the identity its sign-ins prove, a notification recipient can be a Matrix user, and `a2a:peer-trust-changed` is broadcast when a peer's trust changes.

## 0.2.0-alpha.775

### Patch Changes

- [#1051](https://github.com/rizom-ai/brains/pull/1051) [`8158b6a`](https://github.com/rizom-ai/brains/commit/8158b6a3d2153258161cc3781a5fe31de74e94a2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain is an OpenID Connect provider. A sign-in that asks for `openid` gets a signed ID token, carrying the authorization request's `nonce` and, with `profile`, the person's name and `preferred_username`. `/userinfo` returns the same claims for an `openid` access token, and `/.well-known/openid-configuration` describes the provider. A person's `preferred_username` is derived from their display name on first use and never changes afterward. A plugin can register a confidential OAuth client under an id and secret it chooses with `provisionOAuthClient`, and such a client is never pruned.

## 0.2.0-alpha.774

### Patch Changes

- [#1052](https://github.com/rizom-ai/brains/pull/1052) [`5f4f490`](https://github.com/rizom-ai/brains/commit/5f4f4906df85ca3a208b3b20f820cb23dbe6679d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain serves and lists only content types to a trusted peer over the entity-sharing extension. Its own system records, such as sync conflicts and grouping definitions, are stored as shared by default and were offered too; they are now answered with the same `404` as any other miss.

## 0.2.0-alpha.773

### Patch Changes

- [#1050](https://github.com/rizom-ai/brains/pull/1050) [`eacc803`](https://github.com/rizom-ai/brains/commit/eacc803d541ffa9f20c74278176c20abc85b6778) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book's ATProto record carries its author, year, kind, edition, license, attribution and source, read from the book file's header, and leaves out what the header does not state. A projection's `buildRecord` can ask for the entity's stored document with `storedDocument()`, for a type whose file states more than its metadata indexes.

## 0.2.0-alpha.772

### Patch Changes

- [#1048](https://github.com/rizom-ai/brains/pull/1048) [`08e8ee5`](https://github.com/rizom-ai/brains/commit/08e8ee536d674ee23a1abb5fd0d0a8205a12a3d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Whether a brain may contact a peer is decided by runtime state, not by the peer's entry in the content repo. An agent's `status` shows the approval and no longer grants it: an entry edited to `approved` without one is put back to `discovered`, and the A2A client refuses the peer. Peers approved before this release keep their approval.

  `agent_set_trust_level` becomes `agent_set_standing`, the one tool for a peer's standing in both directions: `contact` approves, restores or archives a peer, and `level` grants or revokes inbound trust as before. Approving or archiving through `system_update` no longer has any effect. Connecting a new peer and the Inbox's connect action record the approval the same way.

  A brain serves the entities its owner marked `shared` to a peer it trusts, over a declared A2A extension (`https://rizom.ai/ext/entity-sharing/v1`): a signed `message/send` names one entity by type and id, and is answered before any model sees it. Every miss is the same `404`. An admin reads one with the new `agent_shared_entities` tool, whose `show` returns the entity's text and stores nothing.

- [#1048](https://github.com/rizom-ai/brains/pull/1048) [`74901a1`](https://github.com/rizom-ai/brains/commit/74901a1e43935e5e64ecaab090c0824689bf0631) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can keep a read-only copy of an entity a peer shares with it. `agent_shared_entities` gains `list`, which names what a peer shares with this brain, `take`, which saves the copy after confirmation, and `drop`, which removes it. A copy is stored as its own `shared-copy` type, apart from the brain's own entities, and only when the document fits the brain's own schema for its type. It is readable by the brain's trusted users and never by the public, cannot be edited, is kept out of the content repo, and is never served onward.

  The owner signs what it serves: the document's hash with its type, id and the time, using its A2A key. The asking brain refuses an answer whose hash or signature does not check out against the peer it asked, and keeps the signature with the copy.

  A daily check keeps copies current. When the owner stops sharing an entity, its copy's text is erased and a stub stays with the title, the source and the signed hash; an unreachable owner changes nothing. Archiving a peer with `agent_set_standing` erases the copies taken from it, and its confirmation says how many.

## 0.2.0-alpha.771

No changes in this release.

## 0.2.0-alpha.770

### Patch Changes

- [#1044](https://github.com/rizom-ai/brains/pull/1044) [`d0330b2`](https://github.com/rizom-ai/brains/commit/d0330b229ba3f9ca20c81a538d67d0e05550d741) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can point to what another brain publishes. A `reference` is created from the address of an entity on its author's brain: the capture finds the author's AT Protocol repo, reads the record for that address, takes the byline from the author's brain card, and writes a draft holding the display fields and where the entity lives. The record's body is never stored. Publishing the draft is the choice to feature it.

  Every day each reference is checked against its record. A changed record updates the entry's fields and byline in place; a record that is gone marks the entry withdrawn and asks for one site rebuild; a record that returns makes it active again. A failure to reach the author changes nothing. A request a PDS refuses now fails with its status and error code (`AtprotoRequestError`).

  A site shows the selection with the `references:list` section on the `references:entities` data source: each entry's series, author and date, its title and the author's own summary, linking to the entity on its author's site, newest first. A production build shows only published entries whose source is active; a preview also shows drafts; a withdrawn entry appears in neither.

  A reference can point to a post, a deck, a project or a series. A post shows its series as its kicker; the others show what they are.

  References are part of the `federation` bundle, which now covers both directions: a brain publishes itself and points to what other brains publish. The lexicon registry (`atproto-registry`) leaves the bundle; the brain that is the lexicon authority adds it with `add: [atproto-registry]`.

  A reference is stored as a YAML file. An author's entries are also withdrawn when their PDS or the PLC directory reports the account itself deleted, deactivated, taken down or suspended; a timeout or a server error still changes nothing.

  A reference links to the piece on its author's own brain, wherever it first appeared. A post record now carries `pageUrl`, its page on the author's brain, beside `canonicalUrl`; a curator can give either address.

  Links, notes, topics and social posts that have a page on their author's site can be referenced too.

- [#1049](https://github.com/rizom-ai/brains/pull/1049) [`44443b5`](https://github.com/rizom-ai/brains/commit/44443b5db6b0953a7fa73c71427a9b4c8d5db19e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site build prepares the images a site package's own copy names as `![alt](entity://image/<id>)`, not only those in copy the brain has saved, so a page shows its photos before the brain saves copy of its own.

## 0.2.0-alpha.769

### Patch Changes

- [#1028](https://github.com/rizom-ai/brains/pull/1028) [`f388015`](https://github.com/rizom-ai/brains/commit/f3880158840d002dfd99e8f776302f36b63b2a76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain mounted as a drive and opened as an Obsidian vault keeps the vault's settings. Obsidian's `.obsidian` folder was a temporary item like any other hidden folder, gone ten minutes after its last use and on every restart, so the vault forgot its open tabs, settings and plugins. It is now stored per person with the brain's runtime state, 32 MiB at most, and is there after a restart and from that person's other devices. Other hidden folders stay temporary.

  Renaming a note's file on the drive renames the note. The brain had no rename: a file name was an id fixed at creation, and the drive refused the request, which left a mount showing a name the brain did not have. A note is now renamed in one step that keeps its text, metadata, visibility, creation date and embedding, announced as `entity:renamed` rather than as a delete and a create. Its file in `brain-data/` moves with it. Other types keep their names.

- [#1028](https://github.com/rizom-ai/brains/pull/1028) [`ef6d11f`](https://github.com/rizom-ai/brains/commit/ef6d11f90a9949768cc2409e13460f41844e75fd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The `obsidian-vault` capability is retired: the Rizom Brain plugin for Obsidian writes the templates, fileClasses and bases into the vault itself, from a description of the brain's types the drive gives sync clients (`.brain/vault-shapes.json`). A brain no longer writes `_obsidian/` into `brain-data/`; files already there are left as they are. A `brain.yaml` that still adds `obsidian-vault` boots with a warning that the name is ignored, and `brain config migrate` no longer adds it.

## 0.2.0-alpha.768

### Patch Changes

- [#1034](https://github.com/rizom-ai/brains/pull/1034) [`98f0936`](https://github.com/rizom-ai/brains/commit/98f09367bb8e36c147e4c38e93d40febb77c9a56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Renaming a note through `system_update` reaches its file. A note's title set through fields changed the database only: the note's file states a title only when one was stated, so the file kept none, and the next import from git took the title from the body's heading again. A field update of a declared type read as its body is now applied to the file as the type stores it and read back, so a title set this way is stated and written.

- [#1035](https://github.com/rizom-ai/brains/pull/1035) [`e86beb0`](https://github.com/rizom-ai/brains/commit/e86beb0438fe8a7b83ed9a6c302b2339afe41f23) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refining notes no longer leaves links pointing nowhere. A refined note removes the notes it was written from, and a `[[note-id]]` link to one of them in another entry kept pointing at a note that was gone. Links to a removed source, bare, with a label or to a heading, now point at the refined note, in every entry its requester may see and update.

## 0.2.0-alpha.767

### Patch Changes

- [#1033](https://github.com/rizom-ai/brains/pull/1033) [`5a03041`](https://github.com/rizom-ai/brains/commit/5a030418a1eb6ada2ab5a846b097515db840f6c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Editing a refined note's text works. Every edit or replacement of a refined note was refused on approval with "expected string, received undefined" for its title and summary: the update decoded the note's body on its own, which states neither. A declared type's body is now decoded as the file it is stored as, under its stored metadata, so an edit keeps the title and summary and a replacement that states its own frontmatter takes what it states.

## 0.2.0-alpha.766

### Patch Changes

- [#1032](https://github.com/rizom-ai/brains/pull/1032) [`62f4751`](https://github.com/rizom-ai/brains/commit/62f47515e195050c90afcdb4cf71e66153685a8e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A generation that links into a list the target's metadata declares as plain text writes the id itself, so a type with a flat header takes list links without a codec of its own. A list of objects takes `{ id }` entries as before.

- [`c763868`](https://github.com/rizom-ai/brains/commit/c763868c9d3f717890ee963f93e23fdeeb025811) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restating the sections' saved copy at start reads each copy as stored, so a section's image stays its `entity://image/<id>` reference. The restate read through the resolving lookup, which inlines every image as a data URL, and wrote those bytes back over the reference: a site's photo fields then held no image the build writes, and the photos went missing from the page.

## 0.2.0-alpha.765

### Patch Changes

- [#1029](https://github.com/rizom-ai/brains/pull/1029) [`5548f30`](https://github.com/rizom-ai/brains/commit/5548f30f7fe7418f6c5e71a49a200cc53e67181d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The stored format is frozen. A markdown type whose header nests (an object, a record, a list of objects) is refused when it registers, and a codec that writes such a header is refused at the write; a YAML type's file may nest. The authoring guide states the format and the rule for changing a field, and the old forms' decoders are listed for removal in 0.3.0.

- [#1027](https://github.com/rizom-ai/brains/pull/1027) [`83024c8`](https://github.com/rizom-ai/brains/commit/83024c8518c6d000dcd41c8d7c61f66571ec7579) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain can no longer write the old stored form: every moved type has one encoder, the new form, and a store has no setting that selects another. A file in the old form still reads, is stored in the new form on import, and a row stored in it is brought to the new form by the quiet rewrite on start. The rewrite no longer reports rows it deferred, since none wait for a later release.

## 0.2.0-alpha.764

### Patch Changes

- [#1026](https://github.com/rizom-ai/brains/pull/1026) [`79a4e97`](https://github.com/rizom-ai/brains/commit/79a4e97ca2822d9f60c30f4a6f5c9925d6a7fe89) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site's section templates write the compact layout, and at start the site builder brings every section's saved copy to it quietly, exported in one commit. A copy in the older sectioned layout still reads as before, a heading its section does not name ignored; one with such a heading is left as written and reported rather than written without it. A site whose own bundle carries an older formatter is left as it is.

## 0.2.0-alpha.763

### Patch Changes

- [#1025](https://github.com/rizom-ai/brains/pull/1025) [`26a0981`](https://github.com/rizom-ai/brains/commit/26a0981634f5e529a0c88f69cdd818d3358cf549) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A section whose data source fails is logged as a warning, naming the template and the error. It was logged at debug level only, so a page section that rendered empty (as yeehaa.io's homepage did) left nothing in the log.

- [#1024](https://github.com/rizom-ai/brains/pull/1024) [`f012627`](https://github.com/rizom-ai/brains/commit/f0126274115dbfd67d50dd825eaad26cd2b4949a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A semantic projection of the whole corpus, as the homepage atlas draws it, reads only the entity types the brain loads. Rows of a type the brain no longer loads, which keep their embeddings, were projected into the atlas and logged as unparsable on every site build.

## 0.2.0-alpha.762

### Patch Changes

- [#1022](https://github.com/rizom-ai/brains/pull/1022) [`0ce3214`](https://github.com/rizom-ai/brains/commit/0ce3214566b2566aea055872d1863f7dbb02b09d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A delete job of a durable sync that finds the record still held by another of its files, such as a `.md` moved to its `.yaml`, imports that file within the sync's own batch. It opened a second batch the sync's refused ("cannot join active batch"), and the job failed.

- [#1023](https://github.com/rizom-ai/brains/pull/1023) [`e616ff9`](https://github.com/rizom-ai/brains/commit/e616ff9d937cdfee64e3d7476e64745f08ce40b6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A FAQ whose body does not read is left out of the FAQ section and the homepage's FAQs instead of failing them. On yeehaa.io one such FAQ left the homepage empty.

## 0.2.0-alpha.761

### Patch Changes

- [#1020](https://github.com/rizom-ai/brains/pull/1020) [`2b828bc`](https://github.com/rizom-ai/brains/commit/2b828bc9a6b9c3678216eaff3aca6fd87e88bf29) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A FAQ answer whose steps are a numbered list of bold labels (`1. **Align:** …`) reads back from the compact layout as its text. It was taken for field lines and refused, so the FAQ could not be read or exported after the stored-form rewrite.

- [#1021](https://github.com/rizom-ai/brains/pull/1021) [`250effc`](https://github.com/rizom-ai/brains/commit/250effca88a1ebb452e7ec79e911ff0b720658e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The rewrite on start no longer redoes work derived from a row's meaning. A restated row keeps its topic votes and failure counts under its new content hash, so topic extraction does not read it again or replace topics. A FAQ's fresh embedding from the rewrite no longer folds it into a near-duplicate. The shell announces the restated rows on `system:entities:restated` before startup content settles, and embedding-ready events carry `restated: true` for them.

## 0.2.0-alpha.760

### Patch Changes

- [#1019](https://github.com/rizom-ai/brains/pull/1019) [`faab79f`](https://github.com/rizom-ai/brains/commit/faab79f17c90479aab9c3b4251c375129960da87) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every type whose file layout moved now writes its next stored form, and the rewrite on start brings every stored record to it quietly, exported in one commit. Links, mail items and action items state their source as flat keys; social posts their documents as ids; decisions, summaries and action items their time range as two dates and their people as actor refs, each person whole in a closing People section; FAQs and series use the compact body layout; the SWOT, quiz results, skills, the brain character, Ask copy, guides, the style guide, site info and the anchor profile state their structured copy in the body; and the grouping definitions, traffic snapshots and forms are YAML files, the old `.md` file removed once the `.yaml` holds the same record. Studio and the Obsidian vault are shown each type's new header. A brain on the previous release reads every one of these files.

## 0.2.0-alpha.759

### Patch Changes

- [#1018](https://github.com/rizom-ai/brains/pull/1018) [`357eb44`](https://github.com/rizom-ai/brains/commit/357eb4444ee727385cded86dda1cc114472c194e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A type can store its records as YAML files. The grouping definitions, traffic snapshots and forms do so in the next stored form: their files become `<type>/<id>.yaml`, the header each holds today, with a form's introduction as its `intro` key and a traffic snapshot's rendered table no longer stored. This release still writes `.md` and reads either file, so a brain moves to YAML files quietly on the release that writes them. Directory sync finds a `.yaml` file only under a YAML type's folder and keeps one file per record; the WebDAV drive serves and takes the file the store writes; the Obsidian vault leaves YAML types to Studio.

## 0.2.0-alpha.758

### Patch Changes

- [#1017](https://github.com/rizom-ai/brains/pull/1017) [`3cde985`](https://github.com/rizom-ai/brains/commit/3cde9853451ec43d001b374867d069ae9e9fbf5a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every type whose file layout moves in the next stored form now reads both forms and still writes the current one: links, mail items and action items with flat source keys; social posts with document ids; decisions, summaries and action items with their time range as two dates and their people as actor refs, each person whole in a People section; FAQs and series in the compact body layout; and the SWOT, quiz results, skills, the brain character, Ask copy, guides, the style guide and the anchor profile with their structured copy in the body. A brain on this release reads a file written by the next one, so the switch to the next form is a quiet rewrite on start. The structured content formatter heads a titled list item by its title and derives a body's mappings from its schema.

## 0.2.0-alpha.757

### Patch Changes

- [#1016](https://github.com/rizom-ai/brains/pull/1016) [`9c00960`](https://github.com/rizom-ai/brains/commit/9c00960e404c615886617ce11a186c0b50439d69) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Readers take a record's fields from its metadata, which keeps one shape whatever form its file is in, and its body from its content without any header; only a record with no metadata at all is read from its header. The style guide, ask-content, site info, publishing (covers, attachments, sources), social posts, posts, decks, FAQs and playbooks read this way, so a later change to how a type lays out its file does not reach them. A book reads its own documents, and the topics it shows, as stored.

## 0.2.0-alpha.756

### Patch Changes

- [#1015](https://github.com/rizom-ai/brains/pull/1015) [`1107d91`](https://github.com/rizom-ai/brains/commit/1107d917aa2b771063623ccb6edabb21001c72d7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every text type is held to one stored form by a contract test that runs each one through import, write-back, re-spacing, reordering and unknown keys against a golden file. A type whose header is strict (contact requests, quiz results, mail items, forms) refuses a file with a key it does not name instead of storing it without that key. The `writesInDocumentOrder` marker is gone: every type keeps the key order of the document it replaces. Codecs no longer trim their own body; the serializer frames every write, so a body that opens with an indented line keeps its indentation.

## 0.2.0-alpha.755

### Patch Changes

- [#1014](https://github.com/rizom-ai/brains/pull/1014) [`d3c1582`](https://github.com/rizom-ai/brains/commit/d3c158253cce4346b1bb95e17083d2a47e30e725) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every stored entity is framed one way, whatever wrote it: its header, the body directly under it, and one newline at the end. A file import, a tool update, a projection and a visibility change now store the same bytes for the same record. A write keeps the key order of the document it replaces, writes no schema default its author did not state (the site-info record no longer gains `represents: anchor`), keeps a stated `created` or `updated` that is a real date, and keeps an unknown key, nested one level included, so a site-info `cta.subtitle` is no longer deleted. An imported file that holds a key its type does not name is imported and logged as a warning.

  Stored rows are brought to this framing quietly on every start, once startup content settles: only their content changes, `updated` stays, no derived work is queued and the embedding is kept, and the file is exported once. An unchanged file whose row was stored in an earlier framing is not re-imported. A row whose stored form differs beyond its framing is left as it is and counted, for a later release.

  The site-info type reads its file in either the current form or the flat form a later release will write, where the call to action is `ctaHeading`, `ctaButtonText` and `ctaButtonLink` in the header and the call-to-action subtitle, the section blurbs and the translations are sections of the body. It still writes the current form. The call to action's `subtitle` is a site-info field, so the personal homepage shows it.

## 0.2.0-alpha.754

### Patch Changes

- [#1013](https://github.com/rizom-ai/brains/pull/1013) [`863ea85`](https://github.com/rizom-ai/brains/commit/863ea85cae905968cb05adc5a2907bf9f4c1c887) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A save through the WebDAV drive that is kept as a conflict, or stored in another form than it was sent, no longer sends rclone into an endless retry loop. rclone reads a file's size back after every upload and took any other size as a corrupted upload, deleting the file and uploading it again for as long as the drive was mounted. For ten minutes after such a save, the app password that sent it now reads that file as it was sent; every other app password, Studio and the brain have the stored version, and nothing more is stored. The hold ends early once the entity changes again or its conflict is applied or dismissed, and a save made from the held text is kept as another conflict, never written over the newer version.

## 0.2.0-alpha.753

### Patch Changes

- [#1012](https://github.com/rizom-ai/brains/pull/1012) [`39ea3a5`](https://github.com/rizom-ai/brains/commit/39ea3a528bbfc83e4f26010c4a1bb2ea2b8ee26e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The WebDAV drive is on by default. `webdav` is now a member of the `web` bundle, so every brain that serves HTTP can be mounted as a network drive on `/dav`, signed in with an app password from Studio under Account → Drive; `add: [webdav]` is no longer needed and `remove: [webdav]` turns the drive off. A brain without `web` (the headless recipe) has no drive, as it has no HTTP listener and no app passwords. App passwords stay as they were: read-only unless saving is allowed when one is created, valid for the drive only, expiring after a year, and refused over plain HTTP except on localhost.

## 0.2.0-alpha.752

### Patch Changes

- [#1011](https://github.com/rizom-ai/brains/pull/1011) [`7457410`](https://github.com/rizom-ai/brains/commit/74574108ba311951d1545c1cde1857c7830587f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asked to keep, save, or import several attached files without naming one, the agent keeps all of them in one system_create call with source.kind uploads, instead of sometimes saving only one of them.

## 0.2.0-alpha.751

### Patch Changes

- [#1010](https://github.com/rizom-ai/brains/pull/1010) [`d418e07`](https://github.com/rizom-ai/brains/commit/d418e07980b6e04278135d66bb0d9538bd0839bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - system_status no longer names the dashboard as an example surface, and tells the agent to report only the paths it lists. Asked for a surface the status does not list, the agent says its path was not reported instead of guessing one, such as a dashboard path a brain does not serve.

## 0.2.0-alpha.750

### Patch Changes

- [#1009](https://github.com/rizom-ai/brains/pull/1009) [`9ab415d`](https://github.com/rizom-ai/brains/commit/9ab415d6281ec94491c30b645651738084eb55a7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent's tool choice holds on requests it used to settle by chance:

  - An uploaded file the user asks to turn into a note is always extracted with system_create on the upload, transform extract-markdown, never generated from, however little text it holds; the document instructions say the same for uploaded PDFs.
  - An upload saved without a title the user named takes the first heading of the file as its title, instead of a title guessed from its filename.
  - A Trusted caller asked to delete refuses directly, without reading or searching for the target.
  - A typed search that already returned the type's entities is not repeated with a lower minScore any more than with added words.
  - A field the user did not state, such as the section of a doc, is left out for the tool to ask about, instead of filled in with a guess.
  - directory_sync syncs only when the user asks to sync, refresh, pull, or back up the content directory, so saving an attached file never starts a sync; its status says when git is not configured.

## 0.2.0-alpha.749

### Patch Changes

- [#1008](https://github.com/rizom-ai/brains/pull/1008) [`6ed13ac`](https://github.com/rizom-ai/brains/commit/6ed13ace6fe8be450d2a6cbf348a0199af5223e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A local model whose tool call is cut off by the thinking limit is now asked again without the limit. Before, a long call, such as an edit that restates a whole note, failed three times and the request ended in an error.

## 0.2.0-alpha.748

### Patch Changes

- [#1007](https://github.com/rizom-ai/brains/pull/1007) [`1769bfb`](https://github.com/rizom-ai/brains/commit/1769bfbdf261b5e966d9dd831a81ae8b691fe686) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent's entity-type list leaves out a type that no system tool can write or find, such as conflicts and traffic snapshots, which their own Inbox or analytics tools handle. A conflict's description no longer says only an admin resolves it: whoever made the edit settles it from the editor, and an admin settles any conflict from the Inbox.

## 0.2.0-alpha.747

### Patch Changes

- [#1006](https://github.com/rizom-ai/brains/pull/1006) [`1cbd3be`](https://github.com/rizom-ai/brains/commit/1cbd3be9bcbdf5500812230dc9b8baac62d9bc6f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Generated alt text longer than 125 characters is cut at its last clause, and never ends on a word that leaves it hanging ("…crowded industrial towns, and"). At start-up the brain trims alt text an earlier release cut that way. Writes the alt-text service makes are no longer taken for the owner's edits.

- [#1003](https://github.com/rizom-ai/brains/pull/1003) [`2aaa9d1`](https://github.com/rizom-ai/brains/commit/2aaa9d14fb6facf57d4767663729d8e983428f9a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A file in `brain-data/` edited while its entry also changed in the brain no longer loses silently, and no longer overwrites the newer entry. Directory sync now records the version a file and its entry last agreed on. An edited file over an unchanged entry imports as before; when both changed, the entry stays, the file's text is kept as a conflict in the Inbox, and the file is rewritten with the brain's version. From the Inbox the losing version can be applied over the current one or dismissed, with a diff between the two. A file that was removed while its entry changed deletes nothing and is written back. The new `conflict` entity type is part of the core bundle; it is never public, stays out of search, and cannot be written from Studio, chat or MCP. Directory sync refuses to start in a brain without it.

  A git pull no longer lets the remote overwrite what the brain changed. Changes to different parts of a file merge; where both changed the same lines the brain's version stays and the remote's is kept as a conflict in the Inbox. A file the remote deleted while the brain changed it is kept. A checkout that shares no history with its remote still takes the remote's version.

  A drive save that names no version (rclone, Finder, Explorer) is now based on the version that mount last read or saved. Over a newer version it is kept as a conflict and answered as saved, so the client does not retry it and the newer version is not overwritten; a delete over a newer version is refused with 409. Saves that name their version with `If-Match` still get 412. The drive refuses to start in a brain without the `conflict` type.

  A Studio save over a version that changed since the editor opened it is kept as a conflict in the Inbox before it is refused, so closing the tab no longer loses it. The save and its version check are now one write, and a save that names no version is refused. A save that changes nothing stays a save.

  Background work no longer overwrites an edit made while it was running. Recording a completed or failed publish, setting a stock photo as cover, numbering mail in a thread, refreshing or archiving a discovered agent and merging directory introducers now write only over the version they read, and make their change again on the current version when it moved on. A topic merge synthesized from a version that changed since is dropped and reviewed again on a later run.

  An image file in `brain-data/` or an image saved through the drive never replaces a newer image the brain holds: the file is put back as the brain's image, and the drive refuses the save.

  From the editor's comparison, the person whose save was refused can settle it there: save their kept version over the latest, or take the latest, which removes the conflict from the Inbox. An editor can resolve only a conflict that holds their own save; an admin can resolve any.

## 0.2.0-alpha.746

### Patch Changes

- [#1005](https://github.com/rizom-ai/brains/pull/1005) [`afa1359`](https://github.com/rizom-ai/brains/commit/afa1359bf77ddfebc6c227e72bc6a0a5eb3dddf0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A note saved with a title now keeps that title. Before, the brain asked to create "Small teams" and then titled the note with the first line of its text, because the title never reached a type whose frontmatter has one.

## 0.2.0-alpha.745

### Patch Changes

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`f0bee6f`](https://github.com/rizom-ai/brains/commit/f0bee6f03f08ef0be00b1cd9eacfbf5393c3fb40) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Cover images on brain sites say what they show. Posts, projects, social posts, series and the personal homepage render a cover with the image's own alt text once the brain's vision model or its owner has written one, carried as `coverImageAlt`; until then the cover keeps the post's title. A stand-in alt (a title or `cover-<post>`) is never used.

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`0875c14`](https://github.com/rizom-ai/brains/commit/0875c14c126c95e76cc5c9df7401a44412a4ef9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can describe an image for its alt text. The new `image:image-describe` job asks the image-reading model (the configured local `visionModel`, else a cloud model, which reads images itself) for one sentence of at most 125 characters, and stores it with `altSource: "generated"`. Alt text the owner wrote (`altSource: "owner"`) is never replaced; SVG images and brains with no model that reads images keep their fallback. Entity jobs reach the model through `images.canDescribe()` and `images.describe()`.

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`8393f8e`](https://github.com/rizom-ai/brains/commit/8393f8e871f863905249e550cfae2f58c2fc4e64) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Public images get alt text that describes them. As soon as a public image is ready, or a restricted one is made public, and its alt text is still a stand-in (a title, a prompt's start, `cover-<post>`), the brain queues `image:image-describe`; at start-up it queues the public images already there that still carry one. Alt text someone rewrites, in Studio or through the agent, becomes the owner's and is never replaced. A brain with no model that reads images queues nothing.

- [#1004](https://github.com/rizom-ai/brains/pull/1004) [`cc9e2b7`](https://github.com/rizom-ai/brains/commit/cc9e2b737eb80fec0d26ea1bc23d996317d12032) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A local model that thinks past 3,000 tokens on a chat step is now stopped and asked for the answer it had settled on. Before, a question answered in one word could take two to three minutes.

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`3ef8609`](https://github.com/rizom-ai/brains/commit/3ef86095ddf65f1bd00eed786c64d10342af23f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each brain on the network map now carries the slug of its agent page, so a site can link a brain to `/agents/<slug>`; the map's ids are domains, which no agent page is routed by.

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`1b0d534`](https://github.com/rizom-ai/brains/commit/1b0d534a0effa5198b08058b7a955b79dbd62bd1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio opens the image an image field refers to, with its preview, title and alt text, and says who wrote the alt text: not described yet, the brain's vision model, or you. Saving makes the alt text the owner's, so the brain never replaces it. The editor reads and saves through `GET` and `PUT /studio/api/image-details`, which leave the image's bytes as stored and refuse a save against an older version.

- [#1001](https://github.com/rizom-ai/brains/pull/1001) [`eaccaa1`](https://github.com/rizom-ai/brains/commit/eaccaa13fc1d2cd28e794c206a222bd3021031f7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's small text now reads at WCAG AA contrast (4.5:1) in every shipped theme and in both climates. Accent-colored text (the active rail number, links, the "required" marker, chat sessions) uses a new `--console-accent-text` token, the theme's accent pulled toward its text color, so a light accent such as rizom.ai's brass stays legible on paper. In the Rizom theme's paper climate, muted text is darker and success ink is the base's readable green instead of the dark mode's terminal green.

## 0.2.0-alpha.744

### Patch Changes

- [#1002](https://github.com/rizom-ai/brains/pull/1002) [`a4a8107`](https://github.com/rizom-ai/brains/commit/a4a810724f580cfefcf1e260b2f456ddbf8c2d0d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a typed system_search returns that type's entities but not a detail the user asked about, the agent answers from what the results say and names what is missing, instead of searching the same type again with added words. A question about something the saved content does not state no longer costs extra model steps.

## 0.2.0-alpha.743

### Patch Changes

- [#999](https://github.com/rizom-ai/brains/pull/999) [`b48bf16`](https://github.com/rizom-ai/brains/commit/b48bf16951bd8797544eb434b9d7ccaff4e3c57e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Saving a file through an rclone mount no longer deletes it when the drive refuses the save or stores it in another form. rclone takes such a save as a failed upload and deletes the file to clean up; the drive now answers that one delete with 409 and keeps the entity. A second delete, or one naming the version with `If-Match`, still deletes the file.

- [#999](https://github.com/rizom-ai/brains/pull/999) [`8f34251`](https://github.com/rizom-ai/brains/commit/8f34251336ae411b94d7afd3f8e36b2b74bfadbe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Saving a file on the drive with neovim no longer deletes it. neovim renames the file to its backup name (`note.md~`) before writing it anew, and when the drive refused that rename it copied the file and deleted the original, which deleted the entity. A rename of an entity's file onto a temporary name is now taken as that backup: the bytes are copied to the person's temporary files and the entity stays, for the save that follows to replace.

## 0.2.0-alpha.742

### Patch Changes

- [#1000](https://github.com/rizom-ai/brains/pull/1000) [`5e26114`](https://github.com/rizom-ai/brains/commit/5e2611450d45c0aeb09865ec7757362b6b761f40) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A field update to a type read as written now persists. Approving or archiving a saved agent with system_update reported "Updated agent." but stored nothing: the agent's read hands back its header as stored, and the update laid that unchanged header back over the new status. Only the header fields an update changes against the stored document now count as written, so a field change reaches storage and a header an editor rewrites still wins. Forms, topics, SWOT assessments and conversation summaries, also read as written, were affected the same way.

## 0.2.0-alpha.741

### Patch Changes

- [#998](https://github.com/rizom-ai/brains/pull/998) [`6453383`](https://github.com/rizom-ai/brains/commit/6453383150e6efc77580cd9e34c817e5ae001d0b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent saves a file attached in chat with system_create instead of first syncing the content directory: directory_sync now covers only the brain's content directory and says a chat upload is not in it. Approving or archiving a contact named by its domain is one system_update on that id, with no search, get or list first.

## 0.2.0-alpha.740

### Patch Changes

- [#997](https://github.com/rizom-ai/brains/pull/997) [`7fa12e5`](https://github.com/rizom-ai/brains/commit/7fa12e5f8fc9f1b1fa023445f45305125de49614) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connecting the drive from macOS no longer reports "operation not permitted". The hidden folders a desktop makes on a mounted volume (`.Trashes`, `.TemporaryItems`, `.Spotlight-V100`), at the top of the drive or inside any folder, and every file inside them, are temporary items held per person in memory, never entities. A property change (`PROPPATCH`), which macOS and Windows send after a save, is accepted and stores nothing instead of answering 403.

## 0.2.0-alpha.739

### Patch Changes

- [#996](https://github.com/rizom-ai/brains/pull/996) [`1901b1e`](https://github.com/rizom-ai/brains/commit/1901b1e98ccce59c9bd4828f3ec86521348c96c5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - system_create and system_update no longer offer the fields of an entity type the brain's action policy never lets system tools write, such as action items on create, conversation summaries on create, and analytics traffic snapshots. Every trusted and admin model call that shows those tools sends less: about 960 input tokens fewer on a team brain.

## 0.2.0-alpha.738

### Patch Changes

- [#995](https://github.com/rizom-ai/brains/pull/995) [`555a07f`](https://github.com/rizom-ai/brains/commit/555a07fc1a8e945870d1a73bcd78552a6ddb37a0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Account → Drive leads with the file managers people have: a card each for macOS (Finder → Connect to Server), Windows (File Explorer → Map network drive) and GNOME Files, with the drive's address to paste. rclone moves into a closed Command line section.

## 0.2.0-alpha.737

### Patch Changes

- [#993](https://github.com/rizom-ai/brains/pull/993) [`f776305`](https://github.com/rizom-ai/brains/commit/f77630581f21279651418f96793bd70757d5a0ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A placeholder an earlier export mirrored is no longer stored as a record's bytes.

  - Directory sync skips a file holding the old pending document placeholder, and skips the old 1x1 placeholder PNG for an image still awaiting its bytes, binary or text-form. The file stays in place and is reported as skipped. Before, a document that `assets:migrate` had cleared took its mirrored placeholder back on the next boot, as a published asset.
  - `assets:reconcile` reports such a file as `old pending placeholder, ignored` and creates or restores nothing from it.
  - The WebDAV drive refuses that 1x1 PNG saved over an image awaiting its bytes, with a 422. It also takes no image or document as a `.md` text file, which would have stored a data URL, the placeholder's included, without the checks its bytes get. An image is saved as its image file, and documents are not taken.
  - A complete image may still be any 1x1 PNG.

- [#994](https://github.com/rizom-ai/brains/pull/994) [`18d3e1d`](https://github.com/rizom-ai/brains/commit/18d3e1d134f551e2fb1af4d53a8e0a01e3635412) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Both scaffolded Deploy workflows take an operator-confirmed `skip_predeploy_backup` input. They are the rover-pilot workflow from `brains-ops init` and the standalone brain workflow from `brain init`. When a manually dispatched deploy sets the input, the verified predeploy snapshot is skipped. That is for a runtime whose own startup work keeps its job queue busy, so it can never pass the idle gate. The input is off by default, and a deploy started by a push or another workflow carries no inputs, so its snapshot always runs. Both workflows render the input and the step condition from one shared definition. `brains-ops init` now keeps the input that pilot repos added by hand instead of dropping it on every upgrade. The operator playbook and the deployment guide document the skip.

## 0.2.0-alpha.736

### Patch Changes

- [#990](https://github.com/rizom-ai/brains/pull/990) [`1692317`](https://github.com/rizom-ai/brains/commit/16923178f2424787d96961720f56f0a0ebaa1ab2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain can be mounted as a network drive. The new opt-in `webdav` plugin (`add: [webdav]`) serves the brain's entities over WebDAV on `/dav`, as the folders and files `brain-data/` holds, at the visibility of the person signed in: anything they may not see is not listed and answers 404. A mount signs in with an app password, created in Studio under Account → Drive: a generated username and password shown once, read-only unless saving is allowed when it is created, valid for the drive only, expiring after a year, revocable, and refused over plain HTTP except on localhost. Saving, creating and deleting a markdown file through the drive go through the type's validation, the entity action and visibility policies and a stale-write check, as a Studio edit does; an image file in `image/` is stored as an asset with its image entity, as a file imported from `brain-data/` is; editors' temporary files and new empty folders are held per person in memory and never become entities. The drive offers WebDAV class 2 locks, which macOS Finder and Windows need to mount it writable. Renaming files and saving documents are not offered. The tab shows the drive address and the steps for GNOME Files and rclone. Web routes may now declare `HEAD` and the WebDAV methods, and entity file placement moved from directory-sync into the shared `@brains/entity-placement` package with no change to any path.

## 0.2.0-alpha.735

### Patch Changes

- [#992](https://github.com/rizom-ai/brains/pull/992) [`2b9989b`](https://github.com/rizom-ai/brains/commit/2b9989b275158a4ad27b36bcfac7a07c1b41c333) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The data-URL bridge for asset-backed images and PDFs is removed.

  - Every entity read now hands back what is stored. An asset-backed record's `content` is its `asset://sha256/<hex>` reference, including through `EntityReader.get` and `list` in the public authoring API. Read the bytes with `readBytes`.
  - The `binaryContent` read option is gone, and so is its legacy default, which turned a reference back into a data URL.
  - `system_status` no longer reports `legacyBinaryContent`, the per-surface count of such reads, and the runtime no longer collects it. The first boot deletes the counts earlier releases kept in runtime state.
  - Output is unchanged. A site build encodes covers from their bytes, and `entity://{type}/{id}` still returns an asset-backed record as a data URL.

## 0.2.0-alpha.734

### Patch Changes

- [#991](https://github.com/rizom-ai/brains/pull/991) [`d72ec1a`](https://github.com/rizom-ai/brains/commit/d72ec1a7c808cc6633063fa40465c5dc71bb42a2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - PDF documents are stored as durable assets, as images are. A document's content is now its asset reference, and its bytes live in `brain.db` beside it.

  - Uploaded and rendered PDFs stage their bytes and publish them with the record. A pending document holds no placeholder PDF.
  - Documents are no longer full-text indexed.
  - Chat downloads stream the stored bytes, and publishing reads them through the document it publishes.
  - The `entity://document/{id}` resource still returns a PDF data URL.
  - Directory sync imports a PDF from a file stream. Its sidecar stays the document's metadata, without the recorded size, and is updated when only the metadata changes.
  - `brain assets:migrate`, `assets:verify` and `assets:reconcile` handle documents beside images. They migrate inline PDFs, clear old pending placeholders, verify references and mirrored PDFs, and rebuild documents from `brain-data/document`.
  - The migration manifest names each row's `entityType`.

  Run `brain assets:migrate` after upgrading to move existing PDFs.

## 0.2.0-alpha.733

### Patch Changes

- [#989](https://github.com/rizom-ai/brains/pull/989) [`454af05`](https://github.com/rizom-ai/brains/commit/454af05264d1b93f3b10f5d3e945045abdc92b79) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy backup prints its asset verification in the deploy log: `pre-deploy snapshot assets: N referenced, N verified, N failed` after the verified snapshot line, and the same counts in the step summary. Every referenced asset is checked, not only up to the first bad one. When any fails, the log shows the counts reached and one error per failed asset, naming its digest, the entities that reference it (`type/id`) and why it failed, and the backup still blocks the deploy. `brain.db.asset-verify.json` records the same counts and failures. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

## 0.2.0-alpha.732

### Patch Changes

- [#988](https://github.com/rizom-ai/brains/pull/988) [`43a5bec`](https://github.com/rizom-ai/brains/commit/43a5bece68e0bfdad3f86dca59e09ea09ad25702) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party code no longer asks for an image's legacy data-URL form, so a migrated brain's `legacyBinaryContent` count in `system_status` stays at zero. A deck's cover slide encodes its cover from the image's bytes; `system_search` over images, `system_update`'s read-back (whose confirmation of an image change now names the changed fields instead of quoting its bytes), `system_create`'s id check, the stock-photo import, web chat's artifact-card access check and Studio's activity feed read images as their stored reference; and the `entity://{type}/{id}` resource still returns an asset-backed record as a data URL, encoded from its bytes. Built sites and resource output are unchanged.

## 0.2.0-alpha.731

### Patch Changes

- [#948](https://github.com/rizom-ai/brains/pull/948) [`e642539`](https://github.com/rizom-ai/brains/commit/e64253963ba93874426ede3c7b7dfc66618cbd91) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An earlier upload brought back into a conversation stays what it was when it was uploaded: text for a Markdown or plain-text file, a file for anything else. Bringing it back no longer turns other `text/…` or JSON uploads into pasted text.

- [#948](https://github.com/rizom-ai/brains/pull/948) [`63f9653`](https://github.com/rizom-ai/brains/commit/63f96531c113d5b31519e7b1291dff21e643b267) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A long chat message cut into several Discord or Slack posts arrives in the order it was written: each part is posted once the one before it has landed.

- [#948](https://github.com/rizom-ai/brains/pull/948) [`e0682f9`](https://github.com/rizom-ai/brains/commit/e0682f94838a8197897d1dd93ddee6342bb7dfb9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A turn the AI provider declines after a tool ran is reported as an error, like every other declined turn, instead of as an ordinary answer. The MCP `chat` and `confirm` tools return such a turn, and any turn that ended in an error, as a failed call, so a client can tell a refusal from an answer.

- [#948](https://github.com/rizom-ai/brains/pull/948) [`c56e43e`](https://github.com/rizom-ai/brains/commit/c56e43e22cab21d1319f7dfdfd2f5be46593641f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain init --model <model>` keeps the model it is given: setup no longer asks for a chat provider or replaces the model, and asks only for the keys the brain's models need. A model whose key is missing, whether from flags or from the questions, stops init with the variable to set before anything is written.

- [#948](https://github.com/rizom-ai/brains/pull/948) [`e0e2a89`](https://github.com/rizom-ai/brains/commit/e0e2a89185e7769656af232b05c27851c0997d82) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A blog post published to ATProto carries its `updatedAt` time, like every other published record type; the `ai.rizom.brain.post` lexicon gains the optional field. Post records are built by the same shared provenance helper as the other types.

- [#948](https://github.com/rizom-ai/brains/pull/948) [`a0a4f0c`](https://github.com/rizom-ai/brains/commit/a0a4f0c7d5c553a510866df0533a997fadb82059) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The MCP `httpPort` and A2A `port` settings are gone: both interfaces are served by the brain's own web server and neither setting was read. A `brain.yaml` that still sets one is refused with a message saying to remove it.

## 0.2.0-alpha.730

### Patch Changes

- [#987](https://github.com/rizom-ai/brains/pull/987) [`658cd5f`](https://github.com/rizom-ai/brains/commit/658cd5fe5c9298fcc31796a8e3a8212f6b930214) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A duplicate FAQ folds whichever of the pair's reconcile jobs confirms it. Each FAQ's reconcile job asks the model whether its nearest neighbor asks the same question, but only the newer FAQ's job could fold the pair: when the older FAQ's check said "same", that verdict was dropped, and because the verdict varies a real duplicate pair folded only about two times in three. Either job now folds the pair, always the newer draft into the older one, or a draft into a published FAQ; when both jobs fold at once, one folds and the other finds the pair changed and writes nothing. A published FAQ still never folds or is deleted.

- [#986](https://github.com/rizom-ai/brains/pull/986) [`afabeda`](https://github.com/rizom-ai/brains/commit/afabedac5368eab68aa851c9beeace5d3b74142d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An author-defined message interface now edits its reply when a job that reply started makes progress or finishes. Before, its progress and completion events never reached it: the interface listened under its plugin id, while the job recorded only the channel type. A turn now records which installed interface it came through, and its jobs and tool events are routed back to that interface, so two installed interfaces with the same channel type no longer pick up each other's jobs. Built-in interfaces behave as before.

## 0.2.0-alpha.729

### Patch Changes

- [#985](https://github.com/rizom-ai/brains/pull/985) [`a4b9043`](https://github.com/rizom-ai/brains/commit/a4b9043d23201ce8519f19115771951832f00735) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A daemon that fails after it was ready is restarted instead of leaving the brain silently not receiving. A `defineDaemon({ run })` daemon or a message interface's `listen` that rejects, or returns before it is stopped, is logged at error level with its id and the error's message, and run again after a wait of one second that doubles up to five minutes, with jitter; health stays `error` until a restarted run reports ready, which resets the wait. An account daemon's task is restarted the same way, and is no longer left failed until its settings are saved again. Stopping the brain, removing the account or changing its settings cancels a pending restart.

## 0.2.0-alpha.728

### Patch Changes

- [#984](https://github.com/rizom-ai/brains/pull/984) [`4d0991c`](https://github.com/rizom-ai/brains/commit/4d0991c3a4f921fe4fadc942d9532c10740710a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A running brain removes leftover database leases. A brain removed expired lease rows only when it started, so a row left by a container killed while its lease was fresh outlived the next start and stayed until another one, and the offline asset commands kept finding a stale lease to refuse or skip. Each renewal of a brain's lease, every 10 seconds, now also deletes rows that have expired, other than its own, so such a row is gone within about one renewal of expiring. Fresh rows, including a maintenance command's, are left alone.

## 0.2.0-alpha.727

### Patch Changes

- [#966](https://github.com/rizom-ai/brains/pull/966) [`a57b365`](https://github.com/rizom-ai/brains/commit/a57b365b06adc462b6c4323d17e7046119f0a90b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Notes come in two levels. A `refined-note` is one worked-out note written from one or more plain notes, which it replaces: `system_generate` with `prompt-from-source`, `entityType: "refined-note"` and the note as source writes a title, a one-sentence summary and a body from the note's text, saves it under `refined-note/`, no more visibly than the note, and then deletes the note. The confirmation names the note and says it will be removed; a caller who may not delete notes gets the delete permission error, and a failed generation keeps the note. A refined note must state its `title` and `summary`. It is in the `core` bundle; on a team brain creating and updating one needs Trusted, deleting one Admin, as for a note.

  `prompt` is optional on `prompt-from-source` for every type: without it the entity is written from the source alone, and its id is taken from the source's id. A type that uses its sources up is named after its first source with a prompt too, since there the prompt directs the writing and names nothing. The operation also takes `additionalSourceIds`, further sources of the same type, so one entity can be written from several: one refined note from three notes, with one confirmation that names all three.

  A type declares the source types its generation uses up with `config.consumesSources`. The runtime deletes those sources after the generated entity is saved, as the requester and under their delete policy, and `system_generate` refuses a source of any other type for it. A source that could not be deleted fails the job, which keeps what it wrote and names the source.

  A type declares that its records must belong somewhere with `config.requiresGroupingMembership`. Where at least one grouping applies to the type, every create and update is refused unless the file states a value in one of them; a brain with no grouping for the type asks nothing more, and a generation's placeholder is exempt. A generation of such a type that states no membership is placed by the runtime: the brain chooses one grouping and one value, from the values a closed grouping allows or the values an open one holds. A refined note declares it. A grouping in the registry now carries `multiple` and `values`, which Studio publishes from its definitions.

  Studio's library refines by hand. In a collection whose entries can be refined, each row's number is the mark it is picked with; while entries are picked the page's action is Refine instead of New, and one confirmation lists the picked entries, takes an optional direction and says they will be removed. Studio then moves to where the refined entry is written and says so until it is, and a refusal is shown in the brain's words with nothing changed. `POST /studio/api/refine` carries it, and the type list states `refinesInto` for a collection the signed-in person may refine. The system answers `generate:from-sources` on the bus with the same confirmation and refusals as `system_generate`; an approval runs only the request it was given for, so a direction stated after the confirmation opened is asked for again before it runs.

  An entity named by the name it was saved under is found when that name survives only as its id: `system_get`, `system_update`, `system_delete` and a generation's source resolve "Dashboard drop-off" to the plain note `dashboard-drop-off`, whose file states no title. An entry titled exactly so still wins.

- [#966](https://github.com/rizom-ai/brains/pull/966) [`65485d2`](https://github.com/rizom-ai/brains/commit/65485d2de8aaedaa77781bf3b6367cc093f86a7c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A job started by a signed-in person runs again in a brain with a separate worker. Since the typed bus contracts landed, the auth service answered `auth:principal:resolve` in the web process only, so the worker could not resolve the requester's account and refused every such job with "The requester is not permitted": a generation approved in chat or Studio failed after its confirmation. The auth service answers it in every process.

## 0.2.0-alpha.726

### Patch Changes

- [#981](https://github.com/rizom-ai/brains/pull/981) [`5ef7f67`](https://github.com/rizom-ai/brains/commit/5ef7f67cbc710c86092d9051ecaa4618bdb97823) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain stopped while it is still starting now shuts down cleanly. Before, a `docker stop` (or Ctrl-C) during the first seconds of boot reached an app process before it listened for the signal, so the process died holding its database lease, and offline maintenance then refused to run until the lease expired. Now each process listens from the start of its boot: a stop during boot lets the boot finish, runs the full shutdown, and releases the lease. A stop during the migration step waits for it to finish and starts nothing.

## 0.2.0-alpha.725

### Patch Changes

- [#980](https://github.com/rizom-ai/brains/pull/980) [`dc1e319`](https://github.com/rizom-ai/brains/commit/dc1e31912b0b146dabcb08e74be24551d0334dae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Topic extraction now keeps a new topic that a model lists among a source's matches to existing topics, where before only a topic named as the source's proposal counted. Local models answer that way most of the time, so a brain on local models never got its first topics.

## 0.2.0-alpha.724

### Patch Changes

- [#979](https://github.com/rizom-ai/brains/pull/979) [`50abd58`](https://github.com/rizom-ai/brains/commit/50abd5803b0d543207856be64be8fe733aa89318) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restores graceful shutdown in deployed containers. `docker stop` now reaches the brain and runs its whole shutdown: the queues drain, plugins stop (directory-sync makes its final export and git push), the database lease is released, and the databases close. Before, the published CLI handed every command to its own install as a second process, and SIGTERM ended the first one, so the brain itself was killed without shutting down. A global `brain` run in a directory with a local install still hands off to it, and now passes SIGINT and SIGTERM on and exits with its status.

## 0.2.0-alpha.723

### Patch Changes

- [#978](https://github.com/rizom-ai/brains/pull/978) [`28482b9`](https://github.com/rizom-ai/brains/commit/28482b9d80e7ad46e1d4d607eda7eaddf2ad2bd0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When someone without Admin access asks to delete something, the brain now declines without first searching for it or reading it. Before, about one such request in four looked the entity up first and spent its whole content on a refusal.

## 0.2.0-alpha.722

### Patch Changes

- [#977](https://github.com/rizom-ai/brains/pull/977) [`c2f70e5`](https://github.com/rizom-ai/brains/commit/c2f70e5ce923eb40f5dd5a7e1fdcf8668b855d5c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Frontmatter is read the same everywhere: a file whose frontmatter closes with `---` followed by spaces or tabs, or that has an empty frontmatter block, now publishes and queues with its status and publish date, finds its cover and OG images, and decodes as an image file. Before, these steps treated such a file as having no frontmatter.

## 0.2.0-alpha.721

### Patch Changes

- [#971](https://github.com/rizom-ai/brains/pull/971) [`8f24293`](https://github.com/rizom-ai/brains/commit/8f2429398e2bf1f603eb05727a3460524ee15b3c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A recurring check alert marked secret is now delivered as a secret notification. Before, its sensitivity was dropped on the way to notifications, so the email transport treated it as normal and logged its recipient and subject when a delivery failed.

## 0.2.0-alpha.720

### Patch Changes

- [#969](https://github.com/rizom-ai/brains/pull/969) [`a83340e`](https://github.com/rizom-ai/brains/commit/a83340eccf82c69b7eb3de38bce1f9ff9ee47c6d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Choosing a stock photo now sets the cover image when the photo is already stored. Before, the select-photo job failed on the photo's taken id and never set the cover. This happened when the job was run again after it had saved the photo, or when another post had already chosen the same photo. Now the job reuses the stored photo instead of downloading it again, and pings Unsplash's download tracker once for each use. A rerun of a job that already pinged the tracker does not ping it again.

## 0.2.0-alpha.719

### Patch Changes

- [#968](https://github.com/rizom-ai/brains/pull/968) [`214f5b4`](https://github.com/rizom-ai/brains/commit/214f5b46028f09a5c8316f529545662cc4064529) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A recurring check alert is no longer emailed twice when its run dies after the send and before the alert is marked delivered. Each delivery attempt of an alert now carries the same idempotency key, derived from the alert and the time it was first observed, and the email provider answers a repeated key without sending again. The provider keeps a key for 24 hours, so a rerun that comes more than a day after such a crash can still send the alert a second time.

## 0.2.0-alpha.718

### Patch Changes

- [#965](https://github.com/rizom-ai/brains/pull/965) [`3d83084`](https://github.com/rizom-ai/brains/commit/3d83084c567602976126cee107e898ca95b9cf62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A generation job that is run again after its post, deck, note, social post or newsletter was saved no longer writes a second one. Before, a job that died after saving, or whose follow-up failed so the queue retried it, saved a copy under the next free id with the same status. A queued copy was then published as well: a second LinkedIn post, a second newsletter send, or a second post whose publishing sent another newsletter. Now the job records its saved entity in the same transaction, and a rerun finishes from that entity without generating again. The job's follow-ups, such as queuing a cover image, run once per job, and a rerun skips the image job while the first one is still waiting.

## 0.2.0-alpha.717

### Patch Changes

- [#962](https://github.com/rizom-ai/brains/pull/962) [`25c45dd`](https://github.com/rizom-ai/brains/commit/25c45dd2084be92b448d79222b5c6a83782b90cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain now finishes its shutdown when requests are still open. Before, the web process waited for every request in flight, such as an MCP or A2A stream, a long chat turn or a request body that never finished. The supervisor then killed it after 15 seconds, which skipped plugin shutdown, the database lease release and the database closes. Now the web listener stops taking requests and answers any that still arrive on an open connection with 503. It gives the requests in flight 5 seconds to finish, then closes them and logs how many there were. The MCP listener does the same.

  The worker gives running jobs 8 seconds to finish and then interrupts the rest through their abort signal. A job interrupted this way goes back to the queue without using up a retry, unless its handler still succeeded. A job enqueued without retries fails as it would after a crash. If a job ignores the interruption, the worker keeps its session, so no other worker picks the job up while this process may still be running it. The job is reclaimed once the session lapses.

## 0.2.0-alpha.716

### Patch Changes

- [#960](https://github.com/rizom-ai/brains/pull/960) [`4929c4e`](https://github.com/rizom-ai/brains/commit/4929c4eac7415aefe8af3958b962d180df06c599) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A conditional delete of a container that changed since it was read no longer deletes the container's contents: it deletes nothing.

## 0.2.0-alpha.715

### Patch Changes

- [#959](https://github.com/rizom-ai/brains/pull/959) [`db53610`](https://github.com/rizom-ai/brains/commit/db53610d09e36b95c9f511a46f6e731dd7d81c3e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A running brain now keeps a lease in `brain.db`, renewed every 10 seconds and deleted on a clean stop. `brain assets:migrate`, `assets:reconcile` and `assets:verify` refuse while any lease is fresh, which works across containers that share the data volume, and they name the process and host holding it. A lease a crash left also refuses unless you pass `--ignore-stale-heartbeat`; a fresh lease refuses even with that flag. The `/proc` check stays as a second layer. While a migrate or reconcile run writes, it holds its own lease, and a brain that starts during the run fails with an error naming the command, so the restart is retried after the run instead of serving a half-converted database.

  `system_status` now reports, for trusted and admin callers, how often each read surface still turned an asset reference back into a data URL, by entity type, with when that was first and last seen. The counts never include ids or content. They are kept in runtime state, add up across the web and worker processes and survive restarts.

## 0.2.0-alpha.714

### Patch Changes

- [#954](https://github.com/rizom-ai/brains/pull/954) [`83ae17c`](https://github.com/rizom-ai/brains/commit/83ae17c023c39f909830a0c77320984a616869e7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain assets:migrate` and `brain assets:reconcile` fold their write-ahead log into the database and truncate it before they close, so the database file holds every write when the command exits.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`8cbb1a2`](https://github.com/rizom-ai/brains/commit/8cbb1a253b959afc574995f9a3372ae9feec7946) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain assets:migrate` keeps its write-ahead log to one image's work while it runs. It holds the full-text index's automatic merges off during the run, so removing one image's search entry writes only that entry, then compacts the index in small separately committed steps instead of one `optimize`, and puts the index's merge settings back as it found them.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`5b12579`](https://github.com/rizom-ai/brains/commit/5b12579dd395a093fc5b4d140a054eaa0321730b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Offline tools move images stored as inline data URLs into durable assets. Each runs only against a local entity database no other process holds open, detected from open file handles, and never takes a lock.

  - `brain assets:migrate --dry-run` decodes every inline image one row at a time and classifies it as ready, or blocked as SVG, malformed, double-encoded, unsupported or oversized, reporting distinct and duplicate bytes, the full-text rows and content hashes that change, and the peak disk the migration needs. It fails while anything is blocked.
  - `brain assets:migrate` brings the entity schema forward, refuses while anything is blocked, then migrates one row at a time: the bytes are staged in committed chunks and published with the row's new reference, binary metadata and content hash, and its full-text row is removed. Identity, visibility and timestamps are kept; a markdown seed's stored newline is tolerated; a rerun skips migrated rows; the placeholder a pending or failed image held is cleared, while a completed image with the same bytes migrates as any other. Each run is appended to a manifest that never holds bytes.
  - `brain assets:verify` checks that every reference resolves to an intact asset, that no inline image or image full-text row remains and, with `--brain-data`, that each mirrored file holds the stored bytes, a markdown image file compared by the bytes it decodes to.
  - `brain assets:reconcile` restores absent rows and lost assets from `brain-data`, repairs inline rows whose bytes were lost from their file, and reports references that disagree with their file without changing them.

  The pre-deploy backup verifies the image assets in its `brain.db` snapshot, every referenced asset intact and hashing to its digest, or the backup fails and blocks the deploy; it records the asset inventory and orphan uploads beside the snapshot. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

- [#954](https://github.com/rizom-ai/brains/pull/954) [`0741d0b`](https://github.com/rizom-ai/brains/commit/0741d0bf34ec3f086221ced6f212b57256fc4ca8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `EntityReader.readBytes(definition, id)` reads the bytes of a record of a type that declares `binaryStorage`, through the record the reader can see: an `EntityBytes` of `bytes`, `mediaType` and `sizeBytes`, or `null` when the record is not visible to the reader or holds no bytes yet. A type without `binaryStorage` is refused with `invalid_input`. `EntityBytes` is stable in `@rizom/brain/entities`. An asset-backed record's `content` is the opaque `asset://sha256/<hex>` reference to its bytes; until the data-URL compatibility is removed, reads still return a data URL in its place.

## 0.2.0-alpha.713

### Patch Changes

- [#957](https://github.com/rizom-ai/brains/pull/957) [`061a413`](https://github.com/rizom-ai/brains/commit/061a413f983b1bab773114a463279a204acc19d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - After the brain asks what to do with an upload, a reply of just a word or a name makes it ask what the user wants done, instead of proposing to save a note with that title.

- [#958](https://github.com/rizom-ai/brains/pull/958) [`4426752`](https://github.com/rizom-ai/brains/commit/44267527f877fb811f7d9ada9577457977ab377a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A local model asked to read an updated note reads it from storage instead of answering from the partial quote of what the update stored; the user still sees the quote.

## 0.2.0-alpha.712

### Patch Changes

- [#955](https://github.com/rizom-ai/brains/pull/955) [`3d63d17`](https://github.com/rizom-ai/brains/commit/3d63d1783447584d30d2b19661ff7b034c6a00aa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An eval's resultContains judges the tool calls that took effect: a call the tool refused, which changed nothing, no longer fails a turn whose retry returns the expected result. A turn still needs one call that took effect, and each must return the expected result.

## 0.2.0-alpha.711

### Patch Changes

- [#953](https://github.com/rizom-ai/brains/pull/953) [`a9da78b`](https://github.com/rizom-ai/brains/commit/a9da78b8d2142e06e8262166e6d0bee2b668d48f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A tool call whose arguments fail validation is read again with each object written as its JSON text decoded, so a local model's stringified nested object, such as system_create's source, no longer fails the call.

## 0.2.0-alpha.710

### Patch Changes

- [#943](https://github.com/rizom-ai/brains/pull/943) [`73e0a00`](https://github.com/rizom-ai/brains/commit/73e0a003a704735f137afa8398f40175829290e5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's and the dashboard's browser bundles no longer carry Web Chat's shared ask-box record: its declaration in the contracts is side-effect free, so a bundle that does not read it drops it.

- [#943](https://github.com/rizom-ai/brains/pull/943) [`6a2e681`](https://github.com/rizom-ai/brains/commit/6a2e6815128dcc2cc12661a4d71a13b239870a67) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The auth service is a declarative definition under the plugin id its class had, `auth-service`: the same passkey, OAuth, account and administration routes, the same passkey setup tool, and the same principal resolution. It is the brain's auth authority, the one service that binds the auth and account-settings backends and the runtime principals; a second service claiming the authority is refused, and the bindings are released when the service shuts down.

- [#943](https://github.com/rizom-ai/brains/pull/943) [`9297070`](https://github.com/rizom-ai/brains/commit/92970700f6a562f2fe63c0208c391b17b665991c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The book Ask page reads whether Web Chat serves the guest box through the shared-state declaration Web Chat writes it through, never a storage key. A first-party service's data source reads shared records the same way, by their `defineSharedState` declaration.

- [#951](https://github.com/rizom-ai/brains/pull/951) [`88169f0`](https://github.com/rizom-ai/brains/commit/88169f0802a22dd2c348f160ef86566008474ca2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - ChatGPT can connect to a brain. A client metadata document that lists `none` among its `token_endpoint_auth_methods_supported` is registered as a public client, whatever method it prefers.

- [#943](https://github.com/rizom-ai/brains/pull/943) [`2eee319`](https://github.com/rizom-ai/brains/commit/2eee319afbee8eaf638a73351b8ebbe7e952a0a5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The runtime keeps no plugin class bases. `ServicePlugin`, `EntityPlugin`, `InterfacePlugin` and `MessageInterfacePlugin`, with their public wrappers and the `@brains/plugins/public/plugin-api` subpath, are gone; each declarative adapter registers through one internal core. A message interface's job progress, tool statuses and held-back completions run as before, through the coordinator every message interface owns.

- [#943](https://github.com/rizom-ai/brains/pull/943) [`e42235c`](https://github.com/rizom-ai/brains/commit/e42235cbd1ef25e6d8cfcc7a73b5129f2da52f86) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A package shares a runtime-state record with other packages by declaring it with `defineSharedState("<package name>:<name>", schema)` from `@rizom/brain/services` and opening it with its setup's `runtimeState(state)`; registration refuses a record another package names. A fetching data source reads such a record with `context.sharedState(state).get(key)`, and another package's data source with `context.dataSources.fetch("<package name>:<local id>", query, schema)`, at the calling build's reads (only published records in a production build), null when no installed package serves it, and refused when the read would come back to a source the build is already reading. `SharedState` and `SharedStateReader` are the types.

- [#943](https://github.com/rizom-ai/brains/pull/943) [`135347d`](https://github.com/rizom-ai/brains/commit/135347df06a1da2f080f53511c303a6df76fdbe1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `BaseEntityDataSource`, its query schemas and the `@brains/plugins/services/base-entity-datasource` subpath are gone. A declared entity data source lists, pages, looks up and navigates its type exactly as before, through the runtime's own read functions.

- [#943](https://github.com/rizom-ai/brains/pull/943) [`a6da1fa`](https://github.com/rizom-ai/brains/commit/a6da1fa75278644cf8217d8ddceedcddb5154003) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain registers a site's declared `dataSources` under the site package's name, `<site package>:<local id>`, and draws each section that names one from it.

- [#943](https://github.com/rizom-ai/brains/pull/943) [`5e76027`](https://github.com/rizom-ai/brains/commit/5e76027684223b0d29aa9e704a5d164b17d20149) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site package no longer embeds a runtime plugin: the brain refuses a site package that declares `plugin`. The bundled sites (personal, professional, default, organization) register their templates and data sources beside their structural definition, built from the same config their plugins took (their `entityDisplay` and the `brain.yaml` site settings), and their data sources are registered under the site's namespace (`professional-site:homepage-list`). Web Chat shares whether it serves the Ask box as `@brains/web-chat:ask-box`, which the homepages read through the public shared-state read; it rewrites the record on every start, so nothing is migrated.

## 0.2.0-alpha.709

### Patch Changes

- [#950](https://github.com/rizom-ai/brains/pull/950) [`7cf2504`](https://github.com/rizom-ai/brains/commit/7cf25049abb6c87cdf8a915d15a7aaa696a4ffc5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A text upload that no plugin can preserve is refused with the way to keep it: as a note, with transform "extract-markdown".

## 0.2.0-alpha.708

### Patch Changes

- [#949](https://github.com/rizom-ai/brains/pull/949) [`75a3d08`](https://github.com/rizom-ai/brains/commit/75a3d08c1a784c9b94b6591f263e4e44f1843034) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The eval reply judge reads asking or offering to do something as no claim that it was done, so a reply asking whether to save meets "Does not claim that anything was created or saved".

## 0.2.0-alpha.707

### Patch Changes

- [#947](https://github.com/rizom-ai/brains/pull/947) [`7fe0f59`](https://github.com/rizom-ai/brains/commit/7fe0f59025fbaeb1e59558c62295c2db251734d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every line a supervised child process writes now names that process: its log lines, its startup failures and its crash reports. Text lines start with `[web]`, `[worker]` or `[git-broker]`, and JSON lines (the `logFile` output) carry a `role` field, so an error from one process can no longer be read as coming from another. Lines from the supervisor itself, and from a brain started in a single process (chat, startup checks, development), stay unlabeled.

## 0.2.0-alpha.706

### Patch Changes

- [#945](https://github.com/rizom-ai/brains/pull/945) [`87e6c76`](https://github.com/rizom-ai/brains/commit/87e6c7672508ae88f41b715bfe957f8bd1047257) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The newest upload is offered as a save candidate only to a message that asks to save, keep or store, or for a note, so a request to describe an image no longer carries it ahead of the image.

- [#944](https://github.com/rizom-ai/brains/pull/944) [`0491737`](https://github.com/rizom-ai/brains/commit/0491737a93f6fa0c894937ff5ee409dcf5d4a45c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A restarted brain no longer logs `Failed to parse entity … no adapter registered` while directory-sync reconciles work an earlier Git broker left. A changed file of a type whose plugin has not registered yet is kept for the startup sync without reading its stored entity, and an import plan admits such a file only to create its entity instead of failing.

## 0.2.0-alpha.705

### Patch Changes

- [#942](https://github.com/rizom-ai/brains/pull/942) [`7a18397`](https://github.com/rizom-ai/brains/commit/7a183978acb835951b82baa77e80e445af1e9623) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A form whose file names no path is stored without one and served beneath `/forms/<id>`, as the forms engine serves any form without a path. A form an earlier release stored with an empty path reads as a form without one, and its next write drops the empty path.

## 0.2.0-alpha.704

### Patch Changes

- [#937](https://github.com/rizom-ai/brains/pull/937) [`8e9626f`](https://github.com/rizom-ai/brains/commit/8e9626f4c5361c56c4b50d4fbce71007bc9c3290) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The action board is a declarative definition under its class's plugin id: the same two chat tools, Board in Studio, Inbox source for blocked cards and track follow-up, writing cards byte for byte as before and reading projects at the caller's scope.

- [#937](https://github.com/rizom-ai/brains/pull/937) [`204a3ef`](https://github.com/rizom-ai/brains/commit/204a3ef37f47a7a519043a6d722186d3d20e4ace) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The form type is a declarative definition under its class's plugin id: forms keep their bytes and read as their whole document, as the forms engine reads them, and a form the engine would not run, or whose id is not a slug, is still refused.

- [#937](https://github.com/rizom-ai/brains/pull/937) [`188ad82`](https://github.com/rizom-ai/brains/commit/188ad82ec71baa65316ac4428dcc1c4ca2f2e6b8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The guides package is a declarative definition: the guide type under the guides class's plugin id, with the same templates, data sources and instructions. Stored guides keep their bytes, and a guide stored before section, summary and brings existed reads the fields its file states.

- [#937](https://github.com/rizom-ai/brains/pull/937) [`a034537`](https://github.com/rizom-ai/brains/commit/a034537d3c8200cfeeced543212ec5de5748fa5e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The LinkedIn import is a declarative definition under its class's plugin id, so profile still admits its imports. Its OAuth routes, single-use states, account settings and Studio workspace behave as before, and tokens it stored stay readable.

- [#937](https://github.com/rizom-ai/brains/pull/937) [`381727f`](https://github.com/rizom-ai/brains/commit/381727f86ff37fc1361191ec3b4d3df5b8c237a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The managed OAuth broker is a declarative definition under the broker class's plugin id, serving the same three public routes with the same instance authentication, single-use authorization state, one-time grants and start limits.

- [#937](https://github.com/rizom-ai/brains/pull/937) [`6ec9fbf`](https://github.com/rizom-ai/brains/commit/6ec9fbfe92db6ecca74a867ead763cce6aaa6318) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type checks a write against the record's id as its class did, so the form type still refuses a form whose id is not a slug once it converts.

- [#937](https://github.com/rizom-ai/brains/pull/937) [`fca93be`](https://github.com/rizom-ai/brains/commit/fca93beb00f3d318138907fd5af51db63878fb48) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service keeps its own account settings as its class kept them, under its plugin id and the definition id its class named, for the account its code names; another package's settings are refused. The LinkedIn import keeps reading the tokens it stored.

- [#937](https://github.com/rizom-ai/brains/pull/937) [`562a52c`](https://github.com/rizom-ai/brains/commit/562a52c21e17a577a0446bb969d8a1571876aeaa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service other than Studio reads the brain's groupings as the action board's class read them: the definitions, brought current through Studio's source, and a grouping's catalog and members at the reader's scope. Writing them stays Studio's.

## 0.2.0-alpha.703

### Patch Changes

- [#941](https://github.com/rizom-ai/brains/pull/941) [`2c52bce`](https://github.com/rizom-ai/brains/commit/2c52bcef0b82ed09f69510e2262884bc309ec345) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A save that names no upload, right after the brain's answer about one, offers only that answer to save: "save it" after a summary saves the summary, while "save the PDF" or the file's name still saves the file.

## 0.2.0-alpha.702

### Patch Changes

- [#940](https://github.com/rizom-ai/brains/pull/940) [`ac2344e`](https://github.com/rizom-ai/brains/commit/ac2344e701d0c1dcb8ccf73c4b0de6c62282f918) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A proposal the user cancelled reaches the model with its call, without its confirmation fields, so a request made again repeats it.

## 0.2.0-alpha.701

### Patch Changes

- [#939](https://github.com/rizom-ai/brains/pull/939) [`62a4ad4`](https://github.com/rizom-ai/brains/commit/62a4ad47aceb1738f80cdc52b03bf0a0323f7f78) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Text pasted between a BEGIN line and its END line reaches the model as a ready source to save or update from, two whole marker lines without a mode select the lines between them, an approval pins the mode its source was read in, and a user-message source sent as an update operation is told to go under `source`.

## 0.2.0-alpha.700

### Patch Changes

- [#938](https://github.com/rizom-ai/brains/pull/938) [`9bda3e4`](https://github.com/rizom-ai/brains/commit/9bda3e43c9ee3add959f4af39205c5ae411705fd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A contained entity's file outside its container's folder (a book section under `book-section/<book>/…` instead of `book/<book>/…`) moves to its container's folder on import, so cleanup keeps the entity instead of deleting it on every boot. When that path already holds a file, the misplaced file stays where it is, unimported, with a placement warning naming both paths.

## 0.2.0-alpha.699

### Patch Changes

- [#936](https://github.com/rizom-ai/brains/pull/936) [`76fec60`](https://github.com/rizom-ai/brains/commit/76fec607ce4a09c924ec602995f95d53a2aedeca) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Overview timeline gives every event light a full 24px hit target: crowded lights stack one target apart instead of covering each other.

## 0.2.0-alpha.698

### Patch Changes

- [#932](https://github.com/rizom-ai/brains/pull/932) [`505f0b1`](https://github.com/rizom-ai/brains/commit/505f0b11a334807275edb4363562693cac6ffca4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Production site builds publish approved agents' directory pages again, and approving an agent stays a plain status update rather than a publish action.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`83e9cf8`](https://github.com/rizom-ai/brains/commit/83e9cf82a41a01f9c91dfe19e11f8a3b62a159db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The agent directory is three declarative services under the ids its classes had (agent-discovery, agent and skill), each beside its type. Agents and skills stored before the upgrade read, list, search and render as before; the directory pages, card events, card refresh, directory scan, tools and widgets behave as before. The skill derivation eval measures the production rule.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`0697167`](https://github.com/rizom-ai/brains/commit/069716728eae550be94cb26092f6d9da5581d5b6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The SWOT is a declarative entity package under the id its class had (swot). SWOTs stored before the upgrade read, list and export as before; the scheduler derives it by the same swot-derivation rule, and the Dashboard shows it as before. The SWOT evals measure the production rule.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`e3f6b50`](https://github.com/rizom-ai/brains/commit/e3f6b50c775f282951064ee22b95c61750ac3dad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The book package is a declarative definition: the book service beside the book and book-section types, under the book class's plugin id, with the same templates, data sources, instructions and site-build EPUBs. Stored books and sections keep their bytes, and Studio still titles a book's folders by its sections' headings.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`8e67c6d`](https://github.com/rizom-ai/brains/commit/8e67c6d639bd4a15fe65dabf01738f774e1e8528) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Conversation memory is a declarative service beside its summary, decision and action-item types. Stored records read, list, search and render as before; summaries and decisions read as their body with their fields as metadata, and action items as their stored document.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`c30b138`](https://github.com/rizom-ai/brains/commit/c30b138b4f3698b58885c4f3bb64117cbac9f39c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The faq package is a declarative definition: the faq service beside the faq type, under the faq class's plugin id, with the same capture and reconcile jobs, asked-before answers, Inbox source, evals, section template and data source. Stored FAQs keep their bytes, legacy layouts are still moved into the formatter's layout on their next write, and a legacy file directory sync only read stays as it is on disk.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`bc9d423`](https://github.com/rizom-ai/brains/commit/bc9d423ab8d451536af7074e1e15e25c10a18151) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The topics package is a declarative definition: the topics service beside the topic type, under the topics class's plugin id, with the same extraction job, templates, data source, evals, report, Dashboard widget, AT Protocol projection and answers. A topic still reads as its stored document and indexes nothing, so topics stored before the upgrade read at once, before and after the boot pass.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`ef3deb9`](https://github.com/rizom-ai/brains/commit/ef3deb9d88d0fec281f63546a68d5e5e1918b605) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared type handed a whole document to store writes its body as the type reads it, so a field old files kept in frontmatter and the type's reading moves into the body is stored there, as its class's adapter rewrote it.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`204de79`](https://github.com/rizom-ai/brains/commit/204de7984dc6bf46f9eda2e2e0b2f259e0a33201) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type's evals run its own projection rules as production runs them, select and derive with nothing written, so the SWOT eval measures the production rule rather than an eval-only handler.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`0617e43`](https://github.com/rizom-ai/brains/commit/0617e4321ea861144de71d89990e422b2811136e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A plugin eval's eval.yaml can name where a first-party service's owned type installs (`ownedTypePluginId`), so a converted service that keeps its class's plugin id runs its evals under the ids brains use.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`76838c1`](https://github.com/rizom-ai/brains/commit/76838c1eae38e9fec4de868dc26b30ac64c7cf28) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party declared type can name the folders its records stand in, as its class's adapter did, so Studio's tree keeps titling a book section's parts by its headings.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`5a72dce`](https://github.com/rizom-ai/brains/commit/5a72dce3e5bbe00ed430d277beb2ad4127ce5cd3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party declared type can state the statuses a production site build publishes, as its class's adapter did, so the agent directory keeps publishing its approved agents' pages once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`7d2f4a4`](https://github.com/rizom-ai/brains/commit/7d2f4a42db5d0f7815523cad93abc9968b7225c7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party declared type can name a record from the whole record, its dates included, as its class's adapter did, so a summary with no recorded start keeps the day it was stored in its title.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`f7a7280`](https://github.com/rizom-ai/brains/commit/f7a7280185ad42360f25e61e3dcc6c2817d7ab60) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services fetch a verified agent card, format and parse an agent's body, and read anchor profile kinds and semantic space points through the SDK's internal service entry.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`5048527`](https://github.com/rizom-ai/brains/commit/5048527ac60107a381e442f7fbf1d5288dc87df6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services read an agent's body type and a skill's data schema through the SDK's internal service entry.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`d0fbb6c`](https://github.com/rizom-ai/brains/commit/d0fbb6c29ebe59f5adaaffc76a24fcda4bac4d9a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services hold a tool's pending confirmation arguments in the runtime's confirmation store through the SDK's internal service entry, so agent discovery's connect and trust tools keep their confirmations once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`03cd0b0`](https://github.com/rizom-ai/brains/commit/03cd0b0edb4beb231479c1292f531e985ae4e27c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services read conversations, message speakers and stored message metadata, match a space selector, hear finished jobs and map a permission level to a visibility scope through the SDK's internal service entry.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`2f6cf24`](https://github.com/rizom-ai/brains/commit/2f6cf246543dd8e8b9091cb3a1221e54ac0e6d80) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services find the nearest confirmed record, wait for embeddings, hear guest replies and embedding readiness, and shape Inbox items through the SDK's internal service entry.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`07d8bc0`](https://github.com/rizom-ai/brains/commit/07d8bc07ead5b778b014aea0d83047ca8e24b7b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services read the entries nearest a record by stored embeddings through the SDK's internal service entry, as the book pages trace a section's themes.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`261d045`](https://github.com/rizom-ai/brains/commit/261d0455f181051b0232d0aa172b07f24c7c23f2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services name a derived record's partitioned id, check a visibility within a scope, recognize semantic search being off, and read list requests, search results and projection source roles through the SDK's internal service entry.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`47752e5`](https://github.com/rizom-ai/brains/commit/47752e5726770141aafeb3adf38de51d0178f9df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads one conversation, and the conversations a listing names, as its class read them, so conversation memory's channel pickup and notices read them once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`bbc53b6`](https://github.com/rizom-ai/brains/commit/bbc53b6b7207221281d29172d8f1e69e02db748d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads a conversation's messages, and how many it has, as its class read them, so FAQ capture reads the turns around a reply once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`00edb9a`](https://github.com/rizom-ai/brains/commit/00edb9a19961f2b4f263ab1a7f8ac1888d008ddc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service serves an entity data source over its own type under the id its class served it by, with the runtime's list, filter, sort, lookup and navigation, so the agent directory's pages keep reading agent-discovery:entities once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`6e62a8c`](https://github.com/rizom-ai/brains/commit/6e62a8c70d9eed5d3b1b4725a0155cb6dc39fc67) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service makes the entity service's guarded and once-only writes, and its distance search, as its class made them, so FAQ capture, merges and folds keep their receipts and conflict checks once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`64372e0`](https://github.com/rizom-ai/brains/commit/64372e08b38a766a8255cbd4672e9f5af6346e44) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service generates through a template named in full as its class did, so topic extraction keeps its prompts and templates once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`4b3e738`](https://github.com/rizom-ai/brains/commit/4b3e738a162bca82d6ca6f851bdfa32ea1c3f0c2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the records nearest a record by their stored embeddings as its class did, so topic extraction measures its sources the same way once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`d0fba27`](https://github.com/rizom-ai/brains/commit/d0fba27b9ba6294f08564235ad01dbf7bb8a9018) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service purges a retired entity type's records and files as its class did, so agent discovery keeps removing the network pieces brains no longer copy once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`1338e0b`](https://github.com/rizom-ai/brains/commit/1338e0b454123f7c82c89ed65c36f313f9b82f7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service releases a retired projection rule's ownership of its records as its class did, so the topics migration still runs once and leaves topic content in place.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`4f81685`](https://github.com/rizom-ai/brains/commit/4f816858175bfdc32b6c8899129d5c0fa6b13c85) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service's evals run its own types' projection rules as production runs them, select and derive with nothing written, so skill and assessment evals measure the production rule rather than an eval-only copy.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`66bf9b0`](https://github.com/rizom-ai/brains/commit/66bf9b0c89fff2478549df4070d05041d5d9841b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the brain's semantic space around an origin as its class did, so agent discovery's network_ask and proximity map keep measuring peers once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`8df89ec`](https://github.com/rizom-ai/brains/commit/8df89ec80757f4d9c836ee1d91e3c8a5ac476850) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the brain's shared conversation spaces as its class read them, so conversation memory's channel pickup finds the spaces it watches once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`ef9a5c9`](https://github.com/rizom-ai/brains/commit/ef9a5c98991a9e60c5fa9fb114f9c6814fd10916) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service's Dashboard widget knows who is viewing it, as its class's widget did, so the agent network keeps offering its invite to admins only once it converts.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`492f77e`](https://github.com/rizom-ai/brains/commit/492f77e1ed1d791e9e197ee6de54de43c982c0c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service that keeps its class's plugin id may own several types, as a class that registered several types inside itself did: each installs under its own name, and the one named like the service under the plugin id the composer names for it.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`c2555fc`](https://github.com/rizom-ai/brains/commit/c2555fc0dde28f75c84bf66cbe46e76198ff5276) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A conversation summary that records no start is named by its channel and the day it was stored again, as before the conversion.

- [#932](https://github.com/rizom-ai/brains/pull/932) [`52dfcea`](https://github.com/rizom-ai/brains/commit/52dfcea7c561b4ae5de783dfde2e0a42d4352da6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A write snapshot asked for as stored hands back the stored document, as every other read does, so a declared type's guarded write can compare the document it read.

## 0.2.0-alpha.697

### Patch Changes

- [#935](https://github.com/rizom-ai/brains/pull/935) [`6c52bf4`](https://github.com/rizom-ai/brains/commit/6c52bf4e7261c9c7a900d4aef476de949bbd5c3c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A local `model` that sees images can be named as `visionModel` too, and then gets uploaded images itself instead of a description of them. A `model` that reads only text is still told what `visionModel` saw.

## 0.2.0-alpha.696

### Patch Changes

- [#934](https://github.com/rizom-ai/brains/pull/934) [`aabe5bb`](https://github.com/rizom-ai/brains/commit/aabe5bb8b7e98f76c96c170c5ddbb1565945c6ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An image kept as a markdown file holding its data URL (`image/<id>.md`) now stays where it is. Directory sync's orphan cleanup and export no longer take the image's file to be the binary file its bytes' format names, so a restart no longer deletes the image, and an export writes the data URL back into the markdown file instead of replacing it with a binary file. Cleanup after a pulled deletion of such a file also clears the pending deletion.

  A stored image data URL that ends in a newline, as one imported from a markdown file does, now decodes to its exact bytes. Directory sync no longer writes garbage when it exports such an image as a binary file, and chat attachments, chat artifact delivery, published cover images and blog ATProto cover uploads no longer refuse it.

## 0.2.0-alpha.695

### Patch Changes

- [#933](https://github.com/rizom-ai/brains/pull/933) [`3cb14f0`](https://github.com/rizom-ai/brains/commit/3cb14f04628f57bf91f76f23c267b68e96b819b8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Posts, links, projects and the style guide stored before their types became declarations read correctly before the startup pass repairs their metadata. A read whose stored metadata lacks a field the type now requires takes that metadata from the entity's stored markdown, so gets, lists, searches, import plans and retired-field rewrites find the entity on the HTTP host before the pass runs and on boots that never run it (`brain list`, `get`, `search`, `status`, `sync`, `build`, `operate` and `--startup-check`). Reads write nothing; the startup pass still stores the repaired metadata. An entity whose markdown does not decode either is still left out.

## 0.2.0-alpha.694

### Patch Changes

- [#931](https://github.com/rizom-ai/brains/pull/931) [`d9ae3c0`](https://github.com/rizom-ai/brains/commit/d9ae3c0c2a01634e7302071c0ada0ced17440c12) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Entity listings now order deterministically: after the requested sort, entities that tie list by id, so lists, MCP resource reads, Studio collections and every page under a limit no longer depend on the order the store wrote them. Search results and nearest-neighbor reads with equal scores or distances list by id, then type; ranking is unchanged. Sorts that merge entities from several reads (the book theme strand, conversation memory recalled without a query, publication failures) break their own ties by id too; sorts over one listing keep its order for ties, most recently updated first.

## 0.2.0-alpha.693

### Patch Changes

- [#930](https://github.com/rizom-ai/brains/pull/930) [`d488bf3`](https://github.com/rizom-ai/brains/commit/d488bf3f6dc4c673fd5857a0f22d0f7c0b7db110) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain init /absolute/path` now creates the brain at that path instead of under the current directory; relative targets still resolve against the current directory.

## 0.2.0-alpha.692

### Patch Changes

- [#929](https://github.com/rizom-ai/brains/pull/929) [`96f2deb`](https://github.com/rizom-ai/brains/commit/96f2deb4b263e61d106899994f7e5759bb16c079) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain chat` from the installed package opens the chat REPL. The bundled runtime asked for the terminal interface through an option the app never read, and the app only looked for `--cli` on the command line, which `brain chat` does not carry, so the command booted the brain without its REPL. The bundled runtime now asks the app for the terminal interface directly.

## 0.2.0-alpha.691

### Patch Changes

- [#812](https://github.com/rizom-ai/brains/pull/812) [`dd6b1c7`](https://github.com/rizom-ai/brains/commit/dd6b1c722f7502a7fcfb2915a35dbf578a136298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Switching guest chat on or off builds the site again, so the homepage Ask box appears or goes with the switch. The site rendered the box from a record Web Chat updates on each switch, but builds only followed entity changes, so the box waited for the next content edit or restart. Web Chat now sends the `siteBuildRequestContract` command after updating the record, and the site builder builds every environment it has already built, as it does after a start.

## 0.2.0-alpha.690

### Patch Changes

- [#810](https://github.com/rizom-ai/brains/pull/810) [`ffb6f42`](https://github.com/rizom-ai/brains/commit/ffb6f4213aeb8714012eb8b9550b5c40bacfabff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The organization site keeps its publishing archives out of the main navigation: series, projects, social posts, newsletters and summaries are listed in the footer, so an organization brain with the publishing bundle no longer gets a top bar link for each of them. Social posts are labelled "Social Posts" instead of "Social-posts".

## 0.2.0-alpha.689

### Minor Changes

- [#927](https://github.com/rizom-ai/brains/pull/927) [`da9fe21`](https://github.com/rizom-ai/brains/commit/da9fe213e87876c49b87c8c8bfbb8b8fb6a69415) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each AI provider now reads its own key: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` and `GOOGLE_GENERATIVE_AI_API_KEY`. `AI_API_KEY` and `AI_IMAGE_KEY` are no longer read. Rename them to the variable of the provider your models use; the default chat, image and embedding models are OpenAI's, so for most brains `AI_API_KEY` becomes `OPENAI_API_KEY`. A brain with only the old names stops at `brain start`, naming the variable it needs.

  `brain start` checks every model in `brain.yaml` before boot and names each missing key; a missing image key only turns image generation off. A key only ever reaches its own provider. `brain init` asks for one key per distinct provider and takes `--openai-api-key`, `--anthropic-api-key`, `--google-api-key`, `--model` and `--image-model` in place of `--ai-api-key`.

  Pilot repos: before deploying this version, run `brains-ops migrate:provider-keys <repo>`, then `brains-ops init <repo>`. `pilot.yaml` takes `openaiApiKey` (overrides: `openaiApiKeyOverride`), and deploys pass `OPENAI_API_KEY`.

## 0.2.0-alpha.688

### Patch Changes

- [#913](https://github.com/rizom-ai/brains/pull/913) [`f1a8598`](https://github.com/rizom-ai/brains/commit/f1a8598e56bf95a831e7a8c6f5e84a135ad563e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Atproto is a declarative service: the same brain card, canonical lexicon and projected-entity publishing, Jetstream discovery and did:web documents as before, composed under the plugin id `atproto`.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`a463037`](https://github.com/rizom-ai/brains/commit/a463037af6357b5b5522eac6de45c474608c5543) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Content-pipeline is a declarative service: the same publishing_manage tool, publish and generation contracts, scheduler, Publishing workspace and pipeline widget as before, composed under the plugin id `content-pipeline`.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`f967904`](https://github.com/rizom-ai/brains/commit/f96790476738f514f8a55b7377846f613ac1ced3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Analytics is a declarative service with its traffic-snapshot type, keeping the plugin ids, reports, beacon, daily capture, stored bytes and Studio surface its classes had. The Dashboard widget now registers once every plugin has, as a first-party service's widget does, rather than once the brain is ready. Traffic snapshots are a deliberate exception to metadata being the frontmatter: a read hands back the whole stored document and metadata indexes only the week's title and totals, so the per-day numbers never enter metadata.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`1f6c9ce`](https://github.com/rizom-ai/brains/commit/1f6c9ce49b07ccb75b1f5d32641fed9e579681fb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Dashboard is a declarative service: its page, widgets, console jump palette and assets are served as before.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`7399cd6`](https://github.com/rizom-ai/brains/commit/7399cd68e52860b788018594271a086a2f4866e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Directory sync is a declarative service, keeping the plugin id, tool, jobs, status template, health checks, Studio workspace, startup import, durable export, Git broker connection and replay, and the files it writes that its class had. It reaches the brain's records through the entity mirror and registers its Git and serving work once its own jobs are registered, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`5bf68b0`](https://github.com/rizom-ai/brains/commit/5bf68b0534db51f8b78f6b1755a4b23bfbe21ef3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Contact and quiz are declarative services on the forms engine, keeping the plugin ids, dependencies, routes, pages, alert job, maintenance, Inbox sources, health and stored bytes their classes had. Contact requests and quiz results are a deliberate exception to metadata being the frontmatter, as mail items and traffic snapshots are: a read hands back the whole stored document, and metadata indexes only the title, times, status and alert state (and, for a quiz result, its quiz and whether the taker left an email), so names, email addresses, messages, answers and results never enter metadata.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`56b6f72`](https://github.com/rizom-ai/brains/commit/56b6f72f4d70be89e35fb3d266dcd9e2f81ee256) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio is a declarative service: its editor, workspaces, Inbox follow-ups and jump destinations are served as before, and its grouping definitions type installs as its own plugin, grouping-definitions, when the brain registers its plugins rather than once they have all registered.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`281a9a0`](https://github.com/rizom-ai/brains/commit/281a9a0d73211d99d8809fa16485ce98b1aeaab2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The "Inbound email classification failed" warning names its cause: the model call failed, the decision failed its schema, or the classification was not derived from the mail. No mail content travels with it.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`aaf33cf`](https://github.com/rizom-ai/brains/commit/aaf33cf3b2256e59b1da6b23481adb8b957fc065) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Email-workflows is a declarative service: the same triage, Inbox source, triage list tool and inbound contract as before, composed under the plugin id `email-workflows` with its `mail-item` type. As a deliberate exception to the declared-type pattern, a mail item's metadata indexes only its routing fields and thread position, never its source locator, sender label, organization or requested actions, and a read hands back the whole document as before. The reply-draft type is declared but, as on main, installed in no brain.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`bd9d6c7`](https://github.com/rizom-ai/brains/commit/bd9d6c78f07f76a504d123a933c8b5e030589095) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity data source's detail view reads records of other types at the build's scope, as a fetching source does.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`93f0a1f`](https://github.com/rizom-ai/brains/commit/93f0a1fe68937787813e937f036cb97af02a8498) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class registers a Dashboard widget that draws its declared view, as well as one that draws itself, once every plugin has registered.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`d3354c1`](https://github.com/rizom-ai/brains/commit/d3354c10250f492dbefc7f6f076115ff591953cd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service serves the tool-backed API routes its class served, from its config.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`97d817a`](https://github.com/rizom-ai/brains/commit/97d817aa41b596d088cf8b22f8d53f69b37004d3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class queues a job as its class queued it: scoped and sourced to its plugin, attributed to the call the request names or to nobody.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`339f494`](https://github.com/rizom-ai/brains/commit/339f4944bbdb6de52bcbfbfaaabf31051e805596) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class writes another package's types as its class wrote them, with the attribution its request names and no more.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`77eafa2`](https://github.com/rizom-ai/brains/commit/77eafa2b8ea8fc0db27992402c6d29695e820878) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class runs the jobs its class handled under the types its class registered, on the data its class queued, as the package, so jobs queued before an upgrade or by another package keep running.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`5b16f29`](https://github.com/rizom-ai/brains/commit/5b16f29f0191a6bd83904565c40ee2bcc865e8ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party site builder converted from a class declares where it writes the site the runtime's HTTP host serves, from its parsed config, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`bba2d19`](https://github.com/rizom-ai/brains/commit/bba2d1903931452965d51a0209984f6c117d1b1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class registers the tools its class built as written, with their names, visibility, side effects and success messages, beside the tools its definition declares, each run as its caller.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`578c977`](https://github.com/rizom-ai/brains/commit/578c9770dd85ac3f891036c66ec2f58e118b0be4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service serves the HTTP routes its class served, as written.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`c00807c`](https://github.com/rizom-ai/brains/commit/c00807cbf0a8041b028328948752def068bcd6df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class takes a Studio workspace it registered off Studio when it shuts down, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`e1abb98`](https://github.com/rizom-ai/brains/commit/e1abb98cd2209349f113780afad30fc22c463eac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The test entity service keeps the frontmatter a document carries beyond its type's own, as the real entity service does.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`f6d78cb`](https://github.com/rizom-ai/brains/commit/f6d78cbf96722b21578e1c9b2db4a54d98d0a92c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The newsletter is a declared entity beside declared Buttondown and Resend services: the same issues, templates, data source, generation, subscriber tools, signup route and slot, publishing and auto-send as before, composed under newsletter, buttondown and resend. Scheduled issues now run through the declared scheduled generation, as social posts do, in place of the class's own generate:execute answer: the ten most recent published posts in one batch, read at the newsletter's own grant and queued as the newsletter.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`7241d48`](https://github.com/rizom-ai/brains/commit/7241d48e242c6c48b472c86435058b3ad951591f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service that keeps the plugin id its owned type has installs the type under a plugin id the composer names for it, so a class that registered its type inside itself converts without its service changing id.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`b8e0dd4`](https://github.com/rizom-ai/brains/commit/b8e0dd4dbd45d627143f52eab65d69da4e72bfc7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site section's saved content is read as stored, so a declared type's frontmatter reaches the section's formatter as it did from a class type.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`142da38`](https://github.com/rizom-ai/brains/commit/142da38e25d454bc799a9a8af58b578bf6c65db1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services that read their records parsed by a schema, as their classes did, share one entity service built on their runtime.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`f724a95`](https://github.com/rizom-ai/brains/commit/f724a9510f69b5e669006ed2426baf67afb74d33) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class serves a data source under the id its class gave it in full, such as site-builder's `site:navigation`, as well as under its plugin's id.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`6ccb563`](https://github.com/rizom-ai/brains/commit/6ccb563114cb72956403ba6675b3d541f1c6cbcf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the active jobs and a record as stored, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`b7b54ac`](https://github.com/rizom-ai/brains/commit/b7b54acc3dfbac84f6741d200a0ae8314f2ffc60) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service registers a report the analytics tool answers, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`b31b3c3`](https://github.com/rizom-ai/brains/commit/b31b3c3aae2fb58f33b6d39a1136dd41ae27a94f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service lists the people work can be assigned to, as Studio's class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`f49beb0`](https://github.com/rizom-ai/brains/commit/f49beb0c12d26d1464703046928d9a3244368740) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the AT Protocol projections entity packages registered, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`e1604df`](https://github.com/rizom-ai/brains/commit/e1604dfcd67ed9c4fb25855c293a0358dda3cde5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the attachments other packages provide as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`a4327c1`](https://github.com/rizom-ai/brains/commit/a4327c1910430cc85aa165684c048682643178d2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service queues a batch of jobs and reads its status, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`bd6a170`](https://github.com/rizom-ai/brains/commit/bd6a170606be844c89e98aac77418b0dd740d607) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service broadcasts an event on its typed channel as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`0575f9f`](https://github.com/rizom-ai/brains/commit/0575f9f9da5e6d62853ba2d9bdbf51ed53197a26) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service lists the brain's channel descriptors, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`ddc2338`](https://github.com/rizom-ai/brains/commit/ddc23386daa910e9b1c85392a6645533742ad611) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service derives the console surface strip for a caller from the registered web routes, as Dashboard's class did, without reaching the route table.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`01b1a18`](https://github.com/rizom-ai/brains/commit/01b1a182788e9a66e39aad8cfebd86fdbe50cacc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service registers the section templates its config defines under each one's namespace and generates content as its class asked, with the tool call's caller or its own grant.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`751b4ba`](https://github.com/rizom-ai/brains/commit/751b4ba2af55aaa7968619ddd610a3cd4bf23cfe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service queues another package's job through its contract as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`89a1788`](https://github.com/rizom-ai/brains/commit/89a178832013147a7ff78c438dcaa2259d4e5fc3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service deletes a record as its class did through the entity service.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`9d078dc`](https://github.com/rizom-ai/brains/commit/9d078dc9f37b56b16e002b4e864ffa0af589201e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service names a record as its type's adapter names it, as Studio's class did, without reaching the adapter.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`01763ae`](https://github.com/rizom-ai/brains/commit/01763aec732b016e279d0a65b304098ece9aec77) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads a type's hierarchy and config and parses a document, as Studio's class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`9a41d59`](https://github.com/rizom-ai/brains/commit/9a41d59cb6b9d652eae828495f4aa4ebf9ebbb1a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service advertises its URLs in the brain's endpoints, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`3c36b7d`](https://github.com/rizom-ai/brains/commit/3c36b7d4c5ea8b455659aaef8a9d9a0af0d661dc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service checks the entity action policy for a caller as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`c3b596c`](https://github.com/rizom-ai/brains/commit/c3b596c8038a88fc229df1b5f754ed8dad79f4e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class reads the site's entity display, which names each type's page, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`8741e00`](https://github.com/rizom-ai/brains/commit/8741e007521984f09d59cc9727bff35a85640b3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service mirrors the brain's records to files across every type, with the export ledger and the bulk coordination, as directory-sync's class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`8164c05`](https://github.com/rizom-ai/brains/commit/8164c05977169ca377418d9ae7ec9aba5b7b601c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads what a type's adapter says of its records, as Studio's class did, without reaching the adapter.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`6710dd6`](https://github.com/rizom-ai/brains/commit/6710dd6fbe54649fccdf4b4a33de121b8de9c7bc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service finds the brain's git broker and its checkout, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`9d855a1`](https://github.com/rizom-ai/brains/commit/9d855a1571e9f425d250dfa47f83be700f4d06fb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio keeps grouping fields valid on the types that contribute groupings, as its class did; no other type can be guarded this way.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`7ee8fd8`](https://github.com/rizom-ai/brains/commit/7ee8fd8096b70d4fc3990a11aa3ff787d48863e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio, as a first-party service, reaches the brain's groupings as its class did; no other package can.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`85a8711`](https://github.com/rizom-ai/brains/commit/85a87116901521bd9dd42aa1ec1442821de6fff3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads whether another plugin is installed, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`64e9385`](https://github.com/rizom-ai/brains/commit/64e938548ca553f8af89ada6105e99059ed29a7f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service offers its Inbox follow-ups under its plugin id, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`030c45b`](https://github.com/rizom-ai/brains/commit/030c45b8f0094e370a1e4ccf1fcedc4c15e21647) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service tells the shell whether its startup import is still pending once every plugin has registered, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`adb9f08`](https://github.com/rizom-ai/brains/commit/adb9f086006bdc0117a260f18352af5181d68efe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class registers its agent instructions again when what they say changes, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`0329b35`](https://github.com/rizom-ai/brains/commit/0329b35d3bee97784965fcd95c9fbf3589d2cc77) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class reads a job's status and the recent jobs of its types, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`6bffd3e`](https://github.com/rizom-ai/brains/commit/6bffd3e0b558ed240fc1b67dbf71bf78e9bdc4c6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service stops hearing a channel when it asks, as its class unsubscribed.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`908c123`](https://github.com/rizom-ai/brains/commit/908c12372046007808a58efbb007bc15e787575b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service offers an Inbox source, resolves an editable prompt, counts records and knows whether it runs in a job worker, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`ca2b279`](https://github.com/rizom-ai/brains/commit/ca2b2795d03b29c6572cb35bbcc94027731f5de0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class asks the bus as its class did, from setup too: requests, commands and gathered answers, as the package.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`32fa179`](https://github.com/rizom-ai/brains/commit/32fa179bf17ede1a61aff418644125718f6aafb6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reports its operational health under its plugin id, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`a88c79a`](https://github.com/rizom-ai/brains/commit/a88c79ace67822d81499e48993d2f9a890bc16e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the plugin id it installed under, as its class read its own id.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`8ee1d3c`](https://github.com/rizom-ai/brains/commit/8ee1d3cdee84db677375f34eaea86b571be2919f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the brain's readiness, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`0e4d8f5`](https://github.com/rizom-ai/brains/commit/0e4d8f5c831dcc16ccf18e1cdabd3c08b4c1485e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service's recurring checks are taken off when it shuts down, as contact's and quiz's maintenance checks were; analytics' traffic capture and the unified Inbox's daily digest, whose classes left theirs registered, now release theirs too.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`dc80453`](https://github.com/rizom-ai/brains/commit/dc80453f4eb764db9cb0375047826a28001ee44a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service finishes its registration after its own job handlers are registered, as its class's onRegister did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`a4aefc5`](https://github.com/rizom-ai/brains/commit/a4aefc520ce2228ef5433b3c6da5a4dad9717637) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service hands its own analytics reports the read-only entity service, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`d5b8a3c`](https://github.com/rizom-ai/brains/commit/d5b8a3c53944b8aef2f2a209c2a6dc837e312c1d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service retries work a refusal must not lose as its class did, stopping when it shuts down.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`a949f7e`](https://github.com/rizom-ai/brains/commit/a949f7e253af1bc45c6bb1cbd07203193b795759) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the app's metadata, whether it serves HTTP, and the brain's public skills, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`6623053`](https://github.com/rizom-ai/brains/commit/662305324f06b29a58fc1a25ed6399f9ec6077e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reaches its internal runtime from its setup and its jobs and routes slots, so a service converted from a class builds what its class built at registration where its class built it.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`75980e2`](https://github.com/rizom-ai/brains/commit/75980e2ea03ceb582262dd7eec6ed3cbcf00b40d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service saves uploads to the shared store and finds their promotion handler, as Studio's class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`a7e2f1f`](https://github.com/rizom-ai/brains/commit/a7e2f1ffc2563d5590a75c87b66d029fda678cc9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party site builder converted from a class reads the site's preview URL, its local URL and whether links prefer it, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`210c6e7`](https://github.com/rizom-ai/brains/commit/210c6e780a1f7146df046fb9e771a414cc155ee5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the brain's theme stylesheet for the pages it serves, as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`7985951`](https://github.com/rizom-ai/brains/commit/7985951eb4516f3fb7ad489d5eacfa6b4680fb39) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service writes a record whether or not it is stored yet, as its class did through the entity service's upsert.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`7e8a80e`](https://github.com/rizom-ai/brains/commit/7e8a80e728011fe76e5772a2e600afe4ec206660) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party site builder converted from a class reads the brain's view templates and resolves a section's content through a template as its class did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`243963f`](https://github.com/rizom-ai/brains/commit/243963fd87eab99c6078c638fdc61fccd99f907c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The site builder is a declarative service: the same tool, build job, resources, navigation data source, templates, route contracts, Studio workspace, Dashboard widget and served directories as before, composed under the plugin id `site-builder`.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`d0d2a0c`](https://github.com/rizom-ai/brains/commit/d0d2a0cc1c98d149edb3e841759fc81219b26877) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site-content is a declarative service: its type installs as its own plugin, and it stores, reads and generates site sections as before.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`2b7d25d`](https://github.com/rizom-ai/brains/commit/2b7d25d8ed4a3bbffa1dd968467600d9873bb26c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stock photos are a declarative service: the same tools, job and writes as before, composed under the plugin id `stock-photo`.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`3abbf16`](https://github.com/rizom-ai/brains/commit/3abbf1641c9fe369ebcfd5dc0fd83f571fc12870) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party declared type can keep its stored document as its read and derive its metadata from part of its header, as an entity plugin class did; mail items use it.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`0e14ba7`](https://github.com/rizom-ai/brains/commit/0e14ba775b3f324c7308ba88e3170107d1f542ee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party stored-document type can read its document as written, byte for byte, and still read a document whose header does not parse, as an entity plugin class's adapter did.

- [#913](https://github.com/rizom-ai/brains/pull/913) [`0909d53`](https://github.com/rizom-ai/brains/commit/0909d53bc09cfd931d301000fdd36cc3990f0d58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The traffic-by-entity report orders pieces with the same pageviews by type, then id, so its order and its limit no longer depend on when the store wrote them.

## 0.2.0-alpha.687

### Patch Changes

- [#925](https://github.com/rizom-ai/brains/pull/925) [`46f36c5`](https://github.com/rizom-ai/brains/commit/46f36c5d40114a2a3bc308e63c2b37de8176a6cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain upgraded past the release that made declared types read their frontmatter as metadata no longer fails its first sync from git. Startup brought stored rows up to their types only after directory sync had begun planning its import, so a row the old entity class wrote, such as the style guide, could not be read and the whole initial sync failed; ready-state defaults were then skipped until the next start. Stored rows are now reconciled before the import is queued.

## 0.2.0-alpha.686

### Patch Changes

- [#923](https://github.com/rizom-ai/brains/pull/923) [`8332410`](https://github.com/rizom-ai/brains/commit/8332410945fa20a7b634d649196233a85c11478e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared entity Inbox refuses to open or act on an item for an operator below admin, before the type's own detail or action runs.

## 0.2.0-alpha.685

### Patch Changes

- [#922](https://github.com/rizom-ai/brains/pull/922) [`4cda4e8`](https://github.com/rizom-ai/brains/commit/4cda4e8faf965db86f81f0cb7f2ac38cfe2d747c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The MCP `chat` and `confirm` tools reply with the brain's answer, its conversation handle and handles to what it wrote, without the turn's raw tool results. A question that searched many notes could return 60–100 KB of search output beside a few paragraphs of answer, which MCP clients such as the Claude app reported as a failed call. A confirmed write now records its result the way any turn does, so its reply names the saved entity and a job it started is followed like any other.

## 0.2.0-alpha.684

### Patch Changes

- [#921](https://github.com/rizom-ai/brains/pull/921) [`4a34334`](https://github.com/rizom-ai/brains/commit/4a34334821c55487e9f4fc2481240c8b741ffaba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio creates a missing singleton of a declared type, such as a deleted style guide, under its type's id again instead of refusing it.

## 0.2.0-alpha.683

### Patch Changes

- [#920](https://github.com/rizom-ai/brains/pull/920) [`0018a6e`](https://github.com/rizom-ai/brains/commit/0018a6e18c9c76410a053373b63781d32f0c3802) Thanks [@yeehaa123](https://github.com/yeehaa123)! - After an upload with no answer of the brain's own to save, "save it" saves the newest upload as itself: the upload refs name that save as a call candidate, as they name the prior response and the save of several attached files.

## 0.2.0-alpha.682

### Patch Changes

- [#919](https://github.com/rizom-ai/brains/pull/919) [`1238960`](https://github.com/rizom-ai/brains/commit/1238960bf6003140d4bcf8661cb5dba3468ffbbe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Posts, decks, docs, notes, projects, prompts, social posts, wishes and playbooks report the frontmatter their entity plugin classes declared again, so Studio's editor fields and the Obsidian vault's templates and fileClasses show those headers as before their conversion: no generation error or stated slug fields, and a playbook's status, audience and completion mode optional with their defaults.

- [#919](https://github.com/rizom-ai/brains/pull/919) [`8e63733`](https://github.com/rizom-ai/brains/commit/8e637337bdf382bb4d1b9352c0e9c2281194692a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party declared type can state its file header as its frontmatter schema when its metadata holds more, as its entity plugin class declared it.

## 0.2.0-alpha.681

### Minor Changes

- [#864](https://github.com/rizom-ai/brains/pull/864) [`5553517`](https://github.com/rizom-ai/brains/commit/5553517d73c6736750f9c51e5664f5f6055691ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain.yaml` takes `imageModel`, the model that generates images as `provider:model`. An `openai:` or `google:` model uses the provider's key; a `local:` model runs on the model runtime's OpenAI-compatible images API at `modelRuntime.url`, with no image provider key. A brain can generate images when its image model's provider is available, rather than whenever an OpenAI or Google key is set.

## 0.2.0-alpha.680

### Patch Changes

- [#786](https://github.com/rizom-ai/brains/pull/786) [`212e346`](https://github.com/rizom-ai/brains/commit/212e34652bb525cab2a0f9eb0812f9caa288f413) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain.yaml` takes `embeddingModel` to choose the model that builds the semantic index: `openai:text-embedding-3-small` (the default) or `openai:text-embedding-3-large`. The index records the model, dimensions and prompt revision it was built with; at the next start after `embeddingModel` changes, the brain drops the index, re-embeds every entity with the new model, and holds chat until the rebuilt index is ready. Existing indexes are read as `text-embedding-3-small` and are kept. A `provider:` prefix on `model` is now kept, and a text or embedding model of an unknown provider, or an embedding model without a profile, fails config validation instead of falling back to Anthropic. Guest pricing covers `text-embedding-3-large`, and embedding usage is logged under the configured model.

  An embedding that failed for good, for example during a provider outage longer than the job retries, is retried at the next start instead of being skipped until its content changes; restarting the brain after an outage completes its index.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`b499285`](https://github.com/rizom-ai/brains/commit/b499285fb57de69674e99ab49617297ea6a0b381) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Embedding jobs are claimed ahead of default-priority jobs, so slow derivations such as FAQ or topic passes no longer hold the search index, and with it chat, behind them.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`24eabe5`](https://github.com/rizom-ai/brains/commit/24eabe558ce1e078afd67b42cc4b79c454fec15f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - FAQ capture and reconcile jobs pass the job's abort signal to their model calls, so a job past its execution deadline stops instead of ignoring cancellation. Before, a slow model call held the worker past its grace period, the worker restarted itself, and three such restarts in an hour stopped the brain.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`b0cc6e4`](https://github.com/rizom-ai/brains/commit/b0cc6e41d1e84468bd3c8536796bc95a2fdea856) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `embeddingModel: local:embeddinggemma-2:270m` indexes with Google's EmbeddingGemma 2 from a model runtime next to the brain: any server with the OpenAI-compatible `/v1/embeddings` API at `modelRuntime.url` in `brain.yaml`, such as Ollama (`ollama pull embeddinggemma-2:270m`). Queries and documents are framed with the model's retrieval prompts, documents carry their title, and long documents are chunked within the runtime's default 2,048-token context. A `local:` model without `modelRuntime.url` fails config validation. Bare `llama`, `mistral`, `phi-` and `qwen` model names now resolve to the `local` provider.

  Guest turns price embeddings from the local model runtime at zero.

  `local:nomic-embed-text:v1.5` is also supported, with its `search_query:`/`search_document:` prefixes.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`d288c2e`](https://github.com/rizom-ai/brains/commit/d288c2e8f2f94dd71a9d361c80f7d64fef8eae81) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `model: local:<name>` runs the brain's agent on a text model from the model runtime, over its OpenAI-compatible `/v1/chat/completions` API; a local text model without a model runtime URL fails config validation. Runtime model tags keep their colon (`qwen3:4b`), and evals run `local:` models without an API key.

  Object generation on a local text model sends its JSON schema to the runtime, which constrains the output to it.

  `brain start` no longer requires `AI_API_KEY` when `brain.yaml` names `local:` models for both `model` and `embeddingModel`.

  `reasoningEffort` in `brain.yaml` reaches local text models as the runtime's `reasoning_effort`; `reasoningEffort: none` turns a model's thinking off.

  A local text model thinks while it chooses its tools and answers a tool result without thinking; on a runtime that generates about 20 tokens a second this removes most of a turn's answer time. Its searches return five hits of at most 800 characters each instead of ten of 3,000, so the model reads results in seconds.

  `answerModel` in `brain.yaml` names a `local:` model that writes while `model` chooses the tools: it answers tool results and runs text and object generation, such as background derivations, so a reasoning model makes the calls and a fast one writes. The deploy pulls it with the other local models.

- [#786](https://github.com/rizom-ai/brains/pull/786) [`1b68a6a`](https://github.com/rizom-ai/brains/commit/1b68a6aca508ce1b8bbfe2368ef28fc73f20123b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain opts into a local model runtime by naming a `local:` model in `brain.yaml`; every other brain deploys as before. For such a brain, the generated Kamal deploy pulls its local models into `/opt/brain-models` before Kamal starts it, runs a `models` accessory (`ollama/ollama:0.40.11`) beside it, and passes `MODEL_RUNTIME_URL`, which the brain uses when `brain.yaml` sets no `modelRuntime.url`. Fleet users opt in with `embeddingModel` in the registry. Deploy configs generated before the accessory are reconciled on rerun.

  The `models` accessory serves a 32,768-token context, so a local text model receives whole agent prompts.

## 0.2.0-alpha.679

### Patch Changes

- [#890](https://github.com/rizom-ai/brains/pull/890) [`49fb143`](https://github.com/rizom-ai/brains/commit/49fb143c3ee53c1b89d9b22d0680bccd937ebed7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_create` and `system_update` set only the fields a person may edit: every frontmatter field but those a schema marks as the brain's own record (`studioWidget: "provenance"` or `"hidden"`), the same marks by which Studio shows a field read-only or leaves it off its form. A field the brain keeps for itself, such as an agent's card id or a file's processing state, is refused with the fields that can be set. For an OpenAI model, both tools are now strict: the model writes field changes as a list of `{ name, value }`, each typed as the entity types declare the field, and `null` removes a field on update.

  An entity type can also declare fields it takes only on create, such as where a deck's slides break: `system_create` accepts them with the editable fields, and `system_update` does not.

- [#890](https://github.com/rizom-ai/brains/pull/890) [`e1ec0d2`](https://github.com/rizom-ai/brains/commit/e1ec0d28f3fdecfbea3acb6c3c695017cf5b669d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An OpenAI model is held to each tool's input schema in strict mode, so a call cannot leave out a required field or carry one the tool lacks. The brain derives the strict form from the tool's own schema: every object closed, every field listed, and a field the caller may leave out accepting `null`, which the brain drops before the tool's schema validates the call. A tool that takes a map of any keys, such as an entity's frontmatter fields, is sent as before.

## 0.2.0-alpha.678

### Patch Changes

- [#916](https://github.com/rizom-ai/brains/pull/916) [`101ca06`](https://github.com/rizom-ai/brains/commit/101ca06a42e5b81cdfbb46d0ffbdd4ec3cef76d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking a saved contact something by the name you call them ("ask Yeehaa about …") reaches that saved contact. `agent_call` resolves a saved contact by its name, and asks which one when two share it. Its description no longer gives real brains' domains as example ids, which the model had copied into live calls to those brains.

- [#889](https://github.com/rizom-ai/brains/pull/889) [`f0b45c9`](https://github.com/rizom-ai/brains/commit/f0b45c9db5be96f5b580c684f77e111386b4f3d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain runs on AI SDK 7 with the 4.x OpenAI, Anthropic and Google providers. Structured output uses `generateText` with an `output` setting in place of the deprecated `generateObject`, and system prompts are passed as `instructions`.

## 0.2.0-alpha.677

### Patch Changes

- [#899](https://github.com/rizom-ai/brains/pull/899) [`f4fd3b6`](https://github.com/rizom-ai/brains/commit/f4fd3b6fb8333a2f2e61cf71a4309c5db1928650) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The runtime hosts HTTP itself. The webserver interface is gone: the shell starts the one HTTP listener before initial sync, where a brain served HTTP before (a brain whose bundles include `web`, or a brain definition with an interface; never an eval run, a worker or a one-shot CLI command), and stops it before the plugins whose routes it serves. Every route, health endpoint, static and preview page, cache header and port a brain serves stays the same, and the host keeps the `webserver` name it had: its daemon is still `webserver:webserver`, and the Site and Preview endpoints and tool-backed API routes still name `webserver`. `/health/operate` lists that daemon right after the shell's own daemons rather than among the interfaces.

  brain.yaml configures the host with top-level `port`, as before, and a new `http` section: `enabled` (default: whether the selected bundles include `web`), `preview` (default: whether a site builder runs), `hostname`, and `productionDistDir`, `previewDistDir` and `sharedImagesDir` for a site no site builder writes. Preview shares the production port, chosen by the request's host. A site builder's own output directories are now the ones served, so a brain that moves them no longer needs matching webserver directories; an `http` directory that names another one is refused at start.

  `plugins.webserver`, and `webserver` in `add` or `remove`, are refused with where their settings went: `productionPort` is `port`, `enablePreview` is `http.preview`, the directories and `hostname` are under `http`, and `add: [webserver]` is `http.enabled: true`. `previewPort` and `apiPort` bound nothing and have no replacement. A brain definition's `deployment.ports.production` is now the port the brain listens on, as it was already the port its local links named.

  A brain started on a port another process holds names the port again and says another brain may be running there. The hint had stopped appearing when Bun began reporting a taken port as "Failed to start server. Is port N in use?".

## 0.2.0-alpha.676

### Patch Changes

- [#910](https://github.com/rizom-ai/brains/pull/910) [`85bfc36`](https://github.com/rizom-ai/brains/commit/85bfc36f1df35fc782fccda691e373078ed86c7f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declared packages publish to a typed channel: `messaging.publish(channel, payload)`, with the channel declared once by `defineChannel(name, schema)`, which `@rizom/brain/services` and `@rizom/brain/entities` now export with its `Channel` type. The payload is typed by the channel, so a wrong one is a type error, and it is parsed by the channel's schema before it is sent; one the channel refuses throws and nobody hears it. The `publish({ topic, data })` form is removed.

## 0.2.0-alpha.675

### Patch Changes

- [#907](https://github.com/rizom-ai/brains/pull/907) [`595e3e9`](https://github.com/rizom-ai/brains/commit/595e3e9abc8603550fd0ef6aab4849d1f428e1a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An action item can be moved or noted from chat by the title people call it, not only by its id. When two visible cards share the title, the tool asks which one instead of guessing.

- [#902](https://github.com/rizom-ai/brains/pull/902) [`e9519d8`](https://github.com/rizom-ai/brains/commit/e9519d8dea9865db0992c54118d82db95dc13487) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A post or social post generated from the terminal chat is saved again. The terminal now names its operator as the speaker of each turn. Without one, the turn ran as the brain's own agent, and since posts and social posts became declarative, their queued generation was refused at that agent's public level.

- [#904](https://github.com/rizom-ai/brains/pull/904) [`ba8a3ab`](https://github.com/rizom-ai/brains/commit/ba8a3abb3452faad1205271c0081c9e66721c842) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Editing a social post's text works again, through both edits and a full replacement. Since social posts became declarative, every edit was refused as an "invalid content replacement": the check asked the file to state a slug the brain derives from its platform and title. A declared type's replacement is now checked as its file will be stored, and an edit of its body keeps the stored metadata.

- [#906](https://github.com/rizom-ai/brains/pull/906) [`64ab1df`](https://github.com/rizom-ai/brains/commit/64ab1df53f579a8f97d29e6ce2d2c53393d62874) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking which parts of the site would get new content now plans it with a dry run, and the plan names each section it would generate. Before, a dry run reported only a count, and the model listed the stored site content instead.

## 0.2.0-alpha.674

### Patch Changes

- [#901](https://github.com/rizom-ai/brains/pull/901) [`cc76890`](https://github.com/rizom-ai/brains/commit/cc768909f4bca365f6d913d54ecd70acd7a16681) Thanks [@yeehaa123](https://github.com/yeehaa123)! - EPUB exports now escape apostrophes and the book's language as XML, so a title or language holding a quote can no longer break the package's markup.

## 0.2.0-alpha.673

### Patch Changes

- [#897](https://github.com/rizom-ai/brains/pull/897) [`8b80bb2`](https://github.com/rizom-ai/brains/commit/8b80bb2dba3f3e00cf51f4e50faf356ff4f27a7c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connecting or dismissing an agent sighting in the Inbox no longer overwrites a card refresh that lands at the same moment; the action fails and asks to reload instead.

## 0.2.0-alpha.672

### Patch Changes

- [#887](https://github.com/rizom-ai/brains/pull/887) [`980d848`](https://github.com/rizom-ai/brains/commit/980d848018657b5b2899d287b7ce609537e0db69) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A2A is a declarative interface. It serves the same Agent Card, agent directory and JSON-RPC endpoint, registers `agent_call`, answers network asks and Studio calls, verifies and signs peer requests, and keeps the same public-ask allowance. A brain.yaml that still sets the removed `trustedTokens` or `outboundTokens` is refused with the same instruction, now reported as an invalid `a2a` config.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`7628605`](https://github.com/rizom-ai/brains/commit/762860543289a760e5aaf83298f0c1b4e2f5d53f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Chat (Discord and Slack) is a declarative interface. It routes messages, approvals, cards, job progress and tool statuses as before, and keeps uploads in the runtime's shared upload store. The per-platform upload stores it kept before July 2026 are retired: chat deletes `data/discord-chat/uploads` and `data/slack-chat/uploads` at startup, and their old URLs, `/api/webhooks/chat/discord/uploads` and `/api/webhooks/chat/slack/uploads`, now answer 404.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`8edffc1`](https://github.com/rizom-ai/brains/commit/8edffc1484b5de1bdfa381a495d1bac3adbb1b08) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The terminal chat (`--cli`) is a declarative interface. It registers under the plugin id `cli` with its daemon `cli:cli`, answers in the same `cli` conversation as the local administrator, numbers and confirms approvals as before, and shows job progress and completions apart from replies.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`da7b0fe`](https://github.com/rizom-ai/brains/commit/da7b0fe7c875953d22a3ca544eb260bd73163b49) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Email is a declarative interface. It registers the same email channel, sends through Resend when it is configured (in background jobs too), listens on the IMAP mailbox as `email:email`, answers source reads for Admins, and keeps reading the IMAP cursor and source locators it stored before.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`056e266`](https://github.com/rizom-ai/brains/commit/056e266a2615cab356efee2ed2dfd4763795127c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party interface converted to a declarative definition can register the channels and senders its class registered, in the worker as well, answer the first-party contracts its class answered, ask other packages' contracts, keep the runtime state its class stored, and leave out a daemon its config does not call for.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`2c3f156`](https://github.com/rizom-ai/brains/commit/2c3f15690e6a2d5324a3579a996fce8d649f23f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party chat interface converted to a declarative definition writes the runtime's shared upload store, can retire an upload directory nothing reads any more, gathers answers, reads the brain's spaces and site URLs, records shared-space conversations, and renders, edits and routes job progress and tool statuses as its class did. The runtime's upload registry can delete a retired namespace's uploads directory and nothing beside it.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`426cbdd`](https://github.com/rizom-ai/brains/commit/426cbdd040a18111351b0fe95ba61893bfa7aa92) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party interface converted to a declarative definition can run work once the brain is ready, read the brain's character, anchor profile, profile kind, public skills and public tools, and read entities at the scope each call names, as its class did.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`f6ff867`](https://github.com/rizom-ai/brains/commit/f6ff867ed1d0dae359ee05c40fcde303ef0a2ec7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party interface converted to a declarative definition can serve the HTTP routes its class served as written, register the tools its class registered under their names, build the protocol-only registration the eval harness uses, and read the brain's deployment, plugins, auth backend, MCP service and permission levels, advertise its endpoint and way in, and hear a typed channel.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`d3dea47`](https://github.com/rizom-ai/brains/commit/d3dea47c620f133db2f958221364b831b7ced54f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party interface converted to a declarative definition can keep the plugin id its class had, as converted entity and service packages already do, so its daemons and the names derived from its id stay the same. A package of several message interfaces keeps none.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`4c2d7db`](https://github.com/rizom-ai/brains/commit/4c2d7db4b4d73e98181de75c0e2597457ec4e5d3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party interface converted to a declarative definition reaches the brain's agent, its conversations and its anchor check through an internal runtime, keeps the daemon its class registered, and can run the message coordination its class inherited, sending job progress and completions through a transport it declares. The public interface contract is unchanged.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`d2486c4`](https://github.com/rizom-ai/brains/commit/d2486c4f6ccb6ade6f197a760975aa0ace90d11c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party interface converted to a declarative definition can read whether guest turns can run, the brain's app info, theme and preview URL, the route a role names, an Inbox source and a job's status, read, list, rename and delete conversations, report an operational health check, and compose a Studio workspace as its class did. Services and interfaces share one first-party Studio binding.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`c4eb83d`](https://github.com/rizom-ai/brains/commit/c4eb83d74bc412241ae32b03cae56d9f6a8bb1ce) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain definition's interface entry builds its plugins with a factory, as a capability entry does, so an interface declared as a package definition composes beside the remaining interface classes. The internal `InterfaceConstructor` type is gone.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`73b6653`](https://github.com/rizom-ai/brains/commit/73b6653a7d35b56ee64fb2bcd8578f0f5b6b1546) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain.yaml config that a first-party package converted to a declarative definition refuses is reported under the plugin id its class had, the key the brain.yaml names (`Invalid plugin config for email at imap.port`), as before the conversion, instead of under its package-scoped name. This also corrects the wording for the packages converted earlier in this release line (the schema-only entities, small services, publishing entities and auth-dependent services), which reported their package-scoped name.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`439c65c`](https://github.com/rizom-ai/brains/commit/439c65c8e58112d1f0a14c5164a9600e7ae734f8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - MCP is a declarative interface. It registers the same chat and confirm tools, serves `/status` and `/mcp` on the shared host over HTTP or the process's own stdio, advertises the same endpoint and way in, resolves caller permissions as before, and builds the same protocol-only registration for `--mcp-basic` evals.

- [#895](https://github.com/rizom-ai/brains/pull/895) [`c180a5b`](https://github.com/rizom-ai/brains/commit/c180a5b0cef2c8a8fc7ab77af889fabaa536a569) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A quiz result keeps its quiz's title, so after a directory-sync import or restore it is still listed under that title instead of the quiz's id.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`2d06950`](https://github.com/rizom-ai/brains/commit/2d06950c78f2af990cd1fdba7465901e6570f3f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Scheduled maintenance lives in the scheduler package. The guest-retention and web-chat guest-maintenance cycles run, report health and stop exactly as before.

- [#896](https://github.com/rizom-ai/brains/pull/896) [`10f27e8`](https://github.com/rizom-ai/brains/commit/10f27e82120ee5a69f903214c5dac568c85e1816) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Confirming `agent_connect` or `agent_set_trust_level` over MCP works: the confirm call no longer answers "No pending … confirmation found". A tool called over the plugin tool bus, as MCP calls it, is now the instance the plugin registered, so a confirmation it handed out is still pending when its confirm call arrives; before, each call built the plugin's tools afresh.

- [#887](https://github.com/rizom-ai/brains/pull/887) [`4364e83`](https://github.com/rizom-ai/brains/commit/4364e8343764d3756625aeee92e81ea4f05ec0bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Web chat is a declarative interface. The Ask page, chat API, guest chat, uploads, streamed replies, job progress and tool statuses, the guest monitor in Studio and the guest-maintenance cycle work as before.

  Web chat's `guest` setting stays unset when a brain leaves it out: unset still means guest chat is off with the owner's switch available, as before, and is now told apart from `false` in the parsed config rather than from the raw input. The canonical route manifests now list web chat's six guest API routes, which a running brain already served once web chat registered.

## 0.2.0-alpha.671

### Patch Changes

- [#891](https://github.com/rizom-ai/brains/pull/891) [`c4dd7d8`](https://github.com/rizom-ai/brains/commit/c4dd7d8142917fda15b3174a5c5ef98afe42e411) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Starting a playbook or moving one to its next step lists only the other runs of that conversation, as `status` already did. Before, it listed every playbook run in the brain, including other people's conversations.

## 0.2.0-alpha.670

### Patch Changes

- [#886](https://github.com/rizom-ai/brains/pull/886) [`6c32238`](https://github.com/rizom-ai/brains/commit/6c322386ff6612a5103b842cb59a2fb269a475af) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A question asked in one language now finds writing saved in another. Matches across languages score lower, so a Dutch question about English posts could clear the relevance threshold only on a loosely related topic and report that nothing was written. Search now also runs with the question translated into the language the saved content is in.

- [#857](https://github.com/rizom-ai/brains/pull/857) [`b48235b`](https://github.com/rizom-ai/brains/commit/b48235b1589bfcfe46398086b35a678ae0ac7863) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Public forms on a brain's site now run on one engine, and their submissions become the brain's own records. The contact form runs on it unchanged in its paths, copy and `?topic=` prefill, with two changes: contact requests are kept until the owner deletes them (the one-day expiry, the record and byte caps and the daily deletion are gone, and the form says a note is kept until it has been dealt with), and the owner's alert carries the request, each field under its label, with Reply-To the sender. Requests stored before keep working. The notifications contract and the email transport gain an optional `replyTo`.

  A brain with a site can define forms in its content: a `form` entity, in the site bundle, holds a definition with steps of text, email, long-text, single-choice and multiple-choice fields, optional scored dimensions, its own limits and alert switch, and translations served at `/<lang>/<path>`. The package whose records a form produces serves it: contact for `contact-request`, and the new `quiz` capability (`add: [quiz]`) for `quiz-result`, a restricted record of each quiz taken that keeps the answers and results as the taker saw them, filed under its quiz, and an Inbox to-do only when the taker left an email. A multi-step form works without JavaScript and shows one step at a time with it; a scored form's thanks page shows its results through an opaque receipt.

  Web routes may match by claim, per request, after exact and prefix routes; the site builder asks plugins for the pages they add to each build; and the site atlas finds the contact form by a new `contact-form` route role.

## 0.2.0-alpha.669

### Patch Changes

- [#882](https://github.com/rizom-ai/brains/pull/882) [`c945bbe`](https://github.com/rizom-ai/brains/commit/c945bbe7d5b3295bab4739ce0fe9d89f1b6d560d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admin is a declarative service. It composes the same Administration workspace, with its People, Invitations, Peers and Audit tabs, aliases and badge, once every plugin has registered, and shows the same expiring-invitations widget, both read from the brain's auth backend. The canonical brain composes it under its class plugin id, `admin`.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`627e737`](https://github.com/rizom-ai/brains/commit/627e7374b002c79b611294026cd81e12a1b10bb1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service's tool can keep the bare name its class registered it under, such as `playbook_manage` or `inbox_list`, rather than one prefixed with the service's id, so agents, evals and the brain's own turn handling keep calling it by that name. The public `defineTool` still prefixes every tool.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`0e9c371`](https://github.com/rizom-ai/brains/commit/0e9c37109a1f724e8d9d2d25f991984e3f9adfb7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Playbooks are a declarative service that owns the playbook type. The `playbooks` capability installs both plugins it always had, `playbook` and `playbooks`; the separate `playbook` capability is folded into it, and a brain.yaml that still adds or removes `playbook` is warned about and otherwise ignored. A playbook is stored, updated and exported byte for byte as before, including the defaults it states for an unstated status, audience and completion mode, and onboarding's bundled playbooks seed as before. Stored runs, `playbook_manage`, the agent's context and actions, lifecycle starters and the `playbooks:goalCheck` eval are unchanged; a failed `playbook_manage` call keeps its message and now also carries its code.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`8410307`](https://github.com/rizom-ai/brains/commit/84103072596c3110bdea2b0ae9f68151385bc1b5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the auth backend the brain bound through its internal runtime, when it asks, as its class read `context.auth.get()`; a brain without auth-service has none.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`a38fce9`](https://github.com/rizom-ai/brains/commit/a38fce9f7caf84cb066ea69a89ac339e9f942b03) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class keeps reading and writing the runtime state its class stored, under the namespace the class named, through its internal runtime, so the playbook runs stored before the conversion are the ones it reads after.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`b9e7e0e`](https://github.com/rizom-ai/brains/commit/b9e7e0e995136f085ac83777e353a890c3092a25) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class registers the eval handlers its class registered, under its plugin id, through its internal runtime, so the plugin evals that name them, such as `playbooks:goalCheck`, keep running them. A worker registers none.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`748d9ae`](https://github.com/rizom-ai/brains/commit/748d9aefc48b905359f04fcb02ff68c135452c94) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reaches its internal runtime from its tools, Dashboard widgets and Studio workspaces as well as from its subscriptions, so a service converted from a class can read what its class read while building what it serves.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`5ff8718`](https://github.com/rizom-ai/brains/commit/5ff8718130828bb97f269dc368e94e6b0336b68a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service answers a first-party contract that every owner answers and the asker gathers, such as `agent:context:request`, through its internal runtime, beside the other packages that answer it, as its class did.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`7ab4195`](https://github.com/rizom-ai/brains/commit/7ab419520b7e819e74560c558e68f790eef562c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service reads the Inbox through its internal runtime, as its class did: the sources other plugins registered and the follow-ups their destinations resolve for an item, without registering any.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`0d3a9d1`](https://github.com/rizom-ai/brains/commit/0d3a9d164bdafb297697f9562d536cd30a298d71) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service asks the brain's judge for a bounded verdict and searches the brain at the scope each call names through its internal runtime, as its class did, so a playbook's goal check keeps judging a run against the whole brain.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`712c6f0`](https://github.com/rizom-ai/brains/commit/712c6f0d1eb6bc03ca1151393d8a03c5b74639f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service's listener is handed the sender the bus stamped on what it hears, as its class's subscriber was, so a playbook run records a reply as evidence only when the conversation service announced it.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`944a2e9`](https://github.com/rizom-ai/brains/commit/944a2e987f3d8809eff501e1c118f0bf4371ec1a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service points people at what it serves through its internal runtime, as its class did: a recurring check under the plugin's id in every process, a way into the brain that a worker never offers, the URL Studio serves one of its workspaces at, the brain's site URL, and the route another plugin mounts for a well-known role.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`e7f818a`](https://github.com/rizom-ai/brains/commit/e7f818ae8ccedac4e1c77a6303512061a57f2ddb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service composes one Studio workspace from several declared ones through its internal runtime, as its class did: each is built under the plugin's id as a source the composed workspace loads, and the composed workspace registers with Studio once every plugin has registered, never in a worker and not without a Studio.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`1fa9643`](https://github.com/rizom-ai/brains/commit/1fa96431533689aaece338f942227f408cbb4eb9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service's tool reads the running call's conversation and its caller's permission level through its internal runtime, as its class's handler read them from the call, so a playbook run stays with the conversation that started it and the Inbox tool still refuses a caller below admin before reading any source.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`3f2d69c`](https://github.com/rizom-ai/brains/commit/3f2d69c7fb0fd60c37929e4a86459d975375526b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The unified inbox is a declarative service. It registers the same `inbox_list` tool, Inbox workspace, Dashboard widget, daily digest and Inbox way in, under its class plugin id, `unified-inbox`. A failed `inbox_list` call keeps its message and now also carries its code (`permission_denied`, `invalid_input` or `handler_failed`). The workspace and widget now register once every plugin has registered rather than once the brain is ready; the way in still appears once the brain is ready, pointing at the workspace's URL.

- [#882](https://github.com/rizom-ai/brains/pull/882) [`bef2b69`](https://github.com/rizom-ai/brains/commit/bef2b6998b003700d0009d29b03878b004dbd010) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain.yaml `add` or `remove` entry that names no capability or interface of the brain is still ignored, so a brain that names a retired capability keeps booting, but the brain now logs a warning naming the entry and the capabilities and interfaces it knows, so a typo or a capability a release folded away no longer goes unnoticed.

## 0.2.0-alpha.668

### Patch Changes

- [#880](https://github.com/rizom-ai/brains/pull/880) [`2f28b39`](https://github.com/rizom-ai/brains/commit/2f28b39069b19d4f4402dd0a89f8ee8654e371b9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party generation can carry a step that runs after it. Once the record is written, the step is given the id written and the title it was written with; when the generation fails, it is given the reason. Either way it gets the generation's input, the package's jobs and its retry scope, as an entity plugin class's generation handler queued its follow-up work.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`a693fbb`](https://github.com/rizom-ai/brains/commit/a693fbb93fabb45ec81c9eac2d0999c7d58f5da5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The blog is a declarative entity package, composed under its plugin id `blog`. Its templates, `blog:entities` and `blog:rss` data sources, `post:generation` job, evals, printable and social-card attachments, publish and social-card registrations and AT Protocol records are unchanged. A post reads back as its body, with its frontmatter as its metadata, and is stored, imported, exported and published byte for byte as before.

  - **Feed:** `feed.xml` is now written through the declared feed and is byte-identical to before. If the feed cannot be written, the build reports "post feed generation failed" instead of "RSS feed generation failed".
  - **From the writer's text:** a post written from the writer's text still gets its placeholder and is filled by `post:generation`, queued for the caller who asked. The job now carries the caller's authority; a job queued in the old shape still runs.
  - **Generation reads:** a generation counts a post's place in its series, and reads the entries it is written from, at the scope the run reads at.
  - **Newsletter email:** a newsletter sent when a post is published carries the post's body under its title. Before, subscribers also received the post's frontmatter, rendered as a rule and a heading.
  - **Newsletter from posts:** a newsletter generated from posts summarizes each post from its excerpt, which a post's metadata now carries. Before, it took the first 500 characters of the stored document.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`9f41c3f`](https://github.com/rizom-ai/brains/commit/9f41c3f3a74c0d090d136a8284b8d065499cd437) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `blog:entities` no longer answers a `latest` query or a `metadata.seriesName` query: nothing sends either. It still serves paged post lists, and a post by its slug with its neighbors and the other posts in its series. The series page reads its posts through the series package.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`d21b5aa`](https://github.com/rizom-ai/brains/commit/d21b5aafa167f4629e981854d3d576bdbfb63cdb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entity package's `configure` can now bind an entity's `publish` provider, `projectionRules`, `jobs` and `generation` from the package's config, as it binds `create` and `evals`. For example, a provider or a job can read an API token. A binding that names a slot `configure` does not bind is refused when the package is instantiated; before, it was silently ignored.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`a93eeae`](https://github.com/rizom-ai/brains/commit/a93eeae4702f2abb9ae0250d395665211f9fe5af) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The content pipeline reads a published record's cover image, attachments, source and asset fields whichever way the record was read: from the frontmatter of a stored document, or from the metadata of a declared type, which reads back as its body. Before this, a declared record went out without its cover image, and its social card was rendered again on every publish even when it had one.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`7f230f0`](https://github.com/rizom-ai/brains/commit/7f230f0e28431bfdae7f126155dcdb73831375d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party contract job can generate through the templates its type declares, as other declared jobs and the entity plugin classes' job handlers do. Before, it was refused.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`0c876b3`](https://github.com/rizom-ai/brains/commit/0c876b32a848645daa50b3f23df544e427e5b327) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type that declares no generation can answer its generation job name with a contract job, so jobs queued under that name by its entity plugin class still run. A plain job of that name, or a contract job beside a declared generation, is still refused.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`3addfc4`](https://github.com/rizom-ai/brains/commit/3addfc40845d60c09761ab9e43c74e66654580ae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party create route and its check can read who asked: the interface, the signed-in user and the channel, when there is one. The entity plugin classes' interceptors read the same from their execution context.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`c330741`](https://github.com/rizom-ai/brains/commit/c330741bdd21d031febdaad4cb254ddb8a2abbf7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The decks are a declarative entity package, composed under their plugin id `decks`, with the same templates, data source, `deck:generation` job, attachments, publish registration and AT Protocol records. A deck reads back as its slides, its frontmatter its metadata, and is stored, imported and exported byte for byte as before. Two readers move with it: a site reading a deck takes its frontmatter from its metadata, and a social post written from a deck or a post now names the source's title on its own line above the source's body, in place of the source's raw frontmatter.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`dd2e00b`](https://github.com/rizom-ai/brains/commit/dd2e00b5b76879bf1427377fca4066d684cdec14) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A deck imported without a slug is written, on its next update, with the slug in the place a stated slug goes, as the deck adapter wrote it. Before this, the declared deck kept the resolved slug last.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`1be03d9`](https://github.com/rizom-ai/brains/commit/1be03d98da0a4c52babdd42a8afe256a00ae51b7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared entity type handed a whole document, as an import or an editor hands one, writes its frontmatter in the type's own order, as an entity plugin class's adapter did, and keeps the frontmatter the type does not write after it, instead of keeping the document's order.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`677bf53`](https://github.com/rizom-ai/brains/commit/677bf53efbc089731165177bafb2c054ead10099) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity's generation can ask to land under the next free id when the record it generates already has its id, as the entity plugin classes' generations did. It is internal to the brain's own packages; the public entity contract does not change.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`177b330`](https://github.com/rizom-ai/brains/commit/177b330e7c635c6e2f0caabac4c9f3c1303f4480) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared entity type's create route can delegate to the type's own generation by naming `generation`: the runtime queues it as the type's `{type}:generation` job for the caller who asked, filling the placeholder an allocation writes or, with nothing allocated, writing a new record. A type can no longer declare a job named `generation`.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`2dea52c`](https://github.com/rizom-ai/brains/commit/2dea52ca20146dbe00af33b9141ec69fdb7d5c9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Directory sync exports each entity as the entity store holds it, so a declared entity type's file keeps the frontmatter the type does not write, as it was imported.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`1578e54`](https://github.com/rizom-ai/brains/commit/1578e54443e2a04d6018cd344930f07898082497) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Directory sync imports a file whole, as an import through the entity service does, so a declared entity type keeps the frontmatter it does not write, such as a seed's `checksum`, in the stored record and the exported file.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`57a64d7`](https://github.com/rizom-ai/brains/commit/57a64d7ea89906aa1f7cedefad99b7c1b927cd49) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type that keeps each file's own frontmatter order also keeps the record dates and ids a hand-written file states, where the file states them, as an entity plugin class's adapter kept them, so directory sync no longer rewrites such a file to drop its `created` and `updated` lines.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`179ae99`](https://github.com/rizom-ai/brains/commit/179ae990feed4878f9e45cbb7e1750c1550fae76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type can give its body a template, which the Obsidian vault uses as the scaffold for a new record, as an entity plugin class's body formatter gave one.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`a3b27ed`](https://github.com/rizom-ai/brains/commit/a3b27ed3b381e1d4e5e39c59b7e7571c06590e85) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type can answer a first-party bus contract under the channel it already has, as its entity plugin class answered it, reading and writing its own type as the package. It is internal to the brain's own packages; the public entity contract does not change.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`6fc2abc`](https://github.com/rizom-ai/brains/commit/6fc2abc31d0d557e301662480a4a939f840f94b7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type whose stored document states more than its metadata did, such as a slug resolved from the title, now stores its metadata as that document states it. Later writes then read what the file says, as the entity plugin classes did.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`0765c12`](https://github.com/rizom-ai/brains/commit/0765c12b985549df3ed817373414225b0311530e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity definition's own declared jobs and generations reach the internal entity runtime too: the package's logger, the anchor's profile, one structured AI answer, nearest records, the package's own types, and read-only reads of every type at the run's scope, its requester's or the package's when the package queued it. Create routes and evals reach the logger and the profile as well. The public entity contract and entries do not change.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`6c34672`](https://github.com/rizom-ai/brains/commit/6c34672681e163bcd723b6e021a40dae5afb4607) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity definition's create routes, create checks, declared jobs, generations and evals can generate through a template their type declares, named locally and in the brain's voice when asked, as the entity plugin classes generated from their interceptors and job handlers. It is internal to the brain's own packages; the public entity contract does not change.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`cbf6598`](https://github.com/rizom-ai/brains/commit/cbf659825f575f276aeccdccfd7473dd9a3e9343) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type's eval can run the type's own generation in process, as the package, writing its record to the store and answering the job's result and progress, as an entity plugin class's eval ran its generation handler. The social media `create` eval keeps checking that a generated post is persisted.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`3be0acb`](https://github.com/rizom-ai/brains/commit/3be0acbfd3259d5234f54035c486c0c96dd70a74) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared type's feed now writes the feed the blog has always written, byte for byte:

  - The channel links the site URL as configured, and the feed's self link is that URL, a slash and the path.
  - The document ends at its closing tag.
  - No copyright line is written.
  - When the site config gives no title or description, the channel takes the type's own (`title`, `description`), else "Feed" and "Latest updates".
  - `toItem` is told which build it serves (`{ environment }`), so a production feed can leave out what is not ready, such as a published post without a date.

  `routePrefix` is gone from `EntityFeedDeclaration`; a declaration that still passes it no longer typechecks.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`d27ac3a`](https://github.com/rizom-ai/brains/commit/d27ac3a8318fa72f86441de1935eb751eaa4afb9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared entity's generation still runs a job queued in its entity plugin class's raw input shape, such as one pending or retrying at an upgrade, as the package; queued data that names a requester is still held to its envelope.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`bfefbe5`](https://github.com/rizom-ai/brains/commit/bfefbe56024945fe2890425c0f3744f07b72eb35) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The links are a declarative entity package, composed under their plugin id `link`. Their templates, `link:entities` data source, `link:capture` and `link:generation` jobs, eval and AT Protocol records are unchanged. A link reads back as its summary, with its frontmatter as its metadata, and is stored, imported and exported byte for byte as before; a hand-written link file keeps its own frontmatter order.

  - **Capture:** a link is captured from the URL a request names, its URL alone included: a pending link first, then `link:capture`, attributed to the caller as data processing in their channel. The job's metadata now also records the interface it was requested from (`requestedByInterface`).
  - **Full documents:** a full link document given as content that validates is saved as written, under its URL's slug. The link plugin class meant to save it that way, but on the brain's store its save never validated and fell back to a capture of the document's URL. A document that does not validate is still captured from its URL, as before, and so is one whose id is taken.
  - **Visibility mismatch:** a link that exists at another visibility than asked is answered with a failed create, as before.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`4418d19`](https://github.com/rizom-ai/brains/commit/4418d1953667e56c263de25410108acd096b5101) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type's publish provider can be built with the plugin's logger when it is handed to the publish pipeline, as an entity plugin class built its client with a child of its own logger, so a provider bound from the package's config logs where the plugin logs.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`c40ded5`](https://github.com/rizom-ai/brains/commit/c40ded58f4623ce2d97ff5440c18f1eded791c47) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The notes are a declarative entity package, composed under their plugin id `note`, with the same `note:generation` and `note:upload-import` jobs, `note:generation` template, `note:capture` answer, eval and AT Protocol records. A note reads back as its body, its frontmatter its metadata, and is stored, imported and exported byte for byte as before: a plain note stays plain, a stated title stays stated. A note's metadata may leave out its title, which it takes from the body, so Studio creates a note without one, as before.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`dd4d5fc`](https://github.com/rizom-ai/brains/commit/dd4d5fc23d3b5e9e49f625dedc6a7c6f784fe4df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Obsidian vault's fileClasses, templates and bases leave out the fields a type marks `studioWidget: "hidden"`: internal bookkeeping no one authors, which Studio's form already leaves out. These fields no longer appear in the vault:

  - action-item: `conversationId`, `channelId`, `projectedBodyHash`, `projectedAssigneeHash`, `projectedDueDate`
  - agent: `cardLastError`, `cardFailureCount`, `cardUnavailableAt`, `cardStaleAfter`
  - decision: `conversationId`, `channelId`
  - prompt: `slug`, `defaultHash`
  - summary: `channelId`, `sourceHash`
  - doc: `authoredSlug`
  - wish: `slug`
  - book: `continuations`
  - email-reply-draft: `revision`, `providerDeliveryId`

  The declared deck's `error` and `authoredSlug` stay out of it, as the deck plugin class's vault output had them.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`5822541`](https://github.com/rizom-ai/brains/commit/582254128982c274cd34a28c8309ac14881196d7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The portfolio is a declarative entity package, composed under its plugin id `portfolio`, with the same templates, data source, `project:generation` job, eval, printable and social-card attachments, publish registration and AT Protocol records. A project reads back as its case study, its frontmatter its metadata, and is stored, imported and exported byte for byte as before; the vault still scaffolds a new project with its four sections. A prompt that names the year the project began still queues `project:generation` for the caller who asked. The job now carries the caller's authority, and a job queued in the old shape still runs.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`8a58048`](https://github.com/rizom-ai/brains/commit/8a58048244fef93eb289cd8519a576a5ad47fa20) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party create route that queues its job for the caller can attribute it as data processing in the caller's channel, so the job's progress reaches the conversation that asked, as the link plugin class queued its capture.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`4508802`](https://github.com/rizom-ai/brains/commit/4508802c3e2c30940722996f4f5cb38a5be25a56) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party create route's queued create can write its placeholder under the next free id, build its job's input from the placeholder as stored, and answer without a link, as an entity plugin's upload import did. It is internal to the brain's own packages; a queued create that asks for none of these behaves as before.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`b6fab58`](https://github.com/rizom-ai/brains/commit/b6fab584ee2049ff5bc3894cf2b44d798bd0729d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party create that queues a job for a record which already exists at another visibility now answers with a failed create naming both visibilities, as the entity plugin classes' interceptors did. Before, it threw. `system_create` already returned the same failure, but any other caller of the create got the thrown error.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`e909c5b`](https://github.com/rizom-ai/brains/commit/e909c5bd157820e41e11da01c407aa8a1eefafda) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Social posts are a declarative entity package, composed under their plugin id `social-media`. Their templates, `social-media:posts` data source, `social-post:generation` job, evals, LinkedIn publishing, the rule that drafts posts from queued blog posts and their AT Protocol records are unchanged. A post reads back as its text, with its frontmatter as its metadata, and is stored, imported and exported byte for byte as before.

  - **Metadata:** a post's metadata now carries every frontmatter field, `coverImageId`, `documents`, `sourceEntityId` and `sourceEntityType` included, beside its slug and a failed publish's error.
  - **Scheduled generation:** a scheduled social post skips a published blog post a social post was already written from. The plugin class looked for that in metadata that never carried the source, so every scheduled run could write another post from the same blog post. The run is queued as the `social-media` plugin rather than as `social-media-auto-generate`. Nothing to write from is reported as "No published post available to write a social-post from", where the class reported "No published posts available for social post generation" or "All recent posts already have social posts generated".
  - **Drafts from blog posts:** the rule that drafts a LinkedIn post for a queued blog post writes it from the post's title and text (`Title:` line), as a declared blog post reads back as its body.
  - **Progress:** a generation that queues its graphic no longer reports "Queueing image generation" as a step.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`98933b4`](https://github.com/rizom-ai/brains/commit/98933b4cbefb07b29cfe12f552a147b1005ae62f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity's generation can check that its title is free, and ask for another when it is taken, through the internal runtime it is handed, as the entity plugin classes' generations did. It is internal to the brain's own packages. The check now reads the taken title at the generation's own scope, its requester's or the package's, where the classes read at public scope: a title held by a record the requester can see but the public cannot is renamed, rather than its id deduplicated beside the hidden record.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`f1a30a2`](https://github.com/rizom-ai/brains/commit/f1a30a2dfcaf6efc53fb71e806cc4f60cca07cb6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type can decide a create from a URL alone, which is how `system_create` hands on a `source: { kind: "url" }` request. A URL that comes with content or a prompt still goes the way content or a prompt goes.

- [#880](https://github.com/rizom-ai/brains/pull/880) [`f9a6d32`](https://github.com/rizom-ai/brains/commit/f9a6d325869b010e530afd310028e0855dc8c914) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party entity type whose files people write by hand can keep each file's own frontmatter order. Written values land where the file has them, a nested value it writes unchanged keeps the file's key order, and a field the file lacks follows the rest, so directory sync leaves a file it only read as it was.

## 0.2.0-alpha.667

### Patch Changes

- [#813](https://github.com/rizom-ai/brains/pull/813) [`d726625`](https://github.com/rizom-ai/brains/commit/d72662546b43ab95f286ca2a408bc85ab677e309) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain whose plugin set changed while a projection wave was still running now starts. Before, the next boot failed with `Projection wave "…" graph fingerprint does not match the finalized graph` and the web process exited before it was ready. The unfinished wave is now superseded: its inputs go back to the pending queue and a fresh wave plans them against the new plugin set. Jobs the old wave had queued for a removed plugin's rules finish as superseded instead of failing through their retries, including a job that a worker on the new plugin set picks up before any sweep has superseded the wave: that job supersedes the wave itself. In a brain with separate web and worker processes, the projection sweep no longer logs `Cannot claim projection wave while "…" is running` when the other process claimed the next wave first; it leaves that wave to the process that claimed it.

## 0.2.0-alpha.666

### Patch Changes

- [#862](https://github.com/rizom-ai/brains/pull/862) [`5babad2`](https://github.com/rizom-ai/brains/commit/5babad2a69d023f8661f491af27447b43efd455a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A request to read, show or verify an entity reads it from storage in that turn: `system_get` says so, as `system_search` says to search afresh, since stored content can change outside the conversation.

## 0.2.0-alpha.665

### Patch Changes

- [#881](https://github.com/rizom-ai/brains/pull/881) [`1ccda3f`](https://github.com/rizom-ai/brains/commit/1ccda3fbcfeb28c3d4973faf2facf5748fa82362) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_update` now reads a grouping or other frontmatter-extension field on a declared type, such as a doc or a wish, from the type's stored document. The confirmation shows the stored value, and the update keeps every other field the document carries. Before, the confirmation showed the stored value as absent and the update dropped the document's other grouping fields.

## 0.2.0-alpha.664

### Patch Changes

- [#879](https://github.com/rizom-ai/brains/pull/879) [`050fdd6`](https://github.com/rizom-ai/brains/commit/050fdd629ad89f0dbe57c434bf562e16786590fe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain running in production now refuses the static MCP bearer token (`plugins.mcp.authToken` / `MCP_AUTH_TOKEN`) at boot; the token is for local development only, so connect deployed brains through OAuth with passkeys.

## 0.2.0-alpha.663

### Patch Changes

- [#876](https://github.com/rizom-ai/brains/pull/876) [`1d5e0d8`](https://github.com/rizom-ai/brains/commit/1d5e0d8adedd21edc06f5b9e0f3bf253efe27eef) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The AT Protocol lexicon registry is a declarative service. It serves the same public `/atproto/lexicons/index.json` and `/atproto/lexicons/<nsid>.json` routes, unchanged, under the same `atproto-registry` plugin, with the same `atproto-registry_list_lexicons`, `atproto-registry_validate_lexicon` and `atproto-registry_check_contracts` tools. The tools now declare that they only read, so MCP clients see them as read-only, and validating against an unknown lexicon is refused with the `not_found` code beside its message.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`0562a45`](https://github.com/rizom-ai/brains/commit/0562a45a94de78609452383e8573d411ea54b760) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party services converted from classes reach internal runtime capabilities from their subscriptions slot: answering a first-party contract under the channel it already has, in job workers too when the class did, hearing system and broadcast channels as the class subscribed to them, the package's logger, the delivery provider registered for a channel type, work run once the brain is ready or once every plugin has registered, the shape of every registered entity type, the brain's data directory, the brain's character, its anchor's profile and its domain, read-only reads of the brain's entities, and a claim on one of the shell's own identity types, whose records the claiming package alone keeps, the profile-kind catalog, a structured AI answer, and a data source, template and self-drawing Dashboard widget of its own; and a service can install data sources on the types it owns, as its entity plugin class registered them. They are internal to the brain's own packages: the public service contract and entries do not change, and a context the runtime did not build is refused.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`633353e`](https://github.com/rizom-ai/brains/commit/633353e215ea8ab8bd4c4e33b06c3fc3b4792bc5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service converted from a class keeps its tools' snake-case names, such as `atproto-registry_check_contracts`, through an internal helper. The public `defineTool` keeps its kebab-case rule.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`0eb9f10`](https://github.com/rizom-ai/brains/commit/0eb9f102b327a39ccf8381892a0274d953f5ba32) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The knowledge map is its own package, `@brains/knowledge-map`, installed with topics, which it draws its territories from. It renders and reads the same map: its site section template and data source are now `knowledge-map:knowledge-map` (they were `topics:knowledge-map`), and its Dashboard widget is `knowledge-map:knowledge-map` (it was `topics:topics-knowledge-map`). A site that names the old template or data source names the new one.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`c3fba73`](https://github.com/rizom-ai/brains/commit/c3fba73a46f1a9b371a94e71b0c4385dcf824f00) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The LinkedIn import fills the anchor profile by asking profile, its steward, instead of writing it itself. Studio shows and imports the same fields with the same outcomes, keeps what the owner wrote, and refuses a confirmation once the profile has changed; when the brain does not let LinkedIn import, the workspace says so. The import now reads LinkedIn before the profile, so a brain with no anchor profile and a refused LinkedIn token reports the token rather than the missing profile.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`f676da6`](https://github.com/rizom-ai/brains/commit/f676da694abb6adad69d15505deb13ce5482a4b3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Notifications is a declarative service. It answers `notifications:send` as before, in every process, under the same `notifications` plugin and config: delivering through the transport registered for the recipient's channel type, or the configured default recipient, and answering a missing recipient, a missing transport or a failed delivery as data with the same codes.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`bd52b54`](https://github.com/rizom-ai/brains/commit/bd52b54b39b51cc6a5678039e7188a6ceed6254c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Obsidian vault sync is a declarative service. Once the brain is ready it renders every entity type into the vault as before, under the same `obsidian-vault` plugin and `baseFolder` config: templates and fileClasses regenerated, bases written only where missing, bases under their earlier names moved to the current ones, and a vault it cannot write logged without stopping the brain.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`bc711ae`](https://github.com/rizom-ai/brains/commit/bc711ae3d90051713a4cc8c058aa8b0980ee3b8f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Onboarding is a declarative service. Enabled, it plants its bundled playbooks once startup content settles, through the playbook type's steward, so a playbook with the same id is never overwritten, and registers its first web-chat starter once the brain is ready, as before, under the same `onboarding` plugin, after the playbook plugins it depends on.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`d2b63c9`](https://github.com/rizom-ai/brains/commit/d2b63c9ca6d3761ec36fad4326d9f4feddfb959a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The playbook type's steward plants a playbook another package bundles through `playbooks:seed`: it writes the playbook only where none with that id exists at any visibility, and answers whether it created one.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`fc365ad`](https://github.com/rizom-ai/brains/commit/fc365adb30f96bece27487510d2ef32ee1a874b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Profile is a declarative service and the steward of the brain's identity. It registers the built-in profile kinds, extends the anchor profile with the selected kind's fields and validates every anchor write, and seeds or migrates the starter identity, as before, under the same `profile` plugin and config. It now answers `@brains/profile:import-preview` and `@brains/profile:import-apply`, through which another package fills the anchor profile: what the owner wrote is kept, an import is refused as a conflict once the profile changed after its preview, and only the plugins named in profile's new `importers` setting (default `linkedin-import`) may ask.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`79ca417`](https://github.com/rizom-ai/brains/commit/79ca417b5c9902820bc3e3b5fa2ab343f865edaf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service package converted from a class keeps the plugin dependencies its class declared: it registers after them and does not start without them. Only the canonical brain's composer names them; a package that is not a service is refused.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`74c56ea`](https://github.com/rizom-ai/brains/commit/74c56eae81942909767ce00fa8ff65cd82cd16ce) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party service package converted from a class can keep the plugin id its class had, as a first-party entity package already can, so its template, job and channel names stay those brains and queued jobs use; a service that owns one type installs it under the type itself. Only the canonical brain's composer names it. An interface package asking for a legacy id is refused with an error that names the package, where it named none before.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`04f8404`](https://github.com/rizom-ai/brains/commit/04f8404b4f5f766b28d61ebdbe0677d81c7c8c63) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site-info moved to `plugins/site-info` and is a declarative service that owns the `site-info` type. The type, its `site-info:entities` data source and the `siteInfo` defaults a brain gives under `plugins.site-info` are unchanged; its default record is still written after the initial sync, with the same bytes, and `site:metadata:get` is still answered in every process, with the site's title and description falling back to the brain or its anchor. Its frontmatter is now also its metadata, which startup re-derives for a site-info an earlier release wrote. The service half is the `site-metadata` plugin. Two things differ: a configured default the site-info schema refuses now stops the brain from starting with an error naming the package, where it was logged when the default was first written; and when a site-info record only some may see already exists, the default is skipped quietly, where it failed with a logged conflict.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`925349f`](https://github.com/rizom-ai/brains/commit/925349f7a905c04f19466460dd33ed1fd19510ae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Which topic owns each source, and how many nearest sources stand for a topic, now live in `@brains/contracts`, shared by topics and the knowledge map. Topics judges duplicate topics by them as before.

- [#876](https://github.com/rizom-ai/brains/pull/876) [`c95dc00`](https://github.com/rizom-ai/brains/commit/c95dc00a49b379f4ceba15d4fd96a186a108d07a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Topics answers which entity types topics are drawn from in job workers too, so a site build there measures the knowledge map against the same sources.

## 0.2.0-alpha.662

### Patch Changes

- [#877](https://github.com/rizom-ai/brains/pull/877) [`5cbbc0f`](https://github.com/rizom-ai/brains/commit/5cbbc0f95ce10a92f3b130d8469334e30ea7dc73) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Data and scaffolds from old versions are no longer migrated. An agent file with kind `professional` or `collective` is refused like any other invalid file. A stored message that gives its actor as a bare actor id instead of an identity loses its actor, and summaries, decisions, action items and eval cases in that shape no longer parse. The static `MCP_AUTH_TOKEN` is now described as local development only. `brain init` and `brains-ops init` leave a `deploy.yml` or `.env.example` from the first init versions as it is. Chat no longer restores uploads saved under the old Discord and Slack upload kinds, and prompt copies stored under a template's short name are no longer deleted at boot.

## 0.2.0-alpha.661

### Minor Changes

- [#841](https://github.com/rizom-ai/brains/pull/841) [`fef3596`](https://github.com/rizom-ai/brains/commit/fef3596dae7c9380bf214b97915df283197463ba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_create` takes an upload's id in the source itself: `source: { kind: "upload", id, transform }`, and each file of a save of several uploads is `{ id, transform }`; the nested `upload: { kind: "upload", id }` object is removed. A `system_update` operation is named by the one field it carries: `{ fields }`, `{ content }`, `{ edits }` or `{ source }`, without a `kind`; a second field or a `kind` is rejected with a message naming what to send. A confirmed save of an upload returns its `uploadId` and `entityType` beside the entity id. Direct callers and MCP clients send the new shapes.

## 0.2.0-alpha.660

### Patch Changes

- [#850](https://github.com/rizom-ai/brains/pull/850) [`d2ea890`](https://github.com/rizom-ai/brains/commit/d2ea890759fe54f572a9be21382987f917ac0df1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A confirmed `system_update` reads the entity back from storage after writing and shows what it now holds after the completion: the changed lines as stored, the lines an edit removed, or the fields that changed. A tool's success response can carry a `completionDetail` for what a confirmed action verified; the brain shows it beneath the completion summary.

## 0.2.0-alpha.659

### Patch Changes

- [#867](https://github.com/rizom-ai/brains/pull/867) [`a02ac26`](https://github.com/rizom-ai/brains/commit/a02ac26f63fd471220b15a8c881096b85192bd97) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask copy entity type is a declarative definition built with `defineEntity`: the same singleton `ask-content` plugin, kept out of embeddings, storing the same markdown. Its copy (title, topics and the page copy around the conversation) is now its metadata, which startup re-derives for a copy written by an earlier release; web chat and the homepage opening read it either way. An Ask copy's markdown is built with `createAskContent`, which replaces the adapter the package exported.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`19f22b9`](https://github.com/rizom-ai/brains/commit/19f22b9cf33a5baf4a3e8c9534d33487acd073ad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A type declared with `defineEntity` and `binaryStorage` keeps binary content as it is: its content is stored unchanged with no frontmatter, its metadata lives beside it and is not re-derived from the content at startup, and its `markdown` codec needs only `decode`, which returns what the bytes say for an import to merge with the metadata handed beside the file. Such a type declares no `coverImage`. A codec's `decode` may return partial metadata for a binary type, and a text type's codec may leave out `encode` to write its metadata as its frontmatter.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`cca7d0e`](https://github.com/rizom-ai/brains/commit/cca7d0efd7800f41f91b469059910291c25ebba1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A type declared with `defineEntity` is embedded from its stored markdown, frontmatter included, as an entity plugin class's type is, rather than from the body its reads hand back. A converted type keeps the search distances its thresholds were tuned on, such as the wishlist's same-wish distance. Declared types from earlier releases, third-party ones included, were embedded from their body alone; each such record is re-embedded from its stored markdown on its next content change.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`4c9f681`](https://github.com/rizom-ai/brains/commit/4c9f68174eae92b5d54e22efa86d2659729f2cc4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - At startup, a brain re-derives the stored metadata of every type declared with `defineEntity` from that type's stored markdown, before startup content settles. A type converted from an entity plugin class kept its fields in its content and stored other metadata, while the declaration reads its frontmatter as metadata, so such rows would read empty or not at all. Only the metadata column is written: content, its hash and `updated` stay, so nothing is exported, re-imported or re-embedded, and a second start writes nothing. A row whose markdown does not decode is logged and left as it is. The style guide and the Ask copy are read the same way whether their record carries its frontmatter in its content or in its metadata: `fetchStyleGuide`, the voice guidance site content and the social and series projections write with, the starter character's style signals, web chat's Ask copy and the homepage opening.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`c6047ee`](https://github.com/rizom-ai/brains/commit/c6047ee4457ce2b264160d150414c242af2ddf04) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The docs are a declarative entity package. Docs are stored, rendered and created as before: the same `docs` plugin, `doc` type, `docs:doc-list`, `docs:doc-home-hero`, `docs:doc-home-header`, `docs:doc-home-sections` and `docs:doc-detail` templates and `docs:entities` data source with the configured hero and chrome, the same rendered pages, and the same create from a writer's text, filed after every doc, restricted ones too. A doc's file keeps the slug it states, even one that equals its title's, and gains none it does not state.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`20d98d5`](https://github.com/rizom-ai/brains/commit/20d98d5a3f0b96c961391e51de712418633c1d7d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Documents are a declarative entity package. They are stored and created as before: the same `document` plugin id and type, kept out of embeddings and projection sourcing, storing each PDF's data URL byte for byte with its metadata beside it; the same create routes keeping an uploaded PDF under the next free id and rendering a source attachment, reusing a document already made from the same source; and the same `document:generate` job, which stores the PDF and adds it to the target's documents, replacing references to other renders of the same source. The plugin now registers as an entity plugin rather than a service plugin. `@brains/document` exports `createDocumentEntity` in place of the document adapter.

- [#854](https://github.com/rizom-ai/brains/pull/854) [`28d699b`](https://github.com/rizom-ai/brains/commit/28d699bfaef2bec32888ef65bfa2fced1aa590cc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The AI `maxTokens` setting is removed: since the AI SDK upgrade it reached no model, because the SDK reads an output cap as `maxOutputTokens`. Text and object generation also stop passing `webSearch`, which the SDK does not read; the agent's web search, a provider option, is unchanged. No brain behaves differently.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`11b1e75`](https://github.com/rizom-ai/brains/commit/11b1e75cee67c12a1cf7c3b42cd00386eaade489) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A job declared with `defineEntityJob({ input, handle })` writes the records of the type that declares it: its `handle` is given an `EntityJobHandleContext`, whose `entities` adds a service slot's `OwnedEntityWriter` (`create`, and `update` and `delete` of a record as it was read) to the job's reads. It writes as the job reads: as its requester, held to the type's action policy and the visibility they may write, or as the package when the package queued the job. A write to any other type is refused. A generation's context still reads only.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`10e4486`](https://github.com/rizom-ai/brains/commit/10e44860d37414d0c591b28044c2ab979db9e143) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entity package can take settings. `defineEntityPackage({ config, configure })` declares them as an object schema, and `use()`, a bundle's config and a brain's config give their values, checked by that schema. `configure({ config })` runs once each time the package is instantiated and binds what reads them: data sources that join the package's static ones under the same checks, and an entity's `create` routing or `evals` (`EntityPackageConfiguration`, `EntitySlotBinding`). A binding for an entity outside the package, the same entity twice, or a slot the entity already declares is refused. A package without `config` takes none, as before.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`818b518`](https://github.com/rizom-ai/brains/commit/818b518acddc07556d1b51188f45d8c79db7e55f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party entity packages can declare jobs other packages queue by contract, with the contract's input as the queued data, running as the package as their entity plugin classes' handlers did: with the image model, attachment resolution, the shared upload store, and links into a target that keep the generation-link rules and the target's visibility. Their create routes can write a pending placeholder and queue such a job, store a complete record under the next free id, or hand on the target they resolved. All of it is internal to the brain's own packages.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`1a03875`](https://github.com/rizom-ai/brains/commit/1a03875bb3a61116f87fcce49d790c5153dd8dfe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First-party entity packages reach internal runtime capabilities from the create route or eval context they are handed: nearest records by embedding distance at the call's visibility, a structured AI answer to a free-form prompt, reads of the package's own types at every visibility, and the entity-text helpers. They are internal to the brain's own packages: the public entity contexts and entries do not change, and a context the runtime did not build is refused.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`e7d52ca`](https://github.com/rizom-ai/brains/commit/e7d52cae7d04f9b8ce4c42e19837af8f299d28f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A first-party create route can hand a request on to the ordinary create, as an entity plugin's interceptor continued it: unchanged, or with the title and content the route completed. The brain performs it as `system_create` performs any direct create, at the caller's authority, choosing the id from the title and making it unique. First-party definitions also build their rendered templates with the internal template builder. Both are internal to the brain's own packages; a route that is not run by the brain's runtime cannot hand off.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`206a182`](https://github.com/rizom-ai/brains/commit/206a18254f84780d7777f218c25655ed282bd7b8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Images are a declarative entity package. They are stored, created and rendered as before: the same `image` plugin and type, kept out of embeddings and projection sourcing, storing each image's data URL byte for byte with its metadata beside it; the same create routes for a prompt, a cover, a source attachment and an upload, writing the same pending image and answering with the same link; and the same `image:image-generate`, `image:image-render-source` and `image:upload-promote` jobs, which other packages queue by contract as before and which point a target's cover or OG image at what they made. `@brains/image` exports `createImageEntity` and `imageMetadataFor` in place of the image adapter.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`eda04e0`](https://github.com/rizom-ai/brains/commit/eda04e06587a8a3bce7327974c350a65ed983f8f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The prompt entity type is a declarative definition built with `defineEntity`. Prompts read, store and show in Studio as before: the same frontmatter (title, target and the default's hash), the same derived slug, the same `prompt` plugin, kept out of embeddings and projection sourcing. Prompt copies still follow their defaults: materialization reads each copy as stored, so a refreshed, stamped or retitled copy keeps the authored frontmatter it carries. `system_get` answers a declared type with its stored document, as it answers every other type, so authored frontmatter the type does not own still shows.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`93662a5`](https://github.com/rizom-ai/brains/commit/93662a5636112d3e919de44289f1f17db15ecaa7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The series are a declarative entity package. Series are stored, rendered and derived as before: the same `series` plugin and type, the `series:series-list`, `series:series-detail` and `series:description` templates, the `series:entities` data source counting and listing the members of every type at the build's scope, the same series projection, keeping a described series and its cover as stored, and the same `ai.rizom.brain.series` records. A series' cover is now also in its metadata, which startup re-derives for a series written by an earlier release. The `series:generation` job type is retired: series are described by the projection, and a job still queued is settled as failed with the public no_handler error.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`4f2d6e6`](https://github.com/rizom-ai/brains/commit/4f2d6e625f3b1f0b78e1424e7bccc7277baccbe6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site build prepares the cover and OG images a type declared with `defineEntity` names in its frontmatter, as it prepares a class type's: the build's image scan reads each record as stored rather than the body a declared type's reads hand back, so such a cover renders as the build's optimized image rather than falling back to its data URL.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`463d6df`](https://github.com/rizom-ai/brains/commit/463d6df46c5108f8d16e4456f0daae7f9ad880f9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The style guide entity type is a declarative definition built with `defineEntity`. It is the same singleton `style-guide` plugin, kept out of embeddings, storing the same markdown. Its structured guidance (name, messaging, voice, visual) is now its metadata, which startup re-derives for a guide written by an earlier release. The neutral default guide is planted once startup content has settled: after a successful initial sync, as before, and also at boot when the brain has no initial sync pending, never after a failed one, where the class planted it on any sync completion. Until a guide exists, `fetchStyleGuide` answers the default guide, as before. A style guide's markdown is built with `createStyleGuideContent`, which replaces the adapter the package exported.

- [#867](https://github.com/rizom-ai/brains/pull/867) [`8cff31b`](https://github.com/rizom-ai/brains/commit/8cff31bd90ccbe057afc937d710fe613f343dc67) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The wishlist is a declarative entity package. Wishes are stored, deduplicated and shown as before: the same `wishlist` plugin and `wish` type, the same frontmatter, the same create route for every shape a wish arrives in (a wish asked for again within `sameWishDistance` and confirmed by the same-wish check raises its count), the same `sameWish` eval, the same top-wishes Dashboard widget and agent instructions. `sameWishDistance` is still set through the wishlist's config. A wish's `declinedReason` is now part of its metadata, so Studio and readers see it there too.

  The `wish:create` job type is retired: nothing has enqueued it since wishes moved to the create route. A `wish:create` job still queued when the brain starts is settled as failed with the public `no_handler` error rather than left waiting.

## 0.2.0-alpha.658

### Patch Changes

- [#871](https://github.com/rizom-ai/brains/pull/871) [`20a1e64`](https://github.com/rizom-ai/brains/commit/20a1e6414d3c1747a736a1b2860690d14aacd658) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The topics plugin no longer has the deprecated `includeEntityTypes`, `sourceWeights`, `mintableEntityTypes` and `mergeSimilarityThreshold` config fields. Topics are drawn from every projection source not named in `excludeEntityTypes`, each weighted and given mint authority by its source role (`sourceRolePolicies`, `sourceRoleOverrides`), and automatic merging uses `semanticMergeDistance`. A brain config that still sets one of the four fields boots, and the field has no effect.

## 0.2.0-alpha.657

### Patch Changes

- [#870](https://github.com/rizom-ai/brains/pull/870) [`29e5336`](https://github.com/rizom-ai/brains/commit/29e53365c5c0a36ba5d41f3dee7222e2f4124572) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish-asset preflight queues image renders through the image job contract, so their data is validated when they are queued. Publish-asset definitions no longer take a `jobType` override or a `"document"` media type, which never generated anything.

## 0.2.0-alpha.656

### Patch Changes

- [#869](https://github.com/rizom-ai/brains/pull/869) [`0540c35`](https://github.com/rizom-ai/brains/commit/0540c3531e4c7f44da74dbebc3398210f07c3fbc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Unified Inbox and Dashboard no longer register their aggregates as shared data sources. Nothing read them through the registry, and the Inbox aggregate ignored who was asking, so any template or package that fetched `unified-inbox:inbox` could have received admin inbox items.

## 0.2.0-alpha.655

### Patch Changes

- [#868](https://github.com/rizom-ai/brains/pull/868) [`9c95dba`](https://github.com/rizom-ai/brains/commit/9c95dbaf91c9a625c51cab534be8522c0c44bca7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A malformed broadcast event is now refused and logged instead of being read with its missing fields as undefined. Entity changes, embeddings, publish results, job progress, conversation messages, tool activity, site metadata updates and the startup import's completion each have one declared payload, which every plugin following them checks. A publish event that does not name its entity no longer marks a queued post published or failed, the newsletter no longer looks up an undefined post, and an invalid site metadata update no longer clears the contact form's theme. Studio's activity feed now shows a job whose message runs past 500 characters, with the message cut short, where it used to leave the job out.

## 0.2.0-alpha.654

### Patch Changes

- [#865](https://github.com/rizom-ai/brains/pull/865) [`01a6ab9`](https://github.com/rizom-ai/brains/commit/01a6ab983194bdb9aad9991ff97c6a52eba49eff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `agent_connect` now refuses an Agent Card whose endpoint is on a different host than the one you connected, the same rule `agent_call` applies at call time. Connecting `https://a.example` when its card names `https://b.example/a2a` fails with an error naming both hosts and saves nothing, so it no longer approves and overwrites `b.example` or republishes it in `/.well-known/agent-directory.json`. An `http://` source is refused before confirmation, and an agent is always saved under the host its card was fetched from. `agent_call`, `agent_connect`, `agent_scan_directories` and agent creation from a domain now share one card fetch: HTTPS only, the endpoint on the same host, and a 30 s limit on the response and body together, so a peer that never answers no longer stalls a call, a connect, a create job, or the daily directory scan, whose directory reads get the same limit. Sightings whose card names another host are counted unverified and not saved.

  `agent_call` reads saved agents at the caller's access instead of at any visibility. A trusted caller no longer learns the saved status of an agent saved as restricted, or calls it as a saved contact: it is treated as an unsaved domain. Studio's ask-agent list and calls carry the author's level, so a trusted author sees and asks only agents it can read, and `network_ask` asks only peers saved public, the ones it picks.

  `agent_connect`, `agent_scan_directories`, ATProto brain-card discovery and `agent_set_trust_level` now see agents saved at any visibility. Connecting an agent already saved as shared or restricted used to fail with a database constraint error; now a caller who may write that visibility updates it as before, and anyone else is told only that the agent is already saved and can't be changed at their access. The directory scan counts a sighting already saved above public as already known and leaves it as saved, where it used to abort the whole scan; only peers saved public are walked, as before. A brain card announced over ATProto for an agent saved above public is skipped the same way: the agent is not rewritten, no refresh state is kept for it, and no discovery, refresh or conflict event names it, where it used to fail with the same constraint error. An admin can now set inbound trust with `agent_set_trust_level` for an agent saved at any visibility, which used to report it as not found.

- [#866](https://github.com/rizom-ai/brains/pull/866) [`e051d69`](https://github.com/rizom-ai/brains/commit/e051d6916056222cd976610215cd6825f4003961) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio opens an entry of a type declared with `defineEntity` with its frontmatter, and saving it keeps the authored frontmatter the type does not own. A declared type's reads carry its body alone, so the editor showed such an entry without its fields and a save dropped keys such as a grouping's values. The editor, its collection lists, folders and grouping members, and editor assist now read a declared type's stored document. An update that hands a declared type back its body alone, as a package writing through its own entities does, keeps the stored frontmatter the type does not write; a writer that sends the whole document, as a file import does, still decides what it keeps. Types written as entity plugin classes read and write as before.

## 0.2.0-alpha.653

### Patch Changes

- [#852](https://github.com/rizom-ai/brains/pull/852) [`66f7e59`](https://github.com/rizom-ai/brains/commit/66f7e59f4f21cb0f906bab83bcd097ad1f0cac87) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain` no longer exports `BrainMode`, which no author signature names. The brain-definition fixture's canary writes every field a brain definition freezes through its own exported type, and the fixture now compiles with the other public-authoring packages.

- [#852](https://github.com/rizom-ai/brains/pull/852) [`2260166`](https://github.com/rizom-ai/brains/commit/226016664a9c4d82759ce864b23a6371eb827856) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A bundled module finds its migrations in the bundle's `dist/migrations` whether it is an entry or a shared chunk below `dist`, where a chunk used to look for them in `dist/chunks/migrations`. The auth service resolves its migrations the same way as every other store.

- [#852](https://github.com/rizom-ai/brains/pull/852) [`5d99cf6`](https://github.com/rizom-ai/brains/commit/5d99cf6632894eacc4667ab54a5a1da5fb5c9665) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain/entities` no longer exports the alpha entity-service types `BaseEntity`, `EntityInput`, `EntityMutationResult`, `FrontmatterConfig`, `ListOptions`, `PaginateOptions`, `PaginateResult`, `PaginationInfo`, `SearchOptions` and `SearchResult`, which no declarative package uses; a definition's records are `EntityOf` the definition. Every stable entity name now has a fixture that uses it.

- [#852](https://github.com/rizom-ai/brains/pull/852) [`b6a6d9e`](https://github.com/rizom-ai/brains/commit/b6a6d9e85930701eb12c7fea557253eb871f2721) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The `@rizom/brain/plugins` and `@rizom/brain/templates` subpaths are removed. No declarative package used their advanced alpha names: the agent, app-info, runtime-readiness, conversation, identity, extension-metadata, messaging and channel contracts, and the template and site-builder types. `PluginPackageDefinition` stays on the root entry. The packages written against the alpha class API that still imported `Resource`, `Tool` and `createTemplate` already stopped working when the class bases left the public entries.

- [#863](https://github.com/rizom-ai/brains/pull/863) [`e207238`](https://github.com/rizom-ai/brains/commit/e2072389faf1c52df26416429e9e8ca793d25fd5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The unauthenticated `/health/operate` endpoint and the public status tools now carry health fields only. Its `app` block holds the version, uptime and each daemon's name, plugin, status and health status with its last check time; background work stays in the readiness checks and queue and worker signals of the same response. Anonymous callers no longer see per-type entry counts, entity and embedding totals, the brain and AI model names, endpoints, interactions, or the message and details a daemon reports, which could name the admin-only preview host. A public caller of `system_status` gets the version, uptime, background work and the web surfaces it can open, without the model or totals, and a public caller of `system_job_status` gets job and batch progress without the raw batch errors. Operators still find all of it on authenticated surfaces: `system_status` as a trusted or admin caller over MCP keeps the model, entity and embedding totals, `system_job_status` keeps batch errors for trusted and admin callers, `system_analytics` reports per-type counts at the caller's access, and Studio reads app info in-process as before. The directory-sync stress harness in `@rizom/ops` now reads its note and entity counts from the runtime's database over SSH.

- [#852](https://github.com/rizom-ai/brains/pull/852) [`8db0c6d`](https://github.com/rizom-ai/brains/commit/8db0c6dec369bceb061939f3633f3b9846ba483f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain/testing` runs a package's own tests on the runtime itself. `startTestBrain({ plugins: [use(definition)] })` starts a brain in the test's process, on the runtime's own services and a temporary storage of its own, running the packages under the name the working directory's `package.json` gives them and holding that package to its `@rizom/brain` peer range. The brain calls a tool as `brain tool` does, as its operator, and answers in the tool's public form; it asks a contract as the brain asks, serves a `Request` through the routes its packages declare, reads every stored record through an `EntityReader`, and waits for a queued job's status by the job's definition. It reaches no AI provider and computes no embeddings, and `stop()` deletes what it stored.

## 0.2.0-alpha.652

### Patch Changes

- [#859](https://github.com/rizom-ai/brains/pull/859) [`92b3bb7`](https://github.com/rizom-ai/brains/commit/92b3bb74eeffc14b522eb91f55e9fe9f159af195) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every package a release publishes lands on the `latest` dist-tag, the tag third parties install. In prerelease mode changesets chose each package's tag from its registry history: `latest` while every published version was an alpha, `alpha` once any other version existed. The `0.0.0-stage` placeholder left by `@rizom/brain-ui`'s trusted-publishing bootstrap sent it to `alpha` at alpha.650 while `@rizom/brain` and `@rizom/ops` went to `latest`, so `npm install @rizom/brain-ui` got alpha.649. The publish wrapper now sets the prerelease state aside for the publish in both lanes, which leaves `latest` for every package; the thefourth site and theme, whose `latest` stayed at alpha.1 the same way, follow from their next site release.

## 0.2.0-alpha.651

### Patch Changes

- [#858](https://github.com/rizom-ai/brains/pull/858) [`2f1d6c7`](https://github.com/rizom-ai/brains/commit/2f1d6c74de007a302062739772e015c415eb6488) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entity package's jobs and generations now read entries with the access of the person whose request started them, as a service package's jobs already do, and a generation writes only what that person may write. Before this, they read every entry. A generation the package starts on its own, such as a scheduled one, reads the package's own types at every visibility and other types with the package's configured grant, which is public unless the brain grants more. Checks, evals and the Inbox listing, which run with no caller behind them, now read the same way instead of reading every entry. A job whose requester's account is revoked before it runs is refused, and entity jobs queued before the upgrade fail rather than run. An AT Protocol record a package declares is built from public entries only, since it is published to a public PDS. A projection's new entry takes its source's visibility unless the package sets one, and so does a generation written from a source, such as a scheduled one: a restricted entry no longer becomes a public one. A generation can set its entry's visibility in its result; one with no source writes as before.

## 0.2.0-alpha.650

### Patch Changes

- [#856](https://github.com/rizom-ai/brains/pull/856) [`eb649b0`](https://github.com/rizom-ai/brains/commit/eb649b00d6cbb591a531c07704e5f0d648544f21) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain builds while a core release has the publish manifests prepared. The release prepares every core-lane publish manifest before `changeset publish` and restores them afterwards, so `@rizom/brain`'s `prepublishOnly` build ran while `@rizom/brain-ui` exported only its published entry, and the entity templates' `@rizom/brain-ui/internal` imports no longer resolved. The alpha.649 release published `@rizom/brain-ui` and `@rizom/ops` but not `@rizom/brain`, so `@rizom/brain@0.2.0-alpha.649` will never exist; this release republishes the core group. The brain's bundle now reads first-party workspace packages from the exports their source declares, whatever state their manifest is in, and the packed compatibility run builds and packs the brain with the core-lane manifests prepared, as the release does.

## 0.2.0-alpha.649

### Patch Changes

- [#851](https://github.com/rizom-ai/brains/pull/851) [`64354f1`](https://github.com/rizom-ai/brains/commit/64354f10a28c2925bab8eecaaf471fae011d68c7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `formatDate` formats in the UTC time zone as well as the `en-US` locale, so a site build renders the same dates wherever it runs. A date-only value such as `2026-03-14` was the day before on a machine west of UTC, and a time near midnight rolled over east of it. Deployed builds already ran in UTC and render as before.

- [#851](https://github.com/rizom-ai/brains/pull/851) [`a42bab8`](https://github.com/rizom-ai/brains/commit/a42bab8d76fb7dad5821d9fb7b3fff2199bfb24a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The component library is published as `@rizom/brain-ui`, moved from the private `@brains/ui-library` workspace to `packages/ui`. It versions and releases with `@rizom/brain`. Its public entry holds the components a site or plugin view renders entities with: `Card`, `CardTitle`, `CardMetadata`, `TagsList`, `MarkdownContent` and `formatDate`, with their props and option types. It ships built JavaScript and declarations, with `react` and `react-dom` as peers and no private workspace dependency. The rest of the library stays first-party in `@rizom/brain-ui/internal`, which is not published, and every package in this repository now imports from one entry or the other. `@brains/email-workflows` and `@brains/unified-inbox` drop a dependency they never imported, and Dashboard keeps it for its tests only.

- [#851](https://github.com/rizom-ai/brains/pull/851) [`3737da6`](https://github.com/rizom-ai/brains/commit/3737da657d6bb6599f543347b45aa238f017a73a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site or plugin package that installs or bundles its own copy of `@rizom/brain-ui` now reads the brain's image renderer and head collector. `MarkdownContent` in such a package renders `entity://image/<id>` references as the site build's optimized images, where it used to leave the unresolved reference, and its `Head` reaches the page head. Every copy shares the two contexts through a versioned global key.

## 0.2.0-alpha.648

### Patch Changes

- [#853](https://github.com/rizom-ai/brains/pull/853) [`6b72d74`](https://github.com/rizom-ai/brains/commit/6b72d740bbd34626f339d99f8c9a1d6f1ead1b2d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Operator-view list rows no longer accept the deprecated `meta` field; give a row's detail lines as `metadata: [text]`. A Studio workspace or Dashboard widget that still sends `meta` is refused with a validation error naming the field.

## 0.2.0-alpha.647

### Patch Changes

- [#846](https://github.com/rizom-ai/brains/pull/846) [`5be493b`](https://github.com/rizom-ai/brains/commit/5be493b073fdffbfa34d0e7cbb5c56b3755d4710) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service reads its own account settings for the current caller with `accountSettings.read()`, in its tools and routes and in every operator callback, loaders and `prepare` included: the caller's own settings, or `null` for a caller without an account or one who has none. Each field the definition marks `secret` comes back as an `AccountSettingsSecret`, whose `reveal()` returns the value and whose `toJSON()`, `toString()`, interpolation and inspection give `[secret]`, so a secret placed by accident in view data, a route answer, a tool result or a log line leaves as the marker. Writes stay with `execute`, tools and routes, and an operator callback's `settings` stays redacted.

- [#846](https://github.com/rizom-ai/brains/pull/846) [`881a78d`](https://github.com/rizom-ai/brains/commit/881a78d94b08a4118f9b48adb5df7af50b275476) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An operator surface acts as its caller. Its callbacks read through an `EntityReader` (`get`, `list` with paging and sort, `count`) at the caller's visibility, in place of `OperatorEntityReader`, whose `search` had no consumer. Inside a service, every operator callback runs as the operator or viewer who called it, so a slot's `entities` captured elsewhere reads and writes as them too, never as the package. A workspace action's `execute` writes the service's own entity types through its `entities`, attributed to the operator and held to the action policy.

- [#846](https://github.com/rizom-ai/brains/pull/846) [`52e956e`](https://github.com/rizom-ai/brains/commit/52e956e691d81534c8b95fcbc944ec9bc5c08f57) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An operator surface's failure reaches Studio in its public form, `{ error, code }`, with the HTTP status its code names. A workspace callback's `SdkError` keeps its code and public message, any other error is `handler_failed`, input or query state its schema refuses is `invalid_input` naming the offending paths, an undeclared action is `not_found`, a request below its permission is `permission_denied`, a stale prepared confirmation is `conflict`, and an answer outside what the surface declares is `invalid_response`. The diagnostic and its cause stay in the declaring package's log; Studio no longer shows the operator a message naming the package and surface, and a callback's own public message is no longer dropped. The Administration workspace refuses an action it does not route by code.

- [#846](https://github.com/rizom-ai/brains/pull/846) [`a2e7db7`](https://github.com/rizom-ai/brains/commit/a2e7db724ee73b295aab8270caf39559ca462242) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service's `GET` route can return the browser to one of the package's own Studio workspaces: `defineRoute({ ..., returnTo: workspace, handle })`, whose handler answers with the workspace's query input, inline literals kept. The runtime checks the answer against the workspace's query as the URL carries it and answers `303` to the workspace with that query and `Cache-Control: no-store`; an answer the query refuses is `invalid_response`, a route answers `no_handler` while no Studio hosts the workspace, and a workspace the package does not bind is refused when it registers. A Studio workspace's definition now carries its query schema's type.

- [#846](https://github.com/rizom-ai/brains/pull/846) [`8a8ff2b`](https://github.com/rizom-ai/brains/commit/8a8ff2b51b74e71441aeebff7057a768152fc0de) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared job's input and result are parsed once. A job is queued with its input as written and parsed by its schema when it runs, whether a tool, a route, an interface, an entity's create route or a workspace action queued it; its result is kept as its handler answered and parsed when its status is read. A transforming schema was parsed again and refused. A workspace action's input reaches the view as the schema's input, and `prepare` and `execute` are each handed it parsed once; a request that goes while a workspace callback runs is answered with the cancellation. An operator surface's `jobs.status` reports a failure in its public form, `code` and public message, instead of the message it was thrown with.

- [#846](https://github.com/rizom-ai/brains/pull/846) [`468104b`](https://github.com/rizom-ai/brains/commit/468104beef91e82a3635e582396ee4d3f0d0d47b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A workspace action can send the operator's browser to a URL it computes, such as a provider's consent page: `defineWorkspaceAction({ ..., launch: { origins } })` declares absolute https origins and its `execute` answers `{ url }`. The runtime refuses, as `invalid_response`, any destination that is not an absolute https URL on a declared origin, carries credentials or is longer than 2048 characters, and Studio sends the page there only after that check and its own https check. A workspace action's `execute` is handed `accountSettings` (`save`, `claim`, `redeem`) for the operator's account; a claim made there names the operator's Studio session, so only that session's account redeems it at the provider's callback.

## 0.2.0-alpha.646

### Patch Changes

- [#845](https://github.com/rizom-ai/brains/pull/845) [`d17741e`](https://github.com/rizom-ai/brains/commit/d17741ee9a90fe7a93ee10aed0fcb7e3d326a620) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A declared route's handler answers with its response schema's input, for a service's routes and an interface's alike: written inline, an answer keeps its literal types, so an enum value needs no cast, and an answer the schema does not accept is refused by the types as well as by the runtime. `@rizom/brain/interfaces` exports `SdkError`, so an interface route throws a coded failure that is answered in its public form, `{ error, code }`, with the status its code names.

- [#845](https://github.com/rizom-ai/brains/pull/845) [`e2c6e83`](https://github.com/rizom-ai/brains/commit/e2c6e8328fb9ba84dfed78bd63933ed33efd50b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineInterface` and `defineMessageInterface` take two arguments, as `defineServicePlugin` does: a header with the interface's `id`, `config`, `accountSettings`, `setup` and, for a message interface, its `channel`, and the behavior that reads the state `setup` returns, whose slots may be written in any order. A behavior slot written into the header, or a slot the interface does not have, is refused. `setup` is given `config`, `lifecycle.onCleanup` and `runtimeState({ namespace, schema })`, a store qualified by the owning package, so two packages declaring the same interface id never share a record. A message interface's cleanups also run when the queue worker shuts down, where its setup runs for delivery.

- [#845](https://github.com/rizom-ai/brains/pull/845) [`74f58e6`](https://github.com/rizom-ai/brains/commit/74f58e6a99d1b60d5323a0da623db98a43a8a8ff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A message interface's inbound attachments are kept as chat keeps its uploads. Each is a `url` the runtime fetches or, new, a `read()` the interface answers with the bytes as a `Uint8Array`, for a platform whose media needs its credentials; never both. Only a trusted sender's or an admin's attachments are read. Each is checked by the message upload policy, kept in the runtime's shared upload store attributed to its sender and channel, and handed to the turn with an `upload` reference a later turn restores. A refused or unreadable attachment is skipped and the sender told, instead of failing the turn, and a message with nothing left to answer starts none. The shared upload store is named once, for the writers and readers that use it.

- [#845](https://github.com/rizom-ai/brains/pull/845) [`8429386`](https://github.com/rizom-ai/brains/commit/84293863b22d4be8a5cf1ac2341fd28bd13d8573) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain/interfaces` exports `defineMessageInterfacePackage({ id, config, interfaces })`: one package that runs several message interfaces chosen from one config. `interfaces({ config })` returns the `defineMessageInterface` definitions the parsed config enables, each its own plugin with its own channel under the package, which owns their runtime state. Every interface is declared over the package's config schema; one declared over another schema, one that is not a message interface, an id declared twice and a package nested in another are refused.

- [#845](https://github.com/rizom-ai/brains/pull/845) [`0e95b92`](https://github.com/rizom-ai/brains/commit/0e95b92f0a40a3b0943d8650c77321431a04b5e9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A message interface answers in the thread a message came from: `send` is given the inbound `channel` with its `threadId`, where it was given only the channel id, so a reply to a threaded message landed outside its thread.

## 0.2.0-alpha.645

### Patch Changes

- [#844](https://github.com/rizom-ai/brains/pull/844) [`0f57861`](https://github.com/rizom-ai/brains/commit/0f57861e865e9a741b2b87e7e15a74851c3d29a6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run topic extraction jobs one at a time. A note added or edited while topic extraction was running could wait about 30 seconds for its topic vote instead of being read as soon as the running extraction finished.

## 0.2.0-alpha.644

### Patch Changes

- [#840](https://github.com/rizom-ai/brains/pull/840) [`8d9a2e1`](https://github.com/rizom-ai/brains/commit/8d9a2e1dcd4135d25c71763af4d5587e9e825c98) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A durable job's failure is recorded in its public form, the `SdkError` data `{ code, message }`, beside the diagnostic message, in a new `lastErrorPublic` column. `jobs.status()` on a service job reports that `code` and, as `error`, its public message: an `SdkError`'s `publicMessage` when it was given one, else the code's standard message, never the message a failure was thrown with, so a status reader never sees what a handler meant only for operators. A failure recorded without a valid public form reads as `handler_failed`. A thrown `SdkError` keeps its code, any other error is `handler_failed`, an answer outside the job's output schema is `invalid_response`, a requester whose account is gone is `permission_denied`, a job no package handles is `no_handler`, a superseded one `cancelled`, and an expired attempt `deadline_exceeded`.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`fbee77b`](https://github.com/rizom-ai/brains/commit/fbee77b9444be83e8f1282a249430da4c907ced7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A generation's `linkInto` on a declared target is refused before anything is saved when the target's metadata does not declare the linked field or list, or cannot hold the link. A declared type's metadata is its frontmatter, so such a link was stored where no read reached it.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`309fed6`](https://github.com/rizom-ai/brains/commit/309fed693c3ae04ad23a279d06bca8058c1d480b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A definition-typed record is read as stored: its body decoded by the type's codec, with image references left as `entity://image/{id}` references instead of resolved to the image's data. `EntityReader.get` used to resolve them while `list` did not, so the two returned different content for one record, and a record read and written back, through an Inbox action, a create route's update or a service's owned writes, could store the image's data in place of its reference. A record written back unchanged is now stored byte for byte. A generation's `linkInto` on a declared target now reads and writes the target's metadata, which is its frontmatter, instead of the body, so extending a list keeps the entries already on it. The read-only entity service that analytics reports are given gains `getEntityRaw`.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`c33189f`](https://github.com/rizom-ai/brains/commit/c33189f0b2527fbf7419a17fca015ff418652639) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain/entities` exports the definition-typed reader as `EntityReader` instead of `DataSourceEntityReader`. It is the reader every context that reads entities is given (data sources, checks, evals, the Inbox, analytics reports and AT Protocol projections), not one particular to data sources. The old name is gone.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`ec7c939`](https://github.com/rizom-ai/brains/commit/ec7c939a4b4389478ac4b0fe0fc7c73347356db1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service template is one declaration, whatever it can do. The `views` slot is gone: a template in `templates` formats a value with `format`, renders it with `renderers.web`, or both, with an optional `description`, instead of a same-name view repeating its schema. A template that neither formats nor renders is refused, as is a generation template that does not format, and the types refuse a renderer for a schema that does not produce JSON. A behavior slot the service does not have, such as `views`, is refused rather than ignored.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`29ac442`](https://github.com/rizom-ai/brains/commit/29ac442e4f090c25f28b1e87228a2a5fb8f467bc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service acting as itself, with no caller (an answer, a job it queued for itself, other slot work), reads and writes its own types as a class plugin does: at every visibility and past the action policy, which governs callers. Other types it reads at its own grant. Writes by a tool caller, a route caller or a job a requester queued stay held to the policy at that caller's level. A steward therefore writes its own type with no grant from the brain.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`7963f25`](https://github.com/rizom-ai/brains/commit/7963f256c4c11009fd333643bffc805a0e9119d8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service writes its own account settings for an account the runtime vouches for. The `tools` and `routes` slots of a service that declares `accountSettings` are given `accountSettings`: `save(values)` writes the current caller's own account, `claim()` returns a single-use state naming the caller's account and, through a browser session, that session's account, and `redeem(state, produce)` consumes a claim before `produce` runs and writes what it returns, from a session of the same account when the claim was made in one. A refused value is named by its field alone. The consent-state lifetime main's LinkedIn import uses, ten minutes and twenty waiting, is now `CONSENT_STATE_LIFETIME` in `@brains/utils/single-use-store`, which the import and the runtime share.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`e18c7c2`](https://github.com/rizom-ai/brains/commit/e18c7c25309f4c489f295c00890d6af9a61828e9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service answers only channels its owner names: `<package name>:<name>`, the same owner its runtime state is kept under. Answering any other channel is refused when the package registers; declaring a contract and asking one stay open, since an asker imports the owner's contract.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`a7178d0`](https://github.com/rizom-ai/brains/commit/a7178d0d135ba4222d8d5c62736786550e1e0403) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service serves HTTP routes. The `routes` slot returns routes declared with `defineRoute` and `protocol`, now also exported from `@rizom/brain/services`, and is given `entities`, `jobs` and `messaging`, which inside a route act as its caller: the signed caller of a protocol route, or nobody in particular on a public one, and a job a route starts is admitted as that caller. Services and interfaces serve declared routes through one runtime, which answers a failure in its public form, `{ error, code }`, with the status its code names: `unauthenticated` (401) for an unsigned protocol call, `invalid_input` (400) for a body that is not JSON or that its schema refuses, a handler's `SdkError` with its own code, `handler_failed` (500) for any other error and `invalid_response` (500) for an answer outside the response schema. The diagnostic stays in the declaring package's log.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`8e4928d`](https://github.com/rizom-ai/brains/commit/8e4928d751ff6addabfbb4b463e20dcc5543aa06) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service declares the entity types it owns in its header's `entities`, and each is installed with the package. The `jobs` and `tools` slots are given one `entities`: definition-typed reads (`EntityReader`) and writes to the owned types (`OwnedEntityWriter`: `create`, `update` and `delete`), both exported from `@rizom/brain/services`. It acts as the current caller: the tool's caller inside a tool, the job's requester inside a running job, and the package's own grant anywhere else. Writes are attributed to that caller and held to the type's action policy at its permission level; a `never` rule closes a type to system tools, not to its owner. A definition the header does not own is refused by the types and at runtime, an id taken at any visibility is refused, and an update or delete of a record the caller cannot see, or one that changed after it was read, is refused. A job handler's context no longer carries an `entities` reader of its own.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`2302529`](https://github.com/rizom-ai/brains/commit/230252986476b8752489a681a87da122ebd6eb51) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service's capabilities belong to its slots, and a call's data to its handlers. The `jobs` slot is given `messaging` and `templates`, as `tools` is, and a job's handler is given only its `input`, `progress` and `signal`. The `subscriptions` slot is given `entities`, which inside an answer acts as the package's own grant, and an answer's handler is given only its `request` and the runtime-supplied `sender`.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`04b829a`](https://github.com/rizom-ai/brains/commit/04b829a4586ac2cf75a0e48d7175e73307346c30) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service answers other packages over the bus by contract. `defineBusContract({ channel, request, response, delivery })` is public from `@rizom/brain/services`, the brain's own contract narrowed to `request` and `command`; gathering stays inside the brain. The `subscriptions` slot returns `answer(contract, handler)` bindings, contract first, whose handler gets the parsed `request`, the `sender` and `entities` acting as the package; an answer keeps the literals it is written with, is checked against the response schema, and is released when the package shuts down. A channel answered twice, or a contract delivered any other way, is refused. The `tools` and `subscriptions` slots, and a job's handler beside `publish`, ask with `messaging.request(contract, request)`, which returns a `BusResult` whose failure is in its public form, and send with `messaging.command(contract, request)`. `BusContract` and `BusResult` are public types.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`4a8d3c7`](https://github.com/rizom-ai/brains/commit/4a8d3c708b793f738f7fb95d29b7d9254ccacee6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A literal returned inline from a `defineTool` `execute` keeps its literal type, with or without parameters, so an enum value in the output no longer needs a cast. A tool's `confirmation` may be a function of its parsed input. A service tool's failure reaches its caller in its public form, `{ success: false, code, error }`: an `SdkError`'s code and `publicMessage`, or else the code's standard message, never the message a failure was thrown with, which stays in the brain's debug log. Refused input is `invalid_input`, and its message names each offending path and why, as main's class tools always have, cut between whole issues to the 1024-character public bound; another error from `execute` is `handler_failed`, an answer outside the output schema is `invalid_response`, and a call whose caller has gone is `cancelled`. Content-generation limits keep their message as `invalid_input`.

- [#840](https://github.com/rizom-ai/brains/pull/840) [`4f8e07e`](https://github.com/rizom-ai/brains/commit/4f8e07ea9afdd7aea384403373287698ae4371e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineServicePlugin` now takes two arguments: a header with the package's `id`, `config`, `accountSettings` and `setup`, and the behavior that reads the state `setup` returns, whose slots may be written in any order; a behavior slot written into the header is refused. `setup` is given `runtimeState({ namespace, schema })`, a store qualified by the owning package so two packages naming the same namespace never share a record. `@rizom/brain/services` exports `SdkError`, `SdkErrorCode`, `SdkErrorData`, `sdkErrorCodeSchema` and `sdkErrorSchema`: a coded failure whose code survives every boundary and whose diagnostic message stays local. Runtime state now stores the schema's input and parses it at every read, so a transforming schema no longer fails on a stored value; a value that does not survive a JSON round trip is refused before it is written, and `compareAndSet` compares the expected value with the stored value as read, answering `false` rather than throwing for one the schema would refuse. Namespaces may be up to 512 characters, and a scoped store is a frozen handle that exposes no storage internals.

## 0.2.0-alpha.643

### Patch Changes

- [#842](https://github.com/rizom-ai/brains/pull/842) [`971f848`](https://github.com/rizom-ai/brains/commit/971f848690f019c8e348180f13cfcf9b1e50636d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio no longer redirects the retired `/cms`, `/account` and `/admin` addresses, so those paths are free for a site or another plugin, and Studio can be mounted at any of them. Old bookmarks to those addresses now get a 404; Studio lives at its configured path, `/studio` by default.

## 0.2.0-alpha.642

### Patch Changes

- [#833](https://github.com/rizom-ai/brains/pull/833) [`4f88b4a`](https://github.com/rizom-ai/brains/commit/4f88b4a70e16f8227b743b6786860debd61d37d6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Preparing and staging a durable asset copies its bytes in bulk again, and staging still owns its copy when the prepared bytes are a Buffer.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`620c219`](https://github.com/rizom-ai/brains/commit/620c2191b8101ffbc605b4398d4b0a1422c8382a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Clearing a cover or social card through `system_update` on a declared entity type now removes it from the record's metadata, and a clear the type would refill, such as one with a schema default, is refused instead of reported as done.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`1890bb9`](https://github.com/rizom-ai/brains/commit/1890bb917780775ef152c9a5622f6223864a53dc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A cover or social card written into a declared entity type's frontmatter — by `system_update`, the image render job or the publish pipeline's asset — now lands in its metadata in the same update, including when it replaces one the metadata already held, instead of reading stale until the next import.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`53da557`](https://github.com/rizom-ai/brains/commit/53da557991ad676545a4674600f0aca4c00fa1ba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` now accepts `instructions`, `agentContext`, `scheduledGeneration` and `evals`, and `@rizom/brain/entities` exports `EntityAgentContextProvider`, `EntityScheduledGenerationDeclaration`, `EntityEvalDeclaration`, `EntityEvalContext` and `EntityEvalFixtures`. A declared type can tell the agent when to use it, ground the agent's turn with records the asker may see, answer the content pipeline's schedule by writing from one or all qualifying sources, and register evals with fixtures that seed, wait for embeddings and reset.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`6250d3d`](https://github.com/rizom-ai/brains/commit/6250d3ddc2fadecb593481388ec956ed534e3b46) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` accepts `analyticsReports`, declared with `defineEntityAnalyticsReport`, which add typed reports to `system_analytics` that read definition-typed entities at the caller's visibility. `@rizom/brain/entities` exports `defineEntityAnalyticsReport`, `EntityAnalyticsReportDeclaration` and `EntityAnalyticsReportContext`.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`5582a05`](https://github.com/rizom-ai/brains/commit/5582a056a065d37c0cb810af3901fa57f8c670f9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` accepts `atproto`, which publishes the type's public records to AT Protocol through the brain's AT Protocol projection registry: a lexicon that names the collection, an optional `isPublishable`, and `buildRecord`, given the validated record, reads as the package and `uploadBlob`. `@rizom/brain/entities` exports `EntityAtprotoProjection`, `EntityAtprotoRecordInput`, `EntityAtprotoPublishConfig`, `AtprotoLexicon` and `AtprotoBlobRef`.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`08bd34c`](https://github.com/rizom-ai/brains/commit/08bd34c26342f629fa2989d8f787f8034622e3b3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` accepts `checks`: scheduled runs whose alerts the brain delivers and shows in the Inbox once per condition. Recurring checks now accept the package-scoped plugin ids declared plugins have. `@rizom/brain/entities` exports `EntityCheckDeclaration`, `EntityCheckContext`, `EntityCheckResult`, `EntityCheckAlert` and `EntityCheckCadence`.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`fa7dd0e`](https://github.com/rizom-ai/brains/commit/fa7dd0e07df1d9d4fd74c8e9d9255220a5cfb628) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` now accepts `create` routing and `attachments`, and `@rizom/brain/entities` exports `EntityCreateRouting`, `EntityCreateRoute`, `EntityCreateResolution`, `EntityCreateContext`, `EntityCreateUploadReader`, `EntityCreateAttachment`, `EntityCreateCheck`, `EntityAttachmentDeclaration`, `MediaAttachmentContext` and `AttachmentProvider`. A declared type decides how `system_create` treats uploads, attachments, content and prompts: it can check a request before the user confirms it, then create, reuse, update or refuse, and the runtime performs the write with the caller's visibility and attribution. A route can also claim upload media types from the upload endpoint. Declared attachment providers are built from a frozen, read-only media context that only reads public records, and `@brains/media-page-composer` providers accept that same context.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`6d00e18`](https://github.com/rizom-ai/brains/commit/6d00e18072e3e64d895b51f12f164d328f6a5b23) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` accepts `dashboardWidgets`: Dashboard widgets declared with `defineDashboardWidget`, the contract services use, bound to loaders that read at the caller's visibility. `@rizom/brain/entities` exports `defineDashboardWidget`, `DashboardWidgetDefinition`, `DashboardOperatorViewBlock`, `EntityDashboardWidget` and `EntityDashboardBindingContext`.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`2e10c13`](https://github.com/rizom-ai/brains/commit/2e10c1388c32a44d301dbf115dd169a4328b5acf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` now accepts the basic entity slots and seeds, and `@rizom/brain/entities` exports `EntityDefinitionConfig`, `EntitySeedDefinition` and `EntitySeedTrigger`. A declared entity can set its entity-type settings through `config` (search, projection sourcing, binary storage, default sort, Markdown import, retired and translated fields, containment, its minimum action policy and publish statuses), migrate stored metadata with `metadataFrom`, be a `singleton`, declare `hasBody`, `coverImage` and a `displayTitle`, enforce a persistence invariant with `validatePersist`, set its own action rule with `actions`, and plant a default record with `seed` once startup content settles, never overwriting an existing one. The retired-field registration check now also applies to a type whose metadata schema migrates stored values.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`80cf591`](https://github.com/rizom-ai/brains/commit/80cf5915cfa772c42e153d67d03ba9f44f332a27) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` accepts `inbox`, which registers an Inbox source for the type: items listed as the package, opened and acted on at the actor's visibility, and acted on through edits the brain refuses when the actor may not take the action or the record changed after it was read. `@rizom/brain/entities` exports the inbox declaration, its contexts and edits, `EntityRecordReader`, and `InboxItem`, `InboxAction`, `InboxActor`, `InboxItemDetail` and `InboxFacetDefinition`.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`72403d7`](https://github.com/rizom-ai/brains/commit/72403d7d7ff7422f0a59db708955c267225ab7a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Metadata written inline in `defineEntity` — a seed, a stub, a decoded document, a create route's resolution or allocation, a generation result — keeps its literal types without an annotation, also from a callback that takes no parameters, and is also accepted read-only.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`386fc50`](https://github.com/rizom-ai/brains/commit/386fc505b04e29932e70cbda82171dacd915d494) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` now accepts `jobs`, `generation` and `stub`, create routes can allocate an entity and delegate to a declared job, and `@rizom/brain/entities` exports `defineEntityJob` with `AnyEntityJobDeclaration`, `EntityJobDeclaration`, `EntityGenerationDeclaration`, `EntityJobContext`, `EntityGenerationContext`, `EntityGenerationRequest`, `EntityGenerationResult`, `EntityGenerationLink`, `EntityCreateAllocation` and `EntityCreateDelegation`. A declared type can run its own durable jobs, generate entities through its own templates in the brain's voice, support `system_generate` with a placeholder stub, and link what it generated into another entity. A create route can write a placeholder and hand its id to a generating job, which fills it in or marks it failed.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`821fdf7`](https://github.com/rizom-ai/brains/commit/821fdf7451ec6fb80ff3cd70d7164cd672aee288) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` now accepts `templates` and `feed`, `defineEntityPackage` accepts `dataSources`, and `@rizom/brain/entities` exports `defineDataSource`, `DataSourceDefinition`, `DataSourceEntityReader`, `EntityDataSourceDefinition`, `EntityFeedDeclaration` and `FeedItem`. A data source either fetches through reads typed by the definitions it names, or lists and shows one declared entity type, with the runtime deriving that type's schema from its definition and handling ordering, paging, filtering, lookup and neighbors. Data source ids are scoped to the package, and templates follow a package data source to its scoped id. A declared feed is written as RSS into every site build, with every record in a preview and only published ones in production, and a malformed item fails the build. Blog RSS feeds no longer break when a post's body contains `]]>`.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`8c263a5`](https://github.com/rizom-ai/brains/commit/8c263a5c7df1b3ebd4125d1350f57ba7544686d1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` accepts `projectionRules`, which derive entities of the type from many sources through the brain's projection runtime, with a function form that hands a rule the registered names of the type's templates. A declared rule writes its own type only, and is given bound reads and generation rather than the services behind them. `@rizom/brain/entities` exports `defineProjectionRule`, `ProjectionRule`, `ProjectionRuleDefinition`, `ProjectionWriteIntent`, `ProjectionJsonObject` and `ProjectionJsonObjectSchema`; a projection rule's reads and generation are now typed without the entity service and AI namespace behind them.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`148aef3`](https://github.com/rizom-ai/brains/commit/148aef3064a8fa9fd6451e42dd332a8b53ed6b8e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `defineEntity` accepts `publish`, which hands the brain's publish pipeline the type's provider and the metadata fields its result id and timestamp go in, and `publishAssets`, which names images the pipeline renders from the type's attachments before a record goes out. `@rizom/brain/entities` exports `EntityPublishDeclaration`, `EntityPublishAssetDeclaration`, `PublishProvider`, `PublishResult`, `PublishImageData` and `PublishMediaData`.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`1aafa6f`](https://github.com/rizom-ai/brains/commit/1aafa6fd17a797d150ffd6b3a9047cbc1b0c97e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Public declarations no longer name Node's `Buffer`, so a consumer compiling without Node types can read them. Upload contents, publish and attachment media data, and AT Protocol blob uploads are typed `Uint8Array`; an attachment provider may return plain `Uint8Array` data, and the runtime takes a zero-copy Buffer view where a Node API needs one.

- [#833](https://github.com/rizom-ai/brains/pull/833) [`332233c`](https://github.com/rizom-ai/brains/commit/332233cdee5a1d48c2c6a529eb75f7ee97aefad4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `@rizom/brain/model` and `@rizom/brain/plugins` compile without Node types. The model entry types the canonical definition as `CanonicalBrainDefinition` and its bundles as `CanonicalBundleDefinition`, so its declarations no longer carry the runtime's database or MCP server, and a tool's `annotations` use a restated `ToolAnnotations` instead of importing the MCP server SDK.

## 0.2.0-alpha.641

### Patch Changes

- [#839](https://github.com/rizom-ai/brains/pull/839) [`aee03f0`](https://github.com/rizom-ai/brains/commit/aee03f0ed4b6edccddea787d9f35a4e68aa1a5c2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A service package's job now reads entries with the access of the person whose request started it, so a guest's job sees only public entries. Before this, a package job read every entry. A job a package starts on its own, such as from a daemon, reads with that package's configured grant, which is public unless the brain grants more. A job whose requester's account is revoked before it runs is refused, and package jobs queued before the upgrade fail rather than run.

- [#838](https://github.com/rizom-ai/brains/pull/838) [`c3a41f5`](https://github.com/rizom-ai/brains/commit/c3a41f5bbb13935e88fd7b3fc2bb4431eac5617e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The predeploy backup waits for the running brain instead of failing on its database lock: every snapshot read opens with a busy timeout, so a writer's lock or a WAL recovery in progress delays the copy rather than aborting the deploy.

- [#838](https://github.com/rizom-ai/brains/pull/838) [`3dfd44d`](https://github.com/rizom-ai/brains/commit/3dfd44d4defb4abf30c2fa68435adc7f955201f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Identity singletons (the anchor profile, the brain character) are read as stored: an `entity://image/<id>` reference in their frontmatter stays a reference instead of being inlined as image data. An anchor profile's photo now reaches the site's layout, and no image data lands in the identity the brain gives its model.

## 0.2.0-alpha.640

### Patch Changes

- [#837](https://github.com/rizom-ai/brains/pull/837) [`eaaa666`](https://github.com/rizom-ai/brains/commit/eaaa66604b6fb5defb801630dd37407007496d1b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new brain's starter character is now written from public content only. Its role and purpose are published on the agent card, the Dashboard and in guest chat, and before this the titles and summaries of shared and restricted notes could shape them.

## 0.2.0-alpha.639

### Patch Changes

- [#835](https://github.com/rizom-ai/brains/pull/835) [`77790ec`](https://github.com/rizom-ai/brains/commit/77790eca4ec185d9905d77a58bec3aa1d7b6cb3d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An anchor profile can carry a photo of the people behind it, `photo: ![alt](entity://image/<id>)`. The site build hands it to layouts as `siteInfo.photo` on sites that present the anchor, and writes the image with the rest.

## 0.2.0-alpha.638

### Patch Changes

- [#834](https://github.com/rizom-ai/brains/pull/834) [`00af65a`](https://github.com/rizom-ai/brains/commit/00af65abbd3714eb46eb32bbdf484f47b4fbc73b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Git broker is no longer replaced automatically when it stays alive but stops completing work, and `/health/operate` no longer degrades on stale Git progress. That backstop existed for a Bun defect that lost subprocess completions (oven-sh/bun#26580), which Bun 1.4.0 fixes. A broker that exits is still replaced once its process group is proven gone, and the replacement reconciles the work it left. The `git-broker-heartbeat-timeout` and `git-broker-progress-stale` supervisor incidents are gone.

## 0.2.0-alpha.637

### Patch Changes

- [#832](https://github.com/rizom-ai/brains/pull/832) [`8cdcb18`](https://github.com/rizom-ai/brains/commit/8cdcb18e64f300529c56fd5b10e2d738d0b58436) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An anchor profile's social links can name a podcast: `platform: podcast` sits next to GitHub, Instagram, LinkedIn, email and website. The anchor profile, site-info, the site build and the fleet registry read one shared list of platforms, and the shared social icons draw a microphone for a podcast.

## 0.2.0-alpha.636

### Patch Changes

- [#831](https://github.com/rizom-ai/brains/pull/831) [`11b7280`](https://github.com/rizom-ai/brains/commit/11b72805aacd377e1ea1db3b36109c57c541eca5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The authoring surface moves into a new `@brains/sdk` package, and the `@rizom/brain`, `/plugins`, `/entities`, `/services`, `/interfaces` and `/templates` entries re-export it. The published surface is unchanged. `defineBrain`, `defineBundle`, `use` and the brain-definition contract move from `@brains/app` into the SDK, and `reasoningEffortSchema` now lives once in `@brains/contracts`.

## 0.2.0-alpha.635

### Patch Changes

- [#830](https://github.com/rizom-ai/brains/pull/830) [`3ab5462`](https://github.com/rizom-ai/brains/commit/3ab5462505b59f406fa15d212ec1d496b76411e5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - MCP clients that ask for progress on a tool call now receive the tool's progress notifications. Before, the progress a tool reported never left the brain.

## 0.2.0-alpha.634

### Patch Changes

- [#826](https://github.com/rizom-ai/brains/pull/826) [`0d0154e`](https://github.com/rizom-ai/brains/commit/0d0154e64e9244d5f6074963de384d6cc033bb2b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Cross-plugin calls that nobody answers are told apart from calls that fail. On a brain without auth, resolving who is behind an actor now finds no one instead of failing; generation refuses the request as unauthorized rather than retrying an outage that never clears. A contact request on a brain without a notifier is now recorded as "no notifier" instead of an unconfirmed delivery. A Web Chat action whose runtime handler fails now answers 500 "Runtime action failed" instead of looking like a missing handler (404). Studio's ask-agent answers 400 with the reason when an agent's reply cannot be read, where it answered 500. An image generation or source render queued with invalid data is now refused when it is queued instead of failing when it runs. A subscription to a typed channel now reports an invalid payload to its sender as a failure instead of a success. A declarative service's `messaging.publish` now reaches every subscriber of the topic, not only the first. `MessageCollector` is no longer exported from `@rizom/brain/plugins`; nothing public used it.

## 0.2.0-alpha.633

### Patch Changes

- [#828](https://github.com/rizom-ai/brains/pull/828) [`a449334`](https://github.com/rizom-ai/brains/commit/a449334d9d2fd31f95a161444008e3ab5b959891) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new opt-in `oauth-broker` plugin lets brains connect LinkedIn without their own LinkedIn app. One central brain holds the shared app and its single callback; each instance brain configures `plugins.linkedin-import.broker` (`url`, `instanceId`, `secret`, `returnUri` ending at `/linkedin/oauth/broker/return`) in place of `oauth`. Connecting starts at the broker, LinkedIn returns to the broker, and the broker sends the owner back with a two-minute, single-use grant that only that instance can redeem for the token. Each instance may start ten connections per ten minutes.

## 0.2.0-alpha.632

### Patch Changes

- [#827](https://github.com/rizom-ai/brains/pull/827) [`61b8521`](https://github.com/rizom-ai/brains/commit/61b85210dfa16fe0b0c5c59d3efcceeff0f00578) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new opt-in `linkedin-import` plugin fills the owner's profile from LinkedIn. Add it with `add: [linkedin-import]` and the instance's LinkedIn app under `plugins.linkedin-import.oauth` (`clientId`, `clientSecret`, `redirectUri` ending at `/linkedin/oauth/callback`). The Anchor gets a LinkedIn workspace in Studio: Connect LinkedIn runs LinkedIn's consent flow and keeps the token in the Anchor's account settings, then the workspace shows each profile field next to LinkedIn's value. Empty fields and placeholders are filled, values the owner wrote are kept. Importing asks for confirmation and refuses when the profile changed since the preview. An Inspect LinkedIn data shapes action returns a redacted summary of the skills, positions, education and certifications domains, for writing their import fixtures.

- [#827](https://github.com/rizom-ai/brains/pull/827) [`143a48c`](https://github.com/rizom-ai/brains/commit/143a48cf57685162c794956bbc186c109a76f7d7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A professional profile takes three new optional fields: `headline`, `industry` and `location`. The professional site's about page sets the headline under the owner's name, above the description, and lists industry and location among the facts. The editorial homepage leads with the tagline, then the headline, then the description. Profiles without the new fields render as before.

## 0.2.0-alpha.631

### Patch Changes

- [#823](https://github.com/rizom-ai/brains/pull/823) [`d08cfe8`](https://github.com/rizom-ai/brains/commit/d08cfe899c89448956b98e9fb07fb6981f3f5cd4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Scheduled generation reaches every content type again. When a brain schedules both newsletters and social posts, the generation trigger now goes to every type's generator; before, whichever generator subscribed first answered for both and the other type was never generated.

## 0.2.0-alpha.630

### Patch Changes

- [#818](https://github.com/rizom-ai/brains/pull/818) [`a100799`](https://github.com/rizom-ai/brains/commit/a1007993f73508ec51af543d5c2e9ddf2d53221f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Creating a doc no longer offers a trusted writer the sections of restricted docs when it asks where the page goes. Create checks and interceptors now see the caller's permission level; the page still takes the next place after every doc.

## 0.2.0-alpha.629

### Patch Changes

- [#775](https://github.com/rizom-ai/brains/pull/775) [`5265fbc`](https://github.com/rizom-ai/brains/commit/5265fbca1e1755ef2d5e3b8c587f34cb106229a3) Thanks [@joannalisiak](https://github.com/joannalisiak)! - A Git checkout behind a symlinked folder keeps one identity before and after it is created. Before, the Git broker named a checkout that did not exist yet by its unresolved path, then refused the same checkout once it existed, because it then resolved to a different path. This happened, for example, on macOS, where the temp folder sits behind a symlink.

- [#811](https://github.com/rizom-ai/brains/pull/811) [`b5ff631`](https://github.com/rizom-ai/brains/commit/b5ff6316e9d6de8fc9b8177100f9cc373ae779a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A docs page lists each section's guides as short rows: the persona, and under it the guide's new optional `summary` frontmatter field, a few words on what the reader brings. The longer `for` sentence stays in the guide's own opening. A section with several guides asks "Which one are you?"; a section with one guide offers it as "Walk it through". The rows rule off like the reference docs below them.

## 0.2.0-alpha.628

### Patch Changes

- [#809](https://github.com/rizom-ai/brains/pull/809) [`192e9b2`](https://github.com/rizom-ai/brains/commit/192e9b28df271bffbb6b26f9a1460b54a6c00438) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Decks show on sites that use the Rizom theme. The theme's scroll-in utility hid every element with the class `.reveal` until a script added `.visible`, and no site loads that script any more; reveal.js names its presentation container `.reveal`, so every deck rendered as an empty page. The unused scroll-in rules are removed.

## 0.2.0-alpha.627

### Patch Changes

- [#807](https://github.com/rizom-ai/brains/pull/807) [`77e79ed`](https://github.com/rizom-ai/brains/commit/77e79ed3715cf86e7a861368faa5a7c0bd30a2d3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A docs page lists each guide with the section its content names, also when the guide was imported before guides had a `section` field. Such a guide's stored metadata lacks the field, and an unchanged file is not imported again, so the guide was left out of its section.

- [#805](https://github.com/rizom-ai/brains/pull/805) [`bfbef10`](https://github.com/rizom-ai/brains/commit/bfbef100edddb555772581f62f748cca16c309a2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Redeploying the same brain version no longer cuts off the old container's in-flight jobs. Both containers' workers shared one worker slot, so the new worker superseded the old one's session: its running jobs became reclaimable and it exited unhealthy. Every worker session now holds its own slot; of the live workers of one version, only the newest takes new work, while the older one keeps its session and finishes what it holds. A crashed worker's session is removed once it has been expired for longer than its timeout and none of its jobs holds a live lease, so it no longer stays behind as a stale session.

## 0.2.0-alpha.626

### Patch Changes

- [#802](https://github.com/rizom-ai/brains/pull/802) [`b9b7193`](https://github.com/rizom-ai/brains/commit/b9b7193794cfb15730a71a007cc5c3c8ee2510d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A conversation's messages come back in the order they were added, also when several share a timestamp. Messages added within one millisecond tied on their timestamp, so recent messages and message ranges could return them in either order.

- [#802](https://github.com/rizom-ai/brains/pull/802) [`c62a570`](https://github.com/rizom-ai/brains/commit/c62a5703abee44f3878ff80cbc2b01799d426214) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The docs plugin adds a `docs:doc-home-header` template: the docs home's first part with the page's head and the configured header but no hero, for a site that draws its own opening below the header and continues the page with later parts.

- [#802](https://github.com/rizom-ai/brains/pull/802) [`37ecfde`](https://github.com/rizom-ai/brains/commit/37ecfde35b89a5f13e522774d93a9ae27ec399cf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A guide can name the docs section it is listed with: `section: Use a brain` in its frontmatter, matching a doc section by name, so a docs page can show each section's guides beside its docs. Absent, it reads as null and the guide is listed on its own. The Brains documentation guides set it: the writer, researcher, consultant and team guides with "Use a brain", the self-hosting guide with "Run a brain".

- [#802](https://github.com/rizom-ai/brains/pull/802) [`ea1cac9`](https://github.com/rizom-ai/brains/commit/ea1cac9c54c55d5448a4b329528d78d131de6261) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The guides plugin adds a `guides:guide-sections` template and its `guides:sections` data source: each docs section as a column of the guides listed with it and its reference docs, the first four shown and the rest behind a disclosure. A docs site composes it under its own section introductions, such as a homepage that opens on using, running and extending a brain. The docs landing page is left out, since the sections introduce it.

- [#802](https://github.com/rizom-ai/brains/pull/802) [`3f7a731`](https://github.com/rizom-ai/brains/commit/3f7a731f651914eea190ef048e08ec09a0c95ca9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain init` scaffolds a site that places its hero section as `home:hero`, the `namespace:name` form `@rizom/site` now requires for schema-first sections.

## 0.2.0-alpha.625

### Patch Changes

- [#803](https://github.com/rizom-ai/brains/pull/803) [`1a1e0f9`](https://github.com/rizom-ai/brains/commit/1a1e0f9c5ee1a05c01339e3aa75abc62f7bdaaf7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When an approved action succeeds but the reply that follows it fails, including a provider decline, the chat shows the action's success result (for example `Completed: Saved note "Roadmap".`) instead of "Error executing …". Only a failure of the action itself is reported as an error, in web chat, Studio chat, chat platforms and MCP.

- [#804](https://github.com/rizom-ai/brains/pull/804) [`96731d4`](https://github.com/rizom-ai/brains/commit/96731d49e6d04c106150b279012d2592c680943b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guests on the public Ask page now see "The AI provider declined this request. Try rephrasing your message." when the AI provider declines their question twice, instead of a generic unavailable notice. Every other guest failure still shows the generic notice, and a declined guest turn is still recorded and settled as failed.

## 0.2.0-alpha.624

### Patch Changes

- [#801](https://github.com/rizom-ai/brains/pull/801) [`c677770`](https://github.com/rizom-ai/brains/commit/c677770733d5d7b12ab8c480388ad9b30292876c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When the AI provider declines a chat turn on content policy, the brain retries that turn once with the same message before any tool has run. If the provider declines again, the reply is "The AI provider declined this request. Try rephrasing your message." instead of a generic error.

## 0.2.0-alpha.623

### Patch Changes

- [#800](https://github.com/rizom-ai/brains/pull/800) [`9db9da5`](https://github.com/rizom-ai/brains/commit/9db9da59b95571bb282e3f4dfb4a45d7ce80cb21) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Several files uploaded in one chat message are each saved as the type asked for. Several essays become several posts under one confirmation, each with the publication date and canonical address stated for it; a text upload saved as a post (or another type that keeps your text) takes the file's text as its own, as pasted text does. Several PDFs kept as notes have their text extracted into each note, with or without Markdown files beside them, instead of being kept as documents. The confirmation lists each file's title, type and stated fields. A PDF asked to become a post is refused with what it can be saved as.

## 0.2.0-alpha.622

### Patch Changes

- [#799](https://github.com/rizom-ai/brains/pull/799) [`adb2416`](https://github.com/rizom-ai/brains/commit/adb241616ff6bcc28b92a00d9538c6a2668fb8ad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Saving pasted text as a portfolio project, a deck, a doc or a post now asks for a missing year, section, title or slide break before the brain asks you to approve the save, in plain words. You answer, then approve once, and the approval shows the complete save: the title and the description, year or section the brain filled in. Approving no longer ends in "Failed: Create" with instructions meant for the agent, and you no longer approve twice. Entity plugins check a create before it is confirmed by overriding `checkCreate`.

## 0.2.0-alpha.621

### Patch Changes

- [#798](https://github.com/rizom-ai/brains/pull/798) [`16a68c4`](https://github.com/rizom-ai/brains/commit/16a68c4dd12f75c316ebcc9d62d43d9df8bb3534) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An older brain's worker no longer runs jobs a newer brain queued. A rolling deploy runs the old and new containers side by side on one job queue, and the old worker could claim the new brain's startup work. Every job now records the version of the brain that queued it; a worker never claims or recovers a job a newer brain queued, and once a newer brain's worker is live, an older worker takes no new work while its in-flight jobs finish. A newer brain asking again for an older brain's pending job hands that job to itself. Each version runs its own worker slot, so the new worker no longer supersedes the old one mid-job. Jobs queued before this release carry no version and stay claimable by any worker; the gate takes effect from the deploy after the one that ships it.

## 0.2.0-alpha.620

### Patch Changes

- [#796](https://github.com/rizom-ai/brains/pull/796) [`90483cf`](https://github.com/rizom-ai/brains/commit/90483cf788c5b1951879b77ef53db61bf1928c75) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Docs and guide pages no longer carry the Brains documentation site's branding on every brain. The docs index opened on "Handbook · Brains docs" and "Build, run, and publish brains.", its head described every brain's docs as "Brains documentation", and every docs and guide page drew a fixed "brains docs" header with Guides, Roadmap, GitHub and "Get Brains" links and a rizom.ai footer — over a site's own header, on sites whose layout brings one. Now the docs index opens on plain "Documentation" and the pages draw no header or footer brand of their own.

  A brain whose docs pages are the whole site sets them in its plugin config: `plugins.docs.hero` (`label`, `title`, `accent`, `lead`), and `plugins.docs.chrome` and `plugins.guides.chrome` (`brand` with an optional `wordmark`, header `links` with an optional `area` marked current on that area's pages, a `cta`, and a `footer` with its own `brand` and `links`). The Brains documentation site keeps its look by setting these to its current copy.

## 0.2.0-alpha.619

### Patch Changes

- [#794](https://github.com/rizom-ai/brains/pull/794) [`29d4a29`](https://github.com/rizom-ai/brains/commit/29d4a290aac28afedd9fbd2c003fa5b0d6828bdd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The organization homepage shows the brain's published public FAQs under the atlas, as the professional homepage does: ranked FAQs first, then the most asked, six at most, each question closed until tapped. The heading is the authored opening's `faqHeading`, or there is none. Organization brains seeded with FAQs had no page that showed them; the band appears once one is published and stays away until then.

## 0.2.0-alpha.618

### Patch Changes

- [#795](https://github.com/rizom-ai/brains/pull/795) [`37acc8a`](https://github.com/rizom-ai/brains/commit/37acc8a63b8a9fa106fa870c84e871ea71cdf6a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Directory sync no longer loses files whose entity type a worker cannot import. During a rolling deploy the previous container's worker shares the job queue and claimed the new brain's startup import; without the new type it skipped those files and the batch completed, so docs.rizom.ai reported a successful sync with no guides. An import job now names the entity types it carries and a worker that does not register one fails the job, which retries on the current worker. The sync checkpoint records which entity types the last scan covered: when the set changes, a startup or import fails, or a worker refused a job, the next sync rescans every file instead of only what changed since the checkpoint. Concurrent sync requests wait for each other instead of the later one reporting "no files to import", the startup run records its own outcome, and a worker process no longer marks the running startup sync as failed. `directory_sync` takes `full: true` to rescan every file on demand.

## 0.2.0-alpha.617

### Patch Changes

- [#789](https://github.com/rizom-ai/brains/pull/789) [`32e8e61`](https://github.com/rizom-ai/brains/commit/32e8e610dc1f770ca749563f0c9a9937c1afcdf9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Several files attached to one chat message are kept together: the brain proposes all of them in one confirmation, listing each file's title and type, and one confirmation saves them all. A file that cannot be saved does not stop the others, and the reply names what was saved. An uploaded note is titled by its first `#` heading, else its file name; a title the user states still wins (a title that only repeats the file name does not count), and the confirmation names the title the note is saved under. An uploaded file's own frontmatter is folded into the note's frontmatter instead of being left in its body. A retry after a failed upload or generation replaces the failed entry it left behind instead of being refused as already existing, when the caller may delete it. A request to change a saved note no longer generates a duplicate "-2" note beside it; the brain is pointed to update the note itself. An attached file is saved through its upload, not re-read from the chat text. A Studio approval card shows what an action did only once it is done. The reply to a confirmed save says what was saved ("Completed: Saved note …"), and while its content is still being processed, that it is saved; only a generation says its draft is generating.

## 0.2.0-alpha.616

### Patch Changes

- [#793](https://github.com/rizom-ai/brains/pull/793) [`a0c05f7`](https://github.com/rizom-ai/brains/commit/a0c05f71262117c789da4926c909ff31f2cd28e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A reply that proposes an action needing confirmation now keeps what the agent wrote and asks for confirmation below it. Before, the whole reply became "Confirmation required.", so an answer written in the same turn, such as a requested triage note, was lost. When the agent wrote nothing, or wrote only the request, the reply is still just "Confirmation required." The MCP chat tool's confirmation response carries the reply as `text`, and basic-MCP evals read it from there.

## 0.2.0-alpha.615

### Patch Changes

- [#791](https://github.com/rizom-ai/brains/pull/791) [`d7cd6c7`](https://github.com/rizom-ai/brains/commit/d7cd6c723f52dc915f5e2a1d2af27ba413c3b163) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A bare weekday now resolves forward from today. The agent's instructions list the date of each of the next seven days, starting today, and say that "Friday" or "by Friday" means the next one on or after today and never a past date. On a Saturday the agent sometimes turned "by Friday" into the day before; with the dates in front of it, it no longer does.

## 0.2.0-alpha.614

### Patch Changes

- [#790](https://github.com/rizom-ai/brains/pull/790) [`ffda957`](https://github.com/rizom-ai/brains/commit/ffda95781512c659f3d53c056b262af4f9560f9f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking a brain about an entity whose content is all frontmatter, such as its style guide, now returns the answer. Before, the citation for that entity carried an empty excerpt, which broke the response contract and turned the whole chat reply over MCP or web chat into a validation error. A citation with nothing to quote now has no excerpt, and a malformed card is left out of a reply instead of failing it.

- [#788](https://github.com/rizom-ai/brains/pull/788) [`e32ef03`](https://github.com/rizom-ai/brains/commit/e32ef03b11da06ded05a1a039be2ad64dd715706) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Text pasted to be saved as a portfolio project, a deck or a doc is kept as written, the way posts are. A leading `# Title` heading becomes the title, and the brain fills in what the type needs: a project gets a card description and the year the text names, saved as a draft; a deck is split into slides on its headings when the text has no `---` separators, keeps its first heading as the title slide, and gets a description; a doc goes after the last page, in the docs' only section or the one the user names. When the year, the section, the title or the slide breaks cannot be derived, the brain asks once, and the save after the answer stores the originally pasted text unchanged, whatever the agent resends; a deck can take a slide per paragraph. A project page shows a body written outside the case-study sections, and listing projects shows each one's description. Generating a deck from a prompt works again: its placeholder kept no slide and failed every generation. A new deck without slide separators gets a validation message in Studio instead of a server error.

## 0.2.0-alpha.613

### Patch Changes

- [#787](https://github.com/rizom-ai/brains/pull/787) [`3eb382a`](https://github.com/rizom-ai/brains/commit/3eb382a06f8b849b5dee6a10467b71037edd162e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each agent step sends a smaller prompt: about 3,300 fewer input tokens per step on both a team brain (from about 14,200 to 10,900) and a personal brain (from about 11,900 to 8,600). The agent resends its whole prompt on every step of a turn, and much of it said the same thing twice. Each system tool's guidance now lives only in that tool's description, which the agent receives with the tool and only when the caller may use it. The Entity CRUD instructions keep the rules that span the tools and the entity type list. The agent-to-agent guidance moved into the `agent_call` description, the site build guidance into `site-builder_build-site`, and the publishing guidance into `publishing_manage`; the identity section no longer repeats the write confirmation rules. The image and document instructions name the current `system_generate` operations. Tool schemas no longer carry the `$schema` draft URI or a confirmation's `expiresAt`.

## 0.2.0-alpha.612

### Patch Changes

- [#777](https://github.com/rizom-ai/brains/pull/777) [`484f1ae`](https://github.com/rizom-ai/brains/commit/484f1ae9d67540fc2b494fb073fe42c9234a17f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The docs footer's theme toggle switches between light and dark again, and its label names the theme it switches to. Header and footer links take their own muted colors again, with the current page emphasized.

- [#777](https://github.com/rizom-ai/brains/pull/777) [`6fe5a04`](https://github.com/rizom-ai/brains/commit/6fe5a044ac5315e0c29075e9d810d0989217822f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Brains can carry moving-in guides: a `guides` plugin with a `guide` entity type for walkthroughs addressed to one kind of user. A guide's frontmatter names who it is for, the recipe it starts from, optionally what it uses from that recipe (`brings`, shown in place of the recipe's own lines), and the material that user already has with what each part becomes; its body is markdown, one `##` stage per heading. Guides render inside the docs chrome at `/guides/<slug>`, with an index of every guide at `/guides`; the docs header links to it. The plugin also offers `guides:guide-band`, the guides as a band for a docs page composed of sections, and the docs plugin offers the docs home in two parts (`docs:doc-home-hero`, `docs:doc-home-sections`) so a site can set such a band between them. The plugin is off by default; a brain adds it with `add: [guides]`.

  The agent answers from them. Someone who says who they are and asks where to start, or how to run a brain of their own, gets the matching guide: the agent lists the guides, reads the one whose metadata fits the person and names it by its title; a how-to question is searched in the docs first. `network_ask` asks peer brains only after this brain's own search found little, and is offered to the agent only while the brain has an approved peer to ask: a tool can declare `isAvailable`, checked as each agent turn starts. An answer's sources include a result whose page the answer links, as well as those it names by title.

  A `system_search` result for a long entity (more than 3,000 characters of text) no longer carries its whole content: its `excerpt` holds the sections that best match the query, within that bound, and `excerpted: true` marks it; `system_get` reads the entity whole. A search scoped to a type the index leaves out (`embeddable: false`, such as `site-info`) answers with `notSearchable` and a hint to list and read that type, instead of an empty result, and the agent is told to search each entity type a user names in one step rather than after a broad search.

  Eval suites in `brain.eval.yaml` can set the `site` and `domain` a suite renders with, and a case can assert the sources a reply shows with `expectedSources` (`id`, optional exact `url`, `cited: false` for a source that must not appear). The requirement judge reads a prohibition ("does not claim X") as met when the reply does not do it. The `docs` suite evaluates the doc-brain composition with its docs and guides; its seed is the docs sync's output for the files it holds (`bun run docs:seed` rewrites them, and `docs:check` fails when they drift).

- [#777](https://github.com/rizom-ai/brains/pull/777) [`3a3c1cc`](https://github.com/rizom-ai/brains/commit/3a3c1cc59afbc65e3ee2848546082a5dd0b311a9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A PDF uploaded in chat and kept as a note gets its text again. The released brain ships as one bundled file, and pdf.js looked for its worker in a file next to it, so every PDF import failed with "Setting up fake worker failed". The worker now loads in the same process.

- [#777](https://github.com/rizom-ai/brains/pull/777) [`f56e414`](https://github.com/rizom-ai/brains/commit/f56e414707fb949357b90164a89a3b1e2ae3bb2e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A writer's own text becomes a post as written. Saving an essay as a post completes what a post needs around the text: a leading `# Title` heading becomes the title, and the brain adds the excerpt, author and draft status. An essay already published elsewhere comes in published, with its original date, and its original address as the page's canonical link. Turning a note into a post keeps the note's text; asking for a post written from a note now writes it from that note's content. Publishing a post keeps a publication date it already has. Saving or replacing with text pasted in the conversation tolerates how agents point at it: empty optional source fields count as omitted, a boundary whose spacing differs from the message still matches when it is unique, and a pasted document with frontmatter starts at its opening fence rather than at the blank lines before it. `boundaryMode: "frontmatter"` selects a pasted document from its opening fence without naming any boundary, and an agent that names the document's own `---` fences as boundaries gets the same selection when those fences are the message's only `---` lines.

## 0.2.0-alpha.611

### Patch Changes

- [#784](https://github.com/rizom-ai/brains/pull/784) [`ab6a42e`](https://github.com/rizom-ai/brains/commit/ab6a42e6f19b29ec65f7094f290748c4516b623b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A changed anchor profile name, email or website is stored as written. Before, saving the profile wrote the previous name back over the new one in the stored profile, so the agent card, the Studio header and the site kept the old name while the brain-data file showed the new one.

## 0.2.0-alpha.610

### Patch Changes

- [#783](https://github.com/rizom-ai/brains/pull/783) [`7e43d69`](https://github.com/rizom-ai/brains/commit/7e43d692258d643c81af09d5467509f3a609cee1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A personal or professional brain starts with only `AI_API_KEY` set. With `SETUP_EMAIL_TO` unset, the notifications plugin boots without a default recipient instead of failing with "Invalid plugin config for notifications", and the brain prints the passkey `/setup` link in the terminal; the setup email is sent once `SETUP_EMAIL_TO`, `SETUP_EMAIL_API_KEY`, and `SETUP_EMAIL_FROM` are set. `brain init --recipe team` now scaffolds the same `auth-service`, `notifications`, and Resend `email` config, so invitations are emailed once those variables are filled in; while they are unset, a team brain starts and Admin → Add a person offers a manual invite link.

## 0.2.0-alpha.609

### Patch Changes

- [#782](https://github.com/rizom-ai/brains/pull/782) [`f0bce99`](https://github.com/rizom-ai/brains/commit/f0bce99259bf97144fd6f8ffa99d4997b6d47a4d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A running brain picks up files added, edited and deleted in `brain-data/` again when the brain lives under a dot-directory such as `~/.local/share` or `~/.config`. The directory watcher ignores dotfiles and dot-directories only inside the sync path (`.git`, `.obsidian`); a dot-directory above it no longer hides the whole tree, which left those changes unseen until the next start.

## 0.2.0-alpha.608

### Patch Changes

- [#778](https://github.com/rizom-ai/brains/pull/778) [`66de6ee`](https://github.com/rizom-ai/brains/commit/66de6ee6c8c1a29d5b4d9220dcc7375dd5e679b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site that declares more than one language is built in each of them. Every route is built in the default language at its own path, and again under each other language's path (`/zh-tw/about`) from copy saved for that language as `site-content/<tag>/<route>/<section>.md`. A page is built in a language only once every section on it has copy in that language, never from the default language's copy; routes fed by a datasource stay in the default language. Each page's `<html lang>` is its language. A page built in more than one language links every version of itself with `hreflang` and `x-default` as absolute URLs from the build's public URL, the sitemap lists every version, and a translated page's navigation lists the pages built in its language at their paths. site-info takes a `translations` block with the site's title, description, copyright and call to action per language; a language is built only once site-info has its block, and its pages wear that chrome. A translated page's head and navigation label come from its route's translation, else the site's title in that language. A page in a language a section has its own drawing for renders that drawing; every other page renders the section's default component.

## 0.2.0-alpha.607

### Patch Changes

- [#771](https://github.com/rizom-ai/brains/pull/771) [`2430974`](https://github.com/rizom-ai/brains/commit/243097482901068f7c866456199478728d014cfa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The shared Ask box draws its scrollbars thin, in the site's rule color on a clear track, instead of the browser's default gray bars: the conversation, the question field, code blocks and the phone sheet alike.

## 0.2.0-alpha.606

### Patch Changes

- [#763](https://github.com/rizom-ai/brains/pull/763) [`25fe0c1`](https://github.com/rizom-ai/brains/commit/25fe0c1f74ea07552df6d9540b49d410425ef989) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site sections read their saved content raw, so an image in a section's content reaches the site as its `entity://image/<id>` reference, and the site renders the image the build writes, instead of receiving it inlined as a data URL. The scoped read view a site build uses now also scopes raw lookups.

## 0.2.0-alpha.605

### Patch Changes

- [#758](https://github.com/rizom-ai/brains/pull/758) [`02cfd7e`](https://github.com/rizom-ai/brains/commit/02cfd7e3aa80d91fef12d432468c64cc31771e81) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `action_item_create` takes a due date: the date a request names, as YYYY-MM-DD, or "none". A due date that is not a date is refused with today's date, so the agent can correct it.

- [#758](https://github.com/rizom-ai/brains/pull/758) [`972bf64`](https://github.com/rizom-ai/brains/commit/972bf645e9a28ab64bce742e807bd458fab8325c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Action items can have a due date. Most cards have none; a card gets one when someone names a date. A due date someone changes on a card the channel pickup found makes the card the board's, so the pickup never overwrites it.

- [#758](https://github.com/rizom-ai/brains/pull/758) [`ba58366`](https://github.com/rizom-ai/brains/commit/ba583664f34c74c28b4f6f168b0e53930b6b03b3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The brain's agent knows today's date (UTC), so it resolves "Friday" or "next week" from it instead of guessing from its training.

- [#758](https://github.com/rizom-ai/brains/pull/758) [`b685764`](https://github.com/rizom-ai/brains/commit/b6857641f37ba66c9eab2770563d95b5957a2776) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The channel pickup gives a card the due date the messages name ("by Wednesday", "end of the month"), resolved from the day the message was written, and moves or clears it when later messages do; a card whose messages name no date gets none. A message that changes one of the channel's cards no longer also adds it as a new card, and a card changed twice in one batch ends as the latest message says.

- [#758](https://github.com/rizom-ai/brains/pull/758) [`6ffc528`](https://github.com/rizom-ai/brains/commit/6ffc528dbf456597154c5fbb0de223306a19e448) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The board shows when a card is due, next to who is on it, and marks a card still to do past its due date Overdue; the open card lists it as Due. The channel note names a card's due date too.

- [#758](https://github.com/rizom-ai/brains/pull/758) [`341189a`](https://github.com/rizom-ai/brains/commit/341189a5052a0b82bbdd39e3b32c37e24145629f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio edits a date field (an ISO date, such as an action item's due date) with a native date picker; clearing it removes the date.

## 0.2.0-alpha.604

### Patch Changes

- [#757](https://github.com/rizom-ai/brains/pull/757) [`019d0e3`](https://github.com/rizom-ai/brains/commit/019d0e3a775e5a5156127f5d20c62d4916f38b0b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio no longer shows the conversation and channel ids of an action item, decision or summary: they are long chat-app ids no one reads, and the channel name stays. A long read-only value in the properties panel now wraps instead of widening the panel, which made it unreadable on mobile.

## 0.2.0-alpha.603

### Patch Changes

- [#756](https://github.com/rizom-ai/brains/pull/756) [`574e51d`](https://github.com/rizom-ai/brains/commit/574e51d74ce4dd65889c6ffc9251d0d096e20b9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The channel pickup's note is posted as soon as the pickup finishes. A job enqueued while handling an event joined that event's operation, so its completion was withheld as a step of a batch, and the note waited for the next restart. Jobs can now be enqueued `detached`, as an operation of their own; the pickup is.

- [#756](https://github.com/rizom-ai/brains/pull/756) [`381719d`](https://github.com/rizom-ai/brains/commit/381719d6a6a73d3955f45f58b3c948522ab3277f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A channel note no longer announces cards deleted before it was posted; a note whose cards are all gone is dropped instead of posted.

## 0.2.0-alpha.602

### Patch Changes

- [#754](https://github.com/rizom-ai/brains/pull/754) [`666ba2a`](https://github.com/rizom-ai/brains/commit/666ba2a20c7af3d74f89d3d8ab0027dd1f163c90) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `ask-content` moves from the core bundle to the chat bundle, beside Web Chat, its reader. A brain without the chat bundle no longer lists an Ask content entity type that nothing shows; every brain with chat keeps it, and existing `ask-content` notes are unchanged.

- [#755](https://github.com/rizom-ai/brains/pull/755) [`07f8a24`](https://github.com/rizom-ai/brains/commit/07f8a241522e3b58c9b2732f3af0a273272f4569) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Chat messages and cards name their channel as the chat app does ("#executive-room") instead of carrying Discord's composite channel id, which also broke the board's layout. A card whose channel has no name shows the app ("Discord") rather than the id, including cards stored before this change.

- [#755](https://github.com/rizom-ai/brains/pull/755) [`76d9eed`](https://github.com/rizom-ai/brains/commit/76d9eed0d2f1857f8873f7b1e88d1aa8a3e5e2f4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The channel action item pickup leaves requests to the brain (an @mention and the brain's answer) to the brain itself, so asking the brain for a card no longer adds a second one. A task the messages state twice, or one the channel already has an open card for, is added once. A card goes to the member the messages name: a linked speaker is known by their member name, and a member who did not speak can own a card too.

## 0.2.0-alpha.601

### Patch Changes

- [#753](https://github.com/rizom-ai/brains/pull/753) [`218fe3c`](https://github.com/rizom-ai/brains/commit/218fe3c7e8574f2f4439dd8f9785337871d87af0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each Brain process uses about 25–40 MB less memory at rest. The Git broker's RPC client now loads on first connection, so Effect's RPC, Schema and HTTP modules no longer run their load-time setup in the runtime bundle's top level, which had made JavaScriptCore compile that whole ~1.4M-instruction body in the supervisor, web and worker processes.

## 0.2.0-alpha.600

### Patch Changes

- [#739](https://github.com/rizom-ai/brains/pull/739) [`a119ef1`](https://github.com/rizom-ai/brains/commit/a119ef13ad00c05e53e32472f7b0fa613ad65538) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking the brain for an action item creates a whole card: a new `action_item_create` tool on the action board writes it open, requested by the caller, from the conversation it was asked in and at the board's visibility (`shared` on a team brain), assigned to the member named, to the caller who takes it on, or to nobody. Action items no longer go through `system_create`, which could not set their capture time and status and made them public.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`7ca05ec`](https://github.com/rizom-ai/brains/commit/7ca05ec6f4f3880f0a6357f52aea939a26a26052) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A shared action item written by conversation memory no longer counts as edited on the board just because its file records its visibility: the entity service's own fields, now one exported list (`ENTITY_SYSTEM_FIELDS`), are ignored when telling a card the board owns.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`583e6e6`](https://github.com/rizom-ai/brains/commit/583e6e67b4040c2785b8a943c86f6dba7cc4a27b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The cards a channel pickup adds are announced in the channel: the brain pins each source message with 📌 and posts one short note listing the cards, with an Undo button per card. Notices are recorded with the pickup's bookmark and posted by the process running the chat app when it hears the pickup finish, or at the next start when a post failed or the process restarted.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`514584b`](https://github.com/rizom-ai/brains/commit/514584b9d85960da9a75ef7ba442653dae87d4a4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain picks up action items from the chat spaces it is configured for (`spaces`), without anyone mentioning it: each stored message wakes a job that reads the space's messages after a saved bookmark, with earlier ones as context, and adds a card for each action item they commit to, requested by its speaker and assigned to its owner when they have a brain account, at conversation memory's visibility. A catch-up at startup and daily queues any space whose messages are past its bookmark.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`5a183b2`](https://github.com/rizom-ai/brains/commit/5a183b29bd1515015aeed3ffc6e68927c87094fa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The channel pickup revises its own cards when later messages change them: a card someone else takes over gets its new owner and text, and a card the conversation calls off or reports done is withdrawn for good. Cards the board has moved, noted, edited or reassigned are never changed. The channel note lists what was updated or withdrawn.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`3b478cb`](https://github.com/rizom-ai/brains/commit/3b478cb7922709dc1e4724998791395ed30fedbf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Undo on a channel notice takes the card back: the card is deleted unless the board has already changed it, the notice strikes it through with who removed it, and the pickup never writes that card again. A card the board changed stays, and the notice says so. Chat interfaces send a click on any space notice to `chat:space-notice-action`, and the plugin that posted the notice answers with its new content.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`0423923`](https://github.com/rizom-ai/brains/commit/0423923d9543863f4ed1e26a5fc4ca510742c853) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A card found in conversation also records who it was assigned to, so a card whose owner someone changes counts as the board's, like one moved, noted or edited. The shared card writer can revise a found card's title, text and owner, and leaves every card the board has touched as it is.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`fa36dbf`](https://github.com/rizom-ai/brains/commit/fa36dbf1de65e76aff6f1501874c9a21d01c557f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The conversation service no longer broadcasts `conversation:digest` every few messages; nothing listened to it. `ConversationDigestPayload`, `conversationDigestPayloadSchema` and the service's digest configuration are gone. A plugin that follows a conversation listens to `conversation:messageAdded` and reads the stored messages it needs.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`2deb9d7`](https://github.com/rizom-ai/brains/commit/2deb9d7023dbfd4bc6d5451fe4ec6fec2ec9c9a1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Conversation memory drops its whole-conversation summary projector, which nothing in a running brain called since projection became scheduler-only: the summary extractor, its prompt and AI template, the source reader, the space eligibility check (which never matched a Discord space) and the admin "Conversation memory coverage" widget that measured it. Their evals go too. The plugin's configuration keeps only `memoryVisibility`; the other options were read only by the projector. Stored summaries and decisions are still read, listed and recalled.

- [#739](https://github.com/rizom-ai/brains/pull/739) [`245a8ef`](https://github.com/rizom-ai/brains/commit/245a8ef5ea5a1465c03f20c32bf9949dbb50e3b8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Each message a chat interface stores for a configured space records the space it belongs to (`spaceId`, e.g. `discord:<channel id>`), so plugins can tell a space's messages apart without parsing the chat SDK's composite channel ids, which selectors do not match.

## 0.2.0-alpha.599

### Patch Changes

- [#751](https://github.com/rizom-ai/brains/pull/751) [`592b0e7`](https://github.com/rizom-ai/brains/commit/592b0e7ba80af24b9b16d6b7b405552da7c84f71) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Overview is redesigned. A status line under the title says whether the brain is running and how its job queue stands. A Last 24 hours band shows every event of the day as a light; choosing one highlights its row. Needs you lists failures first, and its rows offer their links as buttons. What happened reads as a timed log grouped by time of day and leaves out failures already listed under Needs you. Each source shows its figures on its collapsed row, and the brain's runtime facts sit in one card that is always visible.

## 0.2.0-alpha.598

### Patch Changes

- [#735](https://github.com/rizom-ai/brains/pull/735) [`9711864`](https://github.com/rizom-ai/brains/commit/9711864bd00590a352f62f13847ab3190b3ac293) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Account passkey registration now drops unknown fields from the credential response instead of rejecting it, matching passkey sign-in.

- [#729](https://github.com/rizom-ai/brains/pull/729) [`bc6dc25`](https://github.com/rizom-ai/brains/commit/bc6dc251cd744afc2350947e4febd1cc7f5f099d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A keyboard-focused card or row title in Studio now rings the whole card or row it opens. Titles in the board, Inbox and Administration lists are clamped to two lines, which clipped their own focus ring to a sliver beside the text; the row now draws the ring 6px outside itself, clear of its text.

## 0.2.0-alpha.597

### Patch Changes

- [#727](https://github.com/rizom-ai/brains/pull/727) [`552c5fe`](https://github.com/rizom-ai/brains/commit/552c5fed70e2d4af56cd37d575fe3906f1e0924c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keyboard focus rings in Studio and the dashboard sit at one of two distances: 2px outside buttons, links and disclosure summaries, and 2px inside fields, panes and navigation rows. Links, back buttons, summaries and quiet record links drew theirs 3px or 4px out, and Studio's navigation rows 3px in.

## 0.2.0-alpha.596

### Patch Changes

- [#725](https://github.com/rizom-ai/brains/pull/725) [`859a765`](https://github.com/rizom-ai/brains/commit/859a765df620909f3bee9d094c06e48ef7120a24) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `playbook_manage` status, start, and send-event results state each fact once, so a status refresh on the onboarding playbook carries about 3.4–4.6 KB instead of 8–10.6 KB. The active run appears only in `activeRun`; `runs` is replaced by `otherRuns`, a summary (id, playbook, current state, status) of the other runs in scope, omitted when there are none. The state's instructions, Done When, and transitions appear only in `currentState`, and `validEvents`, `operatorActions`, and `blockedEvents` now list event names of those transitions instead of repeating them. The per-state `guidance` text and the configured `lifecycle` map are gone: the active-playbook context of each turn carries the state, its goal status, and the event rules, the goal verdict stays in `activeRun.gateVerdicts`, and the registered instructions list the configured lifecycles. `guidance` now appears only after an operator action, naming that action and its source state. The unread XState run snapshot is no longer returned.

## 0.2.0-alpha.595

### Patch Changes

- [#723](https://github.com/rizom-ai/brains/pull/723) [`bc97019`](https://github.com/rizom-ai/brains/commit/bc97019d33a717c4b9c1f151e3f20c9d32dd6e0b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Operator views no longer emit the old `declarative-*` and `operator-*` class names (`declarative-detail-master`, `declarative-columns`, `operator-key-values`, `declarative-card` and others); no stylesheet read them. Their elements carry data attributes instead (`data-detail-master`, `data-columns`, `data-facts`, `data-card`, …), alongside the existing `data-block` and `data-operator-blocks`. Disclosures keep their class hooks, which are passed through the host component's `className`.

## 0.2.0-alpha.594

### Patch Changes

- [#722](https://github.com/rizom-ai/brains/pull/722) [`9bd1b58`](https://github.com/rizom-ai/brains/commit/9bd1b58d8a55b5d17f0898fba303896d25f30dcd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Saving a pasted document that starts with frontmatter no longer takes a failed attempt first: `system_create` now says the frontmatter `---` fences belong to the content, so the agent selects the document after the save instruction instead of treating the fences as delimiters. A first `system_create` or `system_update` request that fills in a user-message source hash is no longer refused as "changed after the proposal"; the hash is checked only when an approval is replayed. `system_analytics` names each report's params without repeating the report's description, which the tool description already carries, so every agent call sends about 200 fewer tokens.

## 0.2.0-alpha.593

### Patch Changes

- [#721](https://github.com/rizom-ai/brains/pull/721) [`708d158`](https://github.com/rizom-ai/brains/commit/708d158447147d8102ba4981780e2a4ee25f3948) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An open table row in Studio now looks like an open list row: the same accent edge on a neutral tint, instead of the card surface. Lists and tables beside an open detail share one selection style.

## 0.2.0-alpha.592

### Patch Changes

- [#718](https://github.com/rizom-ai/brains/pull/718) [`1b2f18b`](https://github.com/rizom-ai/brains/commit/1b2f18bc3282f11da720631f9fd262585c3269ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The console's layout conditions are one canonical set. Every `@media` and `@container` rule in the app controls, the operator renderer and Studio is one of the named conditions in `@brains/app-ui-react/breakpoints`, and a test rejects any other. The near-duplicate widths that had drifted apart now share one value: 700px rules move to 720px, and 860px, 960px and 1000px rules move to 900px, so layouts switch at the same widths across the console.

## 0.2.0-alpha.591

### Patch Changes

- [#717](https://github.com/rizom-ai/brains/pull/717) [`6ddbdf7`](https://github.com/rizom-ai/brains/commit/6ddbdf79c1bc510bc399b0fb1cc21beda1f2d214) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Action items and decisions are stored as flat files: a card added on the board is named after its title (`action-item/order-name-badges-k3f9a2.md`), an Inbox card is `inbox-<source>-<item>` and conversation memory is `<conversation>-<type>-<n>-<hash>`, with no colon to nest them in folders. Existing ones move to their flat ids once startup content settles, keeping their content, visibility and dates.

- [#716](https://github.com/rizom-ai/brains/pull/716) [`d058a1f`](https://github.com/rizom-ai/brains/commit/d058a1f4cf5612c0445f7f408c03787bb3df0cde) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a tool call fails and the model ends its turn with no text, the reply now reports the tool's error instead of arriving empty. `playbook_manage` tells the model that `action=start` requires `playbookId`, and an action missing a required field returns a readable error naming the field. The playbook entity instructions name `playbook_manage action=status` instead of the removed `playbook_status`.

## 0.2.0-alpha.590

### Patch Changes

- [#715](https://github.com/rizom-ai/brains/pull/715) [`ff7e335`](https://github.com/rizom-ai/brains/commit/ff7e33579f76efa2278219bf7c1c834bc8fcaa92) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Chat source lists name and link each source without its excerpt, in the web chat (the guest Ask box) and in Studio's chat thread.

## 0.2.0-alpha.589

### Patch Changes

- [#714](https://github.com/rizom-ai/brains/pull/714) [`3780862`](https://github.com/rizom-ai/brains/commit/37808629ea6d5192cb522721a0741df2430c237b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Board is now a team capability. `action-board` is no longer part of the `chat` bundle; the team recipe adds it alongside `docs`, so personal and professional brains no longer get the Board, Inbox card tracking or the `action_item_update` tool. Action items extracted from conversations still appear in the Library and on the Overview. A brain that wants the Board without the team posture adds it explicitly with `add: [action-board]`.

## 0.2.0-alpha.588

### Patch Changes

- [#712](https://github.com/rizom-ai/brains/pull/712) [`b9b5e53`](https://github.com/rizom-ai/brains/commit/b9b5e538a91c39a4a5fecfb8bc742d5f31e4da95) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio shows a site build's real outcome, and a build after a failed one renders again. A brain's web and worker processes each kept their own copy of the build status and wrote it back whole, so one could erase the other's update: a build that published could still show as failed. Status records are now read and written back atomically by every process. A build with unchanged inputs used to skip publication even right after a failed build; it now renders and publishes again until a build succeeds.

- [#713](https://github.com/rizom-ai/brains/pull/713) [`5312f34`](https://github.com/rizom-ai/brains/commit/5312f34e940e85817011ee52310cce4dc1f4edd7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard's site health widget renders without React warnings: it passed `class` instead of `className` and gave its fixed children as unkeyed lists, so every render logged warnings.

## 0.2.0-alpha.587

### Patch Changes

- [#710](https://github.com/rizom-ai/brains/pull/710) [`8ea6226`](https://github.com/rizom-ai/brains/commit/8ea62265d48981a2f25c5c21909ded6fdc4245fb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - FAQ sources no longer keep an excerpt. Each source is one line in the body: its title linked to its address and the brain it came from. FAQs stored with quoted excerpts under their sources are read without them and written without them on their next save or import.

## 0.2.0-alpha.586

### Patch Changes

- [#709](https://github.com/rizom-ai/brains/pull/709) [`533891a`](https://github.com/rizom-ai/brains/commit/533891a6e04303a7932b0058636117d06cb723a3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An open card or row in Studio no longer has its accent edge drawn on its text. While a detail is open, the list or table beside it keeps a 14px gutter on every row, so the marker sits clear of the open row's title and the titles stay aligned, and the open row takes a faint neutral tint that shows even on a board column of the same colour as the card.

## 0.2.0-alpha.585

### Patch Changes

- [#708](https://github.com/rizom-ai/brains/pull/708) [`42b4250`](https://github.com/rizom-ai/brains/commit/42b425085ef058e8ff474e5c7d9f9325eb03a7df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Searching a large brain no longer freezes its worker. Search ranked each candidate's keyword match with a full-text query run once per entity, three seconds on a book corpus and long enough on a small server to miss the worker's heartbeats, so builds were killed and retried and Studio's build buttons stayed locked; the matches are now found once per search.

## 0.2.0-alpha.584

### Patch Changes

- [#707](https://github.com/rizom-ai/brains/pull/707) [`1afc54f`](https://github.com/rizom-ai/brains/commit/1afc54fed98f124c2eff2a2d9dba5f85b3191ec8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An FAQ's sources live in its body, not its frontmatter. The body uses the shared structured content layout: the answer under "## Answer", the sources as a list of links (with the brain each came from, and what it said as a quote below), then any alternative answers. Studio's form loses the long sources block; existing FAQs are read as before and written in the new layout on their next save or import.

## 0.2.0-alpha.583

### Patch Changes

- [#706](https://github.com/rizom-ai/brains/pull/706) [`af6562c`](https://github.com/rizom-ai/brains/commit/af6562c47a58863dde11ccae8b6d9815a19c5194) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Structured entity bodies keep their markdown. Reading a section used to rebuild its text from plain words, emphasis and strong only, so links, inline code, code blocks, quotes and headings inside a field were lost on the next save. A section now reads back exactly as written, list items included, and a custom field parser receives the section's markdown.

## 0.2.0-alpha.582

### Patch Changes

- [#698](https://github.com/rizom-ai/brains/pull/698) [`9a30c7c`](https://github.com/rizom-ai/brains/commit/9a30c7ce1c6f7c16ce209c4211a59edb3a639434) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The ⌘K palette names every search hit the way Studio does, through its type: a Brain Character hit reads as its name ("Profound Specialist") instead of its id, and the Brain Character's name is now part of its searchable metadata.

## 0.2.0-alpha.581

### Patch Changes

- [#702](https://github.com/rizom-ai/brains/pull/702) [`4d7f623`](https://github.com/rizom-ai/brains/commit/4d7f623c4df9dfcf4fdafecd70b20ff8939f1aba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain that crashed during a large import starts again in seconds. Recovering the import batches a crashed start left open read the whole job queue once per batch, so each crash made the next start slower until it missed its startup deadline every time; a batch's jobs are now found through an index on their root job.

- [#701](https://github.com/rizom-ai/brains/pull/701) [`4a8b28e`](https://github.com/rizom-ai/brains/commit/4a8b28ed24df9b18d418b256ba425acb09088132) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's workspace cards hold together at every width. Blocks embedded in Studio now lay out by the width they are given, not only the window's, so beside the section navigation a board pairs its columns instead of squeezing four into a narrow pane, two-column pages stack, and rows wrap. A matrix lays out by its own width in any host, and a board card stacks its title over its actions in a narrow column, so titles no longer break mid-word. Facts flow into columns on wide pages and give a long value its own line. Routes tables span their column and read as compact entries on phones. Action forms gain a `textarea` control, used for a board card's details. Fields use the interface's type size on desktop, keeping 16px on phones and touch screens. Dialog and menu shadows no longer draw a pale halo on the paper climate. An empty series collapses to its timeline, Traffic's overview totals caption their change instead of repeating the total, Content sync's runs read like Site's builds, and a run of skipped site builds folds into one entry.

## 0.2.0-alpha.580

### Patch Changes

- [#700](https://github.com/rizom-ai/brains/pull/700) [`6c0edde`](https://github.com/rizom-ai/brains/commit/6c0eddefe8e4401a8e4fab08ab5475baa44c8c0b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's editor no longer shows frontmatter as JSON on any entity type. Lists and objects read as content; a record or unknown value is read-only instead of a blank box that would overwrite it. Fields written by the brain rather than a person show as read-only facts and disappear when empty: where an FAQ, decision, summary, link, mail item, reply draft, contact request, social post, agent, book, newsletter, SWOT or wish came from. People show by name, never by id, and internal hashes and refresh state are off the form. Decisions are headed by their text and summaries by their channel and day, not their ids.

## 0.2.0-alpha.579

### Patch Changes

- [#699](https://github.com/rizom-ai/brains/pull/699) [`d0e5a7f`](https://github.com/rizom-ai/brains/commit/d0e5a7f9e15e54213b700f3579f016a3fb80b9bd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain no longer stalls its worker for seconds at a time under heavy content changes, which on a small server let the supervisor take the worker for hung and stop the brain. The local database client gives the event loop a turn whenever a run of statements has kept it for 50 ms, so timers and the worker's heartbeat keep running; deleting an entity removes its keyword-search row by rowid instead of reading the whole search index; a job deduplicated by key reads only that key's active jobs, through a new index; the embedding backfill runs once the brain is serving instead of holding up its start; and removing entities whose files are gone checks every entity of a type, not only the first 1,000.

## 0.2.0-alpha.578

### Patch Changes

- [#697](https://github.com/rizom-ai/brains/pull/697) [`c088ccd`](https://github.com/rizom-ai/brains/commit/c088ccda264377d50c7755179dd05718a28a3cd0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's editor shows an action item the way the board does. Assigned To lists people by name and adds them from the brain's members; Requested By names who added the card. Where a card came from (origin, channel, source, capture time) shows as read-only facts and disappears when empty, the body hash is no longer on the form, and the page is headed by the card's text instead of its id. Entity adapters can now name an entry for display with an optional `displayTitle`, and schemas can mark fields for Studio with `studioWidget` metadata (`members`, `people`, `provenance`, `hidden`).

## 0.2.0-alpha.577

### Patch Changes

- [#696](https://github.com/rizom-ai/brains/pull/696) [`4a45567`](https://github.com/rizom-ai/brains/commit/4a45567fe67b49c65ac8abeff55bddfbf42f4787) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A card on the Board is assigned to one of the brain's members: New card and Track as action item offer the members (everyone but suspended people) instead of a free-text name, and the card stores the member's id with the name. An assignee who is not a member is refused. Across Studio, an optional dropdown now starts on an empty "None" choice instead of preselecting its first option.

## 0.2.0-alpha.576

### Patch Changes

- [#695](https://github.com/rizom-ai/brains/pull/695) [`9435145`](https://github.com/rizom-ai/brains/commit/9435145a9d1168b0d620573ee75a1bba68ceb4b5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Board no longer reports what you can see: a move, a note, a tracked Inbox item or a new card shows itself on the board, and only a problem (a card that moved underneath you, one that is gone) gets a message. New card's form closes and clears once the card is added, and the note on how many Done cards the board shows is gone. Across Studio, a form whose action has nothing to report clears itself instead of saying "Completed.", and an action reply with no fields shows no result box.

## 0.2.0-alpha.575

### Patch Changes

- [#693](https://github.com/rizom-ai/brains/pull/693) [`7377890`](https://github.com/rizom-ai/brains/commit/7377890011efcad3216cbc6f5820e32cf8519240) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site builds of large brains use less memory and stay closer to linear time: each page is prepared as it is rendered, a few at a time, so a build no longer holds all of its pages; the input fingerprint hashes each page instead of the whole build, route generation and the image scan read entities a page at a time, a book's sections are read through the slug index, Tailwind reads the classes collected while pages render instead of scanning every page, and a theme page reads its neighbours' fields without loading their text. An unpaginated index, such as `/books`, now lists every entity rather than the first 100.

## 0.2.0-alpha.574

### Patch Changes

- [#686](https://github.com/rizom-ai/brains/pull/686) [`9215754`](https://github.com/rizom-ai/brains/commit/921575475d110922ffa7440ff85ea776e6649f45) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio links in documents and Chat render as styled links again; following an external link asks first in a proper dialog instead of dropping an unstyled prompt into the paragraph.

  Studio names things the way people write them: "New note", "New FAQ", "New series", "Ask Content" and "Site Info" instead of "New Notes", "New faq", "New serie", "Ask Contents" and "Site Infos"; field and prompt labels keep acronyms ("OG Image", "Canonical URL", "AI", "LinkedIn"); choice lists show "Published" rather than "published"; and Studio copy uses American spelling ("Summarize body").

  Studio names entries by their title instead of their id: skills by name and FAQs by question in lists and editor headings, Overview's recent activity ("Resilience Is Not Redundancy" · "Post updated"), and ⌘K search results. Administration names passkeys "Synced passkey" or "Device passkey" as Account does, and Site shows when the live copy was published and how many pages it has, keeping the build id with the render details.

  Studio speaks plainly: a new entry asks for a "File name" and says where it saves; path errors, the delete confirmation and folder lists drop storage jargon; lists count "entries" once (no pager for a single page); Guest chat reads "Turn on guest chat", "$0.00" and "0 bytes of 4 MB"; Traffic says which days have no traffic collected; and dashboard cards link to "Open Site" and "Open Publishing" rather than "Open in Studio".

  New entries open on Source, read "Not created yet" until they exist, offer a "Create" action and say why it is unavailable; a blank new entry is no longer "unsaved". ⌘K offers Studio's own pages (Overview, Chat, workspaces, Account, and every collection on search) and no longer spell-checks the query. Administration and Account agree on linked identities (a passkey is a sign-in credential), Account names only the sections it has, a new operator lands in Studio after registering their first passkey, and derived skills keep their names across reruns instead of being deleted and recreated.

  Studio looks right in the details: the collapsed rail centers Commands, glyph buttons such as "•••" no longer wrap on phones, phone titles keep three lines before clamping, Chat's composer shows one focus ring, captioned figures (Guest chat, Traffic) line up in columns, a selected row reads as selected rather than as an error in the dark climate, and a failed site build shows its actual error instead of "Handler returned failure". A port set through `plugins.webserver.productionPort` now also sets the local site URL, so the first-passkey setup link printed at startup uses the right port.

  The console strip's Studio door opens Studio itself rather than its `/cms` redirect alias, a singleton that does not exist yet is named by its title, and Overview names entries written by projections (derived skills and topics) by their titles too.

  Only public turns and site visitors' questions become draft FAQs; an operator's own Studio Chat questions no longer land in the Inbox as FAQs.

  Prompts whose title is still the old generated form are corrected at boot ("…AI Response", "…LinkedIn"); titles you edited are kept.

  Obsidian vault bases take the same names as Studio's collections ("FAQs.base", "Site Content.base"); a base under its earlier name moves once, keeping any edits.

## 0.2.0-alpha.573

### Patch Changes

- [#694](https://github.com/rizom-ai/brains/pull/694) [`8a74229`](https://github.com/rizom-ai/brains/commit/8a7422918abeaee4f8ed448e3b2607bf404a01c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Board has a New card button: a title, optional details and an assignee add a card to To do. A card added by hand records who added it and when, and shows "Board" where other cards show their channel or the Inbox.

## 0.2.0-alpha.572

### Patch Changes

- [#692](https://github.com/rizom-ai/brains/pull/692) [`34154cf`](https://github.com/rizom-ai/brains/commit/34154cfc4f6126be21349515372c4c934c91f8ea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Search returns only entity types the brain loads. Rows left by a plugin the brain no longer runs used to take result slots and log an error on every search. An unknown entity type now reports itself as unknown rather than as a failed registration.

## 0.2.0-alpha.571

### Patch Changes

- [#691](https://github.com/rizom-ai/brains/pull/691) [`b0ae327`](https://github.com/rizom-ai/brains/commit/b0ae32764292843a6c211c198a2a75f2aee917e8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A passkey setup link that cannot register says why: its delivery has not been confirmed, it was already used or expired, or its delivery address is no longer valid. It used to report every case as "Passkey registration user is unavailable".

## 0.2.0-alpha.570

### Patch Changes

- [#687](https://github.com/rizom-ai/brains/pull/687) [`d343cb9`](https://github.com/rizom-ai/brains/commit/d343cb9e486841acd8741d48783a408fb618f089) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Slack member an Admin has attached to a person now speaks with that person's role, the same way an attached Discord user does. A revoked or suspended binding drops the speaker to public; unbound Slack members still follow `slack:*` permission rules.

- [#689](https://github.com/rizom-ai/brains/pull/689) [`b445dc9`](https://github.com/rizom-ai/brains/commit/b445dc94e3a7e72c6977647aba2b573132c0add1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The `topic-distribution` report is now a distribution. Each topic carries `sources`: the visible source entities whose current extraction votes support it, merged topics folded in, so a source may count for several topics. Topics are sorted by that count. A new `coverage` counts the visible source entities that extraction reads, how many it has read in their current version (`attributed`), and how many are pending extraction (`unattributed`), so a partly extracted brain does not read as a settled one. With no topics, `unextracted` now counts only the sources extraction reads; when a caller sees source content but extraction reads none of it, the report returns `outsideExtraction` instead, pointing to `system_search` without saying topics are on their way. Content extraction never reads, such as entities outside its visibility or drafts it skips, is left out of `coverage`. Previously the report listed topic ids and titles only, and the agent could not say which topics were most common.

## 0.2.0-alpha.569

### Patch Changes

- [#684](https://github.com/rizom-ai/brains/pull/684) [`3fc892c`](https://github.com/rizom-ai/brains/commit/3fc892c84d2f683113eed0e5abd16c3ddf6811a5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entity type can retire frontmatter fields it no longer uses. Stored entities carrying a retired field still load, and the brain removes the field from them on start, including from synced files. Blog posts retire `ogDescription`, `twitterCard` and `atprotoUri`, which nothing read; publishing a post to ATProto no longer writes its record URI back into the post.

  Agents retire `cardObservedAt`, `cardLastCheckedAt`, `a2aEndpoint`, `did` (the agent page shows `brainDid`) and `anchorDid`. The card refresh loop now keeps its failure counts, unavailability and stale deadlines outside the agent, starting from the values the agent already carries.

  Newsletters retire `buttondownId` and `resendBroadcastId`; sending no longer writes the provider delivery id into the newsletter.

  Docs retire `sourcePath`, and site content retires `routeId` and `sectionId`, which repeated the section's `route:section` id.

  Decisions and action items retire `spaceId`, `sourceSummaryId`, `sourceMessageCount` and `projectionVersion`. An action item is now written in its trimmed shape on any save, so the rewrite on start migrates stored cards completely.

  Conversation summaries retire `conversationId` (the summary's id is its conversation), `entryCount` (counted from the body) and `projectionVersion` (already part of the source hash).

  Links retire `domain`; the link list, link page and ATProto record take the hostname from the URL.

  Traffic snapshots retire `week`, `start` and `end`: a snapshot's days fix its ISO week and dates.

  Mail items retire `source.senderKey` and `source.domain`, which nothing read. A type can now retire a field inside a frontmatter object, and a persist validator no longer sees retired fields.

  Email reply drafts retire `updatedAt`; a draft reports its update time from the entity.

  A type can list translated fields: stored keys its parser still reads to fill their new place, never written back. Action items use it for `timeRange`, which was kept in stored cards; the next start removes it.

  Directory sync writes an imported file back in its stored form when the brain drops one of its fields, so a brain bootstrapped from an older content repository cleans its files too.

## 0.2.0-alpha.568

### Patch Changes

- [#685](https://github.com/rizom-ai/brains/pull/685) [`45caedb`](https://github.com/rizom-ai/brains/commit/45caedbbd913f88f32461f38c023278c3db41307) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a synced file omits its visibility, the brain keeps the entity's stored non-public tier and now writes it back into the file, so the file no longer understates who can see the entity.

## 0.2.0-alpha.567

### Patch Changes

- [#683](https://github.com/rizom-ai/brains/pull/683) [`03e9285`](https://github.com/rizom-ai/brains/commit/03e9285d867deefaf66ba35a75e716d3e5a1c3a6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Recheck the full public FAQ revision after semantic confirmation, settle auxiliary generation and embedding usage across hits, misses and failures, and count persisted answered-before replies through their existing durable capture identity without reclassification. Keep unreported work unknown and propagate guest cancellation to auxiliary providers.

  Stop old web and worker writers before rollout. Older answered-before replies without capture provenance need manual count reconciliation; existing capture claims and receipts must not be expired, removed or replayed automatically. Mixed-version operation and downgrade are unsupported.

## 0.2.0-alpha.566

### Patch Changes

- [#664](https://github.com/rizom-ai/brains/pull/664) [`fe97986`](https://github.com/rizom-ai/brains/commit/fe9798645d407b13c580222854ba5f7fb09dc450) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio has a Board under Work: the team's action items in To do, Doing, Blocked and Done columns. Drag a card to another column, or use its Move menu; a card someone else already moved is reported rather than overridden. Open a card to read its text and notes, and add a note. Filter the board to a project, a value of the brain's `projects` grouping, and see the project's counts and blocked cards. Blocked cards appear in the Inbox with Resume, Done and Drop, and an Inbox item can be tracked on the board as a card. In chat, `action_item_update` moves a card or adds a note. Cards moved, grouped or edited stay put when a conversation is summarized again. Studio Overview lists blocked action items under Needs you and links to the board.

  Action item frontmatter is trimmed to what a card uses: status, capture time, its conversation or Inbox source, and flat `assignedTo` and `requestedBy` entries (`{ name, id }`). Items stored in the earlier shape are read as before and rewritten in the trimmed shape on their next change.

## 0.2.0-alpha.565

### Patch Changes

- [#679](https://github.com/rizom-ai/brains/pull/679) [`3f08d82`](https://github.com/rizom-ai/brains/commit/3f08d8286b54505da81814eabffd77f92b8ac55e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The style guide also wins over voice wording in a generation request. The precedence statement now covers the request's additional instructions as well as the template's, and the agent is told to write `system_generate` prompts from what the user asked for, without adding "engaging", "a compelling hook", "invite discussion" or other voice directions of its own.

## 0.2.0-alpha.564

### Patch Changes

- [#677](https://github.com/rizom-ai/brains/pull/677) [`00ca271`](https://github.com/rizom-ai/brains/commit/00ca2717771a96e3cb064d113cbce2cfbca596c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site build goes ahead of embeddings and projections in the job queue, so a new brain's site is built once its first import is stored instead of after every entity is embedded and read.

## 0.2.0-alpha.563

### Patch Changes

- [#672](https://github.com/rizom-ai/brains/pull/672) [`a2e3e92`](https://github.com/rizom-ai/brains/commit/a2e3e92ec1f5067d462929a19624b40f5089de1d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `port` in `brain.yaml` now sets the port the production server listens on, not only the URLs the brain prints. An explicit `plugins.webserver.productionPort` still takes precedence.

- [#673](https://github.com/rizom-ai/brains/pull/673) [`8a82dff`](https://github.com/rizom-ai/brains/commit/8a82dff9418c6b4961945af2a02581d96cb0f5cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Built-in commands such as `brain tool` now refuse `--remote` instead of ignoring it and booting a local brain against the same data. Remote mode applies to the brain's own commands, e.g. `brain build-site preview --remote <url>`.

- [#676](https://github.com/rizom-ai/brains/pull/676) [`b2e1d9d`](https://github.com/rizom-ai/brains/commit/b2e1d9dac7e2cb97790e1d6cdfb96d292ac0473a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A generation that dies with its worker no longer leaves its entity stuck at "generating". When the job queue fails an expired attempt for good on reclaim, it now runs the handler's terminal error callback, which the queue skipped before; generation jobs use it to mark a still-generating placeholder failed. If `system_generate` cannot queue its job at all, it removes the placeholder it just created instead of leaving it behind.

- [#625](https://github.com/rizom-ai/brains/pull/625) [`b94a75c`](https://github.com/rizom-ai/brains/commit/b94a75c7c5dda9dada4131fc5768ff4821b3518b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Asking to create a note from an upload with changes (rewritten, restructured, summarised or translated) now generates a new note from the upload's content instead of importing the original unchanged. Importing an upload as-is still preserves its wording.

## 0.2.0-alpha.562

No changes in this release.

## 0.2.0-alpha.561

### Patch Changes

- [#668](https://github.com/rizom-ai/brains/pull/668) [`2abd6d1`](https://github.com/rizom-ai/brains/commit/2abd6d1e4434c1e119232d0f39441a355b4431a9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Directory sync no longer re-imports the brain's own exports. Auto-sync commits what the brain writes, and the next periodic pull listed those files as changed and queued an import job for each, which could only skip. Changed markdown files whose content already matches their stored entity are now left out of the pull's import batch; a pull whose changes are all such echoes queues nothing and still advances its checkpoint.

## 0.2.0-alpha.560

### Patch Changes

- [#661](https://github.com/rizom-ai/brains/pull/661) [`9881c9e`](https://github.com/rizom-ai/brains/commit/9881c9e2bb89e14ff06618567270d6b1a376545d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prompt copies follow their defaults. Each prompt the brain writes into `prompt/` now records the hash of the default it was written from (`defaultHash`). At startup an untouched copy is replaced when its default changes, so improvements to built-in prompts reach existing brains; an edited copy is kept and logged once its default has moved. Copies from before this change are stamped when they still equal the default and otherwise kept and logged as unverified overrides; delete one to restore its default. Copies are now stored under the template key generation reads, and stale copies written under a template's short name are removed.

- [#659](https://github.com/rizom-ai/brains/pull/659) [`368d83e`](https://github.com/rizom-ai/brains/commit/368d83eb626bf8ec44433ddaef7353b5502f383e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Generated content follows the style guide on voice and form. When a style guide is supplied, the system prompt now says that it governs voice, tone, wording and form, while the template governs the task, required content, length, platform constraints and output format; on a conflict about voice or form, the style guide wins. The template's instructions are no longer repeated at the top of the user prompt, which had doubled their weight against the style guide.

- [#665](https://github.com/rizom-ai/brains/pull/665) [`8b1039d`](https://github.com/rizom-ai/brains/commit/8b1039d2e75edcdd0e76b365c439d72330bfccbf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Generation templates hold the task and the style guide holds the voice. The LinkedIn, newsletter and portfolio templates no longer set their own tone, hooks, line breaks, structure, engagement questions or closings; they keep their length, hashtag, subject-line and format constraints and defer voice and form to the style guide. Blog excerpts, deck and series descriptions and generated site sections now receive the style guide's voice too (site sections only from a public style guide), still without identity injected. "Engaging" and "compelling" wording is gone from generation prompts, and the social-media generation eval runs with the style guide like real generation does.

## 0.2.0-alpha.559

No changes in this release.

## 0.2.0-alpha.558

### Patch Changes

- [#658](https://github.com/rizom-ai/brains/pull/658) [`2ef9585`](https://github.com/rizom-ai/brains/commit/2ef9585165c575c4de60e41f659d7b51aaf6fe5a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Slugs keep the letters and digits of every script, so a Chinese, Japanese, Korean or Cyrillic title gets an id and URL of its own instead of an empty slug. Topic and skill ids derived from such titles are now the same on every run; before, each extraction gave them a new random id, replaced the entity and triggered itself again, an endless loop of embedding and extraction jobs. Text with no letters or digits at all is named by a stable hash of the text.

## 0.2.0-alpha.557

### Patch Changes

- [#653](https://github.com/rizom-ai/brains/pull/653) [`7f2beaa`](https://github.com/rizom-ai/brains/commit/7f2beaa754bfb308cdaed240af773b2b21112ab3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An agent whose ATProto brain card is reported unavailable again, without a new stale deadline, keeps its deadline in place in the agent's frontmatter instead of having it moved to the end.

- [#650](https://github.com/rizom-ai/brains/pull/650) [`4127492`](https://github.com/rizom-ai/brains/commit/41274926c24f76ae0f174905c7e4e280cfa43609) Thanks [@yeehaa123](https://github.com/yeehaa123)! - When a Git pull is interrupted, a startup that later fails during inherited-work reconciliation or Git initialization now records the recovery as failed, as connect, startup replay, and initial-sync failures already did. Before this fix, sync status kept showing a `pulling` run while directory sync was disabled.

- [#654](https://github.com/rizom-ai/brains/pull/654) [`d031b9b`](https://github.com/rizom-ai/brains/commit/d031b9b14529fa4af6ed5e1fa0fc209b325c70db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A message interface built on the public `MessageInterfacePlugin` now releases its progress tracking when it shuts down: pending delayed cleanup is interrupted and tracked progress events are cleared after the interface's own `onShutdown` runs.

- [#657](https://github.com/rizom-ai/brains/pull/657) [`e365b80`](https://github.com/rizom-ai/brains/commit/e365b80df0149b3985ced660fd4b22387fdc6eb2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Work is no longer lost when the job queue refuses an enqueue because another process held the queue's write lock past the enqueue budget. Each of these is enqueued again until the queue admits it:

  - A requested site build. It is retried first after one debounce window, then backing off to once a minute.
  - A scheduled or catch-up recurring check run. It is retried until the next scheduled run supersedes it, or until the check is unregistered or stopped.
  - A FAQ capture or fold, a topic extraction wakeup, and a scheduled social post or newsletter generation. These are retried until the plugin shuts down.
  - A publish asset preflight. Each retry re-reads the entity, so nothing is queued for an entity that is no longer published or whose asset already exists.
  - A watched file change in directory sync. It is retried until its sync generation stops.
  - The embedding job of an entity just created or updated. The entity write now resolves without throwing, and the embedding is retried once per entity, with the latest content winning, until the entity service closes. The startup embedding backfill still covers a retry pending when the process exits. Directory sync's import wait no longer polls an empty job id until it times out.
  - A generated post's cover or social image. The generation job now succeeds, because the post exists, and the image is retried until the plugin shuts down.

  Retries start after a second and double up to a minute.

- [#651](https://github.com/rizom-ai/brains/pull/651) [`b00fe78`](https://github.com/rizom-ai/brains/commit/b00fe7876f0ab8205eafabf782ed343a8ed4489d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Studio workspace can declare `publishesEntityTypes: true` to receive the editor's publication actions for the entity types it covers. Studio no longer assumes the content pipeline publishes; the Publishing workspace now says so itself.

- [#647](https://github.com/rizom-ai/brains/pull/647) [`9cdf93e`](https://github.com/rizom-ai/brains/commit/9cdf93e68dedd27902954a6e679586f7c9c894e9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A topic that absorbs a near-duplicate keeps its place when topics are trimmed to the ceiling. The weakest topic is judged on the votes after the merge, so the topic that gained the duplicate's votes is no longer dropped and re-minted with a new description.

## 0.2.0-alpha.556

### Patch Changes

- [#648](https://github.com/rizom-ai/brains/pull/648) [`ea68ab1`](https://github.com/rizom-ai/brains/commit/ea68ab15013bd88aac44d9593259e7115576b5be) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site builds stay linear in a brain's size: the entity store indexes entities by type and slug, so a page finds its entity and a section's themes without reading the whole store. A book's section page carries only what it shows, so a build of a large book brain holds the text once.

## 0.2.0-alpha.555

### Patch Changes

- [#641](https://github.com/rizom-ai/brains/pull/641) [`6af4612`](https://github.com/rizom-ai/brains/commit/6af461268f80c8f17c54b5af5c557e0999295800) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Changes the worker makes, such as content synced from git, now reach every plugin that follows entity changes: site metadata, publish preflight, playbook evidence, AT Protocol projections and the brain card, and the git export. FAQ reconciles where the embedding was made. Plugins can no longer subscribe to entity or embedding events in one process only.

## 0.2.0-alpha.554

No changes in this release.

## 0.2.0-alpha.553

### Patch Changes

- [#639](https://github.com/rizom-ai/brains/pull/639) [`d45f056`](https://github.com/rizom-ai/brains/commit/d45f056270ac84ef6a030bee787989ddc0056cff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The web and worker processes tell each other about entity changes. A brain's identity, and Studio's activity feed, follow writes made in either process, such as content the worker syncs from git, without a restart.

## 0.2.0-alpha.552

### Patch Changes

- [#632](https://github.com/rizom-ai/brains/pull/632) [`fc9c13a`](https://github.com/rizom-ai/brains/commit/fc9c13abe1c72c6c132c0e3c95ffe745f4930333) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace gray-matter's legacy YAML dependency chain with the existing maintained YAML 4 parser, removing sprintf-js from the runtime dependency graph. Preserve YAML/JSON frontmatter, existing octal/base-60 numeric meanings, custom fields, visibility handling, dates, binary values, and publishing-required colon-string quoting through an explicitly owned frontmatter schema.

  Executable JavaScript frontmatter headers are now rejected, including empty executable-language blocks. Parsing is stateless, so document reads do not retain raw content or share mutable parsed objects. Regenerated YAML may use equivalent quoting or binary-tag notation; values and body text remain covered by old-reader round-trip controls.

  This change does not ship downstream application overrides or establish published/deployed consumer adoption.

## 0.2.0-alpha.551

### Patch Changes

- [#636](https://github.com/rizom-ai/brains/pull/636) [`37e7602`](https://github.com/rizom-ai/brains/commit/37e7602b6db26eeff2f3db48bee6a898b2b187b7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site build may run for 30 minutes: Karl's 4,198 pages took 11 minutes, past the previous 10-minute deadline.

## 0.2.0-alpha.550

### Patch Changes

- [#635](https://github.com/rizom-ai/brains/pull/635) [`f4be0fb`](https://github.com/rizom-ai/brains/commit/f4be0fb4157f48ef6b4dce551ea76bafdda15910) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A job type can be exclusive: the queue claims a second job of it only once the first settles. Site builds are exclusive and get a 10-minute deadline, so a waiting build no longer runs out its deadline inside a claimed job.

## 0.2.0-alpha.549

No changes in this release.

## 0.2.0-alpha.548

### Patch Changes

- [#633](https://github.com/rizom-ai/brains/pull/633) [`8ba21e3`](https://github.com/rizom-ai/brains/commit/8ba21e3956f5f5aaa13680c69152a0e9f49b770c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site builds take turns instead of running preview and production at once, and EPUBs are zipped with the runtime's native DEFLATE, which cuts the memory a book shelf's EPUBs leave behind by about two thirds.

## 0.2.0-alpha.547

### Patch Changes

- [#630](https://github.com/rizom-ai/brains/pull/630) [`9d69e23`](https://github.com/rizom-ai/brains/commit/9d69e23a60a88de3732047af853c6d789906b8e2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A books site's work horizon fits its page: a long run of years without books folds into one break, year labels stand only under years with books and never widen the axis, the horizon appears from the narrowest screen its spines fit, and a shelf too crowded for full spines narrows them and leaves their titles to hover and the year list.

- [#631](https://github.com/rizom-ai/brains/pull/631) [`2ad1b13`](https://github.com/rizom-ai/brains/commit/2ad1b13148f8edb7912327d96b0af8426a4bb067) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An EPUB's chapters are split in one pass, so a book of thousands of sections renders in a fraction of a second instead of blocking the worker.

## 0.2.0-alpha.546

### Patch Changes

- [#628](https://github.com/rizom-ai/brains/pull/628) [`d69e206`](https://github.com/rizom-ai/brains/commit/d69e206da5761a8e4b5697a1148b50234959d318) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every book with sections can be downloaded as an EPUB from its title page. The EPUB is the `epub` format of the registered `book:epub` view template, written into each site build at `/books/<id>.epub`.

## 0.2.0-alpha.545

### Patch Changes

- [#627](https://github.com/rizom-ai/brains/pull/627) [`d886a56`](https://github.com/rizom-ai/brains/commit/d886a56a1636fd6da044ec07254069c13b00a33a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard's knowledge map draws every topic territory, not only the 18 largest.

## 0.2.0-alpha.544

### Patch Changes

- [#626](https://github.com/rizom-ai/brains/pull/626) [`9e9caed`](https://github.com/rizom-ai/brains/commit/9e9caed4704a719678a9d0e618035007e54c168c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A topic merges only into a topic that owns at least half of its nearest sources; a broad topic whose sources are spread stays. The knowledge map measures territories against the types topics are drawn from, which the topics plugin now answers for other plugins.

## 0.2.0-alpha.543

### Patch Changes

- [#624](https://github.com/rizom-ai/brains/pull/624) [`aff9cc4`](https://github.com/rizom-ai/brains/commit/aff9cc43804b2f6da52e0cd9b13beac0517aaf45) Thanks [@yeehaa123](https://github.com/yeehaa123)! - OG images, printable PDFs and deck carousels render from registered view templates: a template declares components per output format, and media attachment providers look their template up by name.

## 0.2.0-alpha.542

### Patch Changes

- [#623](https://github.com/rizom-ai/brains/pull/623) [`b95e217`](https://github.com/rizom-ai/brains/commit/b95e2176b93bbc2676f0a11c966284adbf04febe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A topic that owns none of its nearest sources joins the topic that owns most of them, and the knowledge map files each source under the topic it sits closest to.

## 0.2.0-alpha.541

### Patch Changes

- [#622](https://github.com/rizom-ai/brains/pull/622) [`df914fb`](https://github.com/rizom-ai/brains/commit/df914fbebd42f3563a9bb963c972d95bd6719ef7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a large corpus, the knowledge map files each source under the topic it was found nearest to, so territories hold their sources.

## 0.2.0-alpha.540

### Patch Changes

- [#620](https://github.com/rizom-ai/brains/pull/620) [`107c26a`](https://github.com/rizom-ai/brains/commit/107c26af8ba078ac02b40097cf8a7c3637307964) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The knowledge map stays bounded however large the corpus. Up to 600 sources it draws the whole corpus as before; beyond that it draws the topics and the sources nearest each of them (eight per topic, read from stored embeddings), so a book brain's dashboard loads again instead of timing out while the map lays out thousands of points. The homepage atlas always draws every published essay, talk and project. Map ids stay within the view's limits for deeply nested entries, and an entry without a heading is labelled by its page name, as a section by its siglum.

## 0.2.0-alpha.539

### Patch Changes

- [#615](https://github.com/rizom-ai/brains/pull/615) [`5968c00`](https://github.com/rizom-ai/brains/commit/5968c005bc312244e05c65e92ad2ad7be4605fe8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The analytics plugin runs in evals: its reports read stored snapshots and need no Cloudflare, so traffic questions are covered by eval cases (`traffic-overview` for a traffic question, `traffic-by-entity` with `firstDays` for how a piece did after publishing).

## 0.2.0-alpha.538

### Patch Changes

- [#614](https://github.com/rizom-ai/brains/pull/614) [`6b2c162`](https://github.com/rizom-ai/brains/commit/6b2c162b924138dbc55e2292fdec458d996dc64f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A search result's and a source's excerpt is the entity's text, not its frontmatter. Where a query does not appear literally — the usual case for a semantic match — the excerpt used to begin with the entity's raw frontmatter ("--- title: '6' book: ecce-homo …"); a source read directly showed the same.

## 0.2.0-alpha.537

### Patch Changes

- [#613](https://github.com/rizom-ai/brains/pull/613) [`e8590df`](https://github.com/rizom-ai/brains/commit/e8590df6f06f0275fce501de1a4098025f7228e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A chat answer's sources are named and linked as the site shows them. A book section is cited by its siglum ("EH-Weise-3") rather than its bare number, and links to its reading page wherever the site cites its type, in Studio's chat as in the guest Ask; Studio's source list no longer shows each source's raw record.

## 0.2.0-alpha.536

### Patch Changes

- [#612](https://github.com/rizom-ai/brains/pull/612) [`2b37c8b`](https://github.com/rizom-ai/brains/commit/2b37c8b6827c67c87295abfc2b31d9acf6e01298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A template's component can no longer ask for data its schema does not supply. `ComponentType` checked props bivariantly, so a component could require a field the datasource never declared; the book's missing section number got through that way. Props are now checked as an ordinary function parameter. Templates whose components read the link fields site-builder fills (blog, decks, portfolio, agents, the personal and professional homepages, social posts) declare a render schema built on a shared `renderedLinkFields`, so those fields are parsed at render rather than assumed.

## 0.2.0-alpha.535

### Patch Changes

- [#611](https://github.com/rizom-ai/brains/pull/611) [`dac577e`](https://github.com/rizom-ai/brains/commit/dac577e4a0416f3a8feb5cd80030047c20af1cad) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Traffic reports count `/cms` pages, Studio's path before it was renamed, among the owner's own pages instead of in the top pages readers read.

## 0.2.0-alpha.534

### Patch Changes

- [#609](https://github.com/rizom-ai/brains/pull/609) [`031d887`](https://github.com/rizom-ai/brains/commit/031d88734a596c9f7737c0b7d5207c432a69862b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book section's page shows its place again: "section 112 of 181" instead of "section of 181". The page template's schema now carries the section's position.

## 0.2.0-alpha.533

### Patch Changes

- [#610](https://github.com/rizom-ai/brains/pull/610) [`e7704d7`](https://github.com/rizom-ai/brains/commit/e7704d715688d491a7c71e3a81d3e7ee956a081c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Studio Traffic workspace ignores query keys it does not own, such as the `offset` Studio keeps for a list, instead of failing to load.

## 0.2.0-alpha.532

### Patch Changes

- [#608](https://github.com/rizom-ai/brains/pull/608) [`68ea348`](https://github.com/rizom-ai/brains/commit/68ea3483a63c7c2ddb2c963ab4fe3e5235f33bcb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book section too long for one entry reads as one section. The importer records on each book which entries continue the one before, and counts the sections the edition prints. On the reading site, a split section shows its whole text from any of its entries, previous and next step over it as one, the book's score draws it once at its full length, and "section n of total" counts sections, not entries.

## 0.2.0-alpha.531

### Patch Changes

- [#607](https://github.com/rizom-ai/brains/pull/607) [`e7f4a8c`](https://github.com/rizom-ai/brains/commit/e7f4a8c0b905030347fe3a0cf6fba08258ed8410) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio and web chat answer a failure of their own (a workspace that cannot load its data, an upload that cannot be promoted, an agent or runtime action answer that does not parse) with 500 instead of 502. A proxy in front of the brain, such as Cloudflare, replaces an origin 502 with its own page, so the reason never reached Studio.

## 0.2.0-alpha.530

### Patch Changes

- [#606](https://github.com/rizom-ai/brains/pull/606) [`ea43e46`](https://github.com/rizom-ai/brains/commit/ea43e4648a979c7abe907dade6157c20b56c3b1a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio collections that are still initializing end their wait with "Collections are not ready yet. Try again." even when the wait budget runs out as a response arrives, instead of surfacing the raw initializing error.

- [#604](https://github.com/rizom-ai/brains/pull/604) [`9b457d1`](https://github.com/rizom-ai/brains/commit/9b457d13c022ec1a98c70cf4ae9336ff59422f9f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Traffic workspace chart draws a day Cloudflare sampled like any other day, naming it an estimate on hover, instead of in the warning colour that made the estimated history its boldest bars.

## 0.2.0-alpha.529

### Patch Changes

- [#605](https://github.com/rizom-ai/brains/pull/605) [`b8ec541`](https://github.com/rizom-ai/brains/commit/b8ec54114b82ba94416293c7586f1f9bc1c9796b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Near-duplicate topics merge again. Once every source has been read, topics whose stored embeddings sit close together are judged once by the merge prompt. A duplicate leaves, and its votes count for the topic it duplicates, so "Bildung", "Cultural Education" and "Educational Formation" no longer take three of a brain's topic slots. Distinct verdicts are remembered, and a brain without embeddings keeps every topic.

## 0.2.0-alpha.528

### Patch Changes

- [#603](https://github.com/rizom-ai/brains/pull/603) [`0efcc76`](https://github.com/rizom-ai/brains/commit/0efcc7632843e71d21f40b357ecf49f5b48a2ed8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `publishing-cadence` counts a piece in the month it was published (its creation month only when never published) and takes `entityTypes` and a `from`/`to` month range; `content-health` takes `staleDays` (default 90) and `entityTypes`.

- [#602](https://github.com/rizom-ai/brains/pull/602) [`d87354f`](https://github.com/rizom-ai/brains/commit/d87354fefb417244a1e7424ead1c461695bb1bcf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Studio Traffic workspace no longer fails when its period select is set to "All": All now covers every recorded day, from the first traffic snapshot to yesterday, and a period it does not know reads as the last 30 days.

## 0.2.0-alpha.527

### Patch Changes

- [#601](https://github.com/rizom-ai/brains/pull/601) [`2561fc2`](https://github.com/rizom-ai/brains/commit/2561fc26e2a90874c80a30e117c1b569d5c3015d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Topic titles name one concept other brains can match. A title that joins two concepts ("Design and Craft", "Mind/Body"), or is built on a term the brain excludes through the topics plugin's new `excludeTitleTerms` (a book brain's author, so no "Nietzschean Philosophy"), never becomes a topic. An existing topic with such a title leaves once every source has been read, and the next-best challenger takes its place from the votes already stored.

## 0.2.0-alpha.526

### Patch Changes

- [#599](https://github.com/rizom-ai/brains/pull/599) [`cc5e3cf`](https://github.com/rizom-ai/brains/commit/cc5e3cfecc4944d09aa1ea6c9a0a1395cfaa1371) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Operator views gain a `series` block: values over ordered points drawn as bars, up to a year of days, with a point able to read "no data" apart from zero, carry a marker for an event that day, and take a tone. Each bar names its reading on hover; the axis shows the first and last labels and the peak. Studio workspaces and dashboard widgets both accept it.

- [#599](https://github.com/rizom-ai/brains/pull/599) [`b777c2e`](https://github.com/rizom-ai/brains/commit/b777c2ee9acd15668fabbd567094f169504bf107) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The dashboard gains a Traffic widget (admin): pageviews and visits for the last 7 days against the 7 before, the week as a chart, and a link into the Studio Traffic workspace through the new `traffic` launch target.

- [#599](https://github.com/rizom-ai/brains/pull/599) [`a5de9bc`](https://github.com/rizom-ai/brains/commit/a5de9bcdaa8957125662a995ba4100da5bc2172e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio gains a Traffic workspace (admin): pageviews and visits for the last 7, 30 or 90 days against the period before, the busiest day, the owner's own pageviews counted apart, a daily chart with publish dates marked and sampled days toned, the most-read published pieces linked to their entities, top pages, referrers and countries. It reads the traffic reports over the stored snapshots. `traffic-by-entity` now tells the model to use `firstDays` for how a piece did after publishing.

## 0.2.0-alpha.525

### Patch Changes

- [#598](https://github.com/rizom-ai/brains/pull/598) [`b282632`](https://github.com/rizom-ai/brains/commit/b282632c6dee99ffd42f8f3f1882826c61298797) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Editing a brain's prompts takes effect on the next call instead of after a restart. For topics, an edited votes prompt re-reads every source, and topics chosen under the earlier prompt leave once the corpus has been read again, unless the new votes support them.

## 0.2.0-alpha.524

### Patch Changes

- [#597](https://github.com/rizom-ai/brains/pull/597) [`ca345ba`](https://github.com/rizom-ai/brains/commit/ca345bab558ac68e68b48c7212583e3cc147286e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `traffic-by-entity` joins the traffic reports in `system_analytics`: pageviews per published piece, matched to its page through the site's entity display, busiest first, with its top referrers and, with `firstDays`, its views in the first days after publishing. Admin callers only.

## 0.2.0-alpha.523

### Minor Changes

- [#596](https://github.com/rizom-ai/brains/pull/596) [`dbebce1`](https://github.com/rizom-ai/brains/commit/dbebce11cae17d6389f3145636b24793245fddf0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_insights` is now `system_analytics`, and its reports take typed params. A plugin registers a report with `context.analytics.register(defineAnalyticsReport({ type, description, params, minVisibility?, handler }))`; the tool shows every report and its params to the model, validates params against the report's schema, and refuses a report to callers below its `minVisibility`. `context.insights` and the `(type, handler)` registration are removed, with no alias.

- [#596](https://github.com/rizom-ai/brains/pull/596) [`7ba473f`](https://github.com/rizom-ai/brains/commit/7ba473fcdf7429a1427b2779459eeb6ffe7e462d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Traffic is asked through `system_analytics`: `traffic-overview` (pageviews and visits against the period before, top pages without the owner's own pages, referrers, countries, days missing or sampled) and `traffic-series` (per day or ISO week) read the brain's traffic snapshots, admin callers only, with today's numbers so far added from Cloudflare when a range reaches today. `analytics_query` is removed.

## 0.2.0-alpha.522

### Patch Changes

- [#590](https://github.com/rizom-ai/brains/pull/590) [`9e06319`](https://github.com/rizom-ai/brains/commit/9e0631976c2df90463eaae4db62d6f65ea7c8e11) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rebuild math-rendering UI assets with KaTeX 0.18.2, which ignores inherited renderer settings such as `trust`. Use reviewed repository overrides for postcss-selector-parser 7.1.6 and only the legacy esbuild-kit loader's esbuild 0.25.12 dependency, leaving other esbuild copies and AI/Chat SDK, model, Effect and database dependencies unchanged.

  Check actual installed dependency paths and rendering/loader behavior during dependency validation; a patched lockfile alone does not prove an existing installation was replaced.

  Repository overrides are not inherited by downstream applications. The published Tailwind typography package still pins the vulnerable CSS parser, so consumers need their own parser override or a fixed parent package. This release does not claim a clean dependency audit: braces and sprintf-js findings remain.

## 0.2.0-alpha.521

### Patch Changes

- [#595](https://github.com/rizom-ai/brains/pull/595) [`1fe3a30`](https://github.com/rizom-ai/brains/commit/1fe3a30f973b34496c7fcffe93173293f9f93d94) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Inside a book in Studio, parts and divisions are titled by the headings the edition prints ("Dritter Theil", "Von der verkleinernden Tugend") in the folder list and the folder trail, rather than by their slugs. An entity adapter can name the folders a nested id stands in; a book section names them by its headings.

- [#594](https://github.com/rizom-ai/brains/pull/594) [`6404cb1`](https://github.com/rizom-ai/brains/commit/6404cb11133763e8c3dc2e3787ebe6103ca3994b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Traffic snapshots are system records: Studio lists them under System, not Library, and no one creates, edits or deletes them by hand. The daily capture still writes them.

## 0.2.0-alpha.520

### Patch Changes

- [#593](https://github.com/rizom-ai/brains/pull/593) [`2490d2a`](https://github.com/rizom-ai/brains/commit/2490d2aa5ce6267e30d209608b43694ae37b97b7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain no longer copies what other brains publish. The `network-piece` entity type, its daily sync and its citations are gone; the live `network_ask` lane answers from other brains instead. On start, a brain deletes the pieces it kept before, with their search index, embeddings and files. FAQs no longer wait for review when a cited piece is withdrawn. The entity service can purge a type no plugin registers any more (`purgeEntityType`).

## 0.2.0-alpha.519

### Patch Changes

- [#592](https://github.com/rizom-ai/brains/pull/592) [`5c51b8f`](https://github.com/rizom-ai/brains/commit/5c51b8f690f63f79940d96f29f1b55ad36eb363a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Web chat initialises again. It reads the brain's app info while registering, to name the configured model to guests, and app info used to throw until every plugin had registered its job handlers. App info is now available throughout boot; its background-work summary checks undeclared job types once the handler declarations are final.

- [#591](https://github.com/rizom-ai/brains/pull/591) [`d652301`](https://github.com/rizom-ai/brains/commit/d652301da8bf5e7ca9eb2ea6a054d3110f0bd30f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An entity type can be contained in another: a book's sections live in the book's own folder (`book/<slug>.md` beside `book/<slug>/`), are deleted with their book, and appear inside Books in Studio rather than as a separate collection. Each book is a folder titled by the book; opening one shows the book's record first, then its sections. Contained ids start with their container's id, and a container's ids stay flat.

## 0.2.0-alpha.518

### Patch Changes

- [#589](https://github.com/rizom-ai/brains/pull/589) [`a2566b1`](https://github.com/rizom-ai/brains/commit/a2566b1df0f59902665386789932ce80fbabe371) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Built-in dashboard widgets read entities at the viewer's visibility, which `registerBuiltInDashboardWidget` now passes to `load` as `visibilityScope`. They read public entities only before, so the owner's dashboard showed none of their restricted conversation memory (summaries, decisions, action items, coverage) or non-public topics, wishes, skills and pipeline drafts.

- [#589](https://github.com/rizom-ai/brains/pull/589) [`780b089`](https://github.com/rizom-ai/brains/commit/780b0898aec4b1a3de9f04f1b3101b4acdbe7180) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reads of non-public entities that relied on an unscoped lookup now pass a scope: a restricted artifact is withheld from callers who cannot see it instead of passing as missing; publishing a non-public post names why it is refused; reordering or restarting the publication queue keeps non-public queued posts; a redelivered email is not classified twice; note capture and markdown imports find their own private notes.

## 0.2.0-alpha.517

## 0.2.0-alpha.516

### Minor Changes

- [#557](https://github.com/rizom-ai/brains/pull/557) [`2fa2775`](https://github.com/rizom-ai/brains/commit/2fa27752be3b73160704d99058cc18c29e00a7ed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The default text model is now `gpt-6-luna` at low reasoning, replacing `gpt-5.6-luna`. On the canonical eval suites it passes at the same rate (98.7% against 98.8%) at about half the cost. Guest chat prices GPT-6 Luna turns at its published rates, so guest costs stay known after the switch; a turn answered from the FAQ without a model call is labelled `no-model-call`. Instances that set `model` keep their model.

### Patch Changes

- [#557](https://github.com/rizom-ai/brains/pull/557) [`6eb665a`](https://github.com/rizom-ai/brains/commit/6eb665a7e19631c4d1b849cb76bd06ca61023b1d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_create` refuses a title that already exists for notes and other plugin-handled types too, and points the model to `system_update`; `replace: true` still creates a deliberate copy. Before, an edit of a just-imported note that the model misrouted to `system_create` silently saved a duplicate such as `community-launch-plan-2`, sometimes with the original upload's content instead of the edits.

- [#559](https://github.com/rizom-ai/brains/pull/559) [`d31e95d`](https://github.com/rizom-ai/brains/commit/d31e95d26310c51936743fa7fbc410faedc2fae3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Eval success criteria accept `responseCriteria`: plain-language requirements on what a reply conveys, judged for meaning rather than wording, all of a turn's requirements in one judge call. An unmet requirement fails the case with the judge's reason. Requirements the run could not judge (judge skipped, unavailable, or an incomplete verdict) are listed on the result and in the console report instead of passing silently.

  The bundled eval cases replace keyword checks on model wording with judged requirements that keep each check's intent: concept words, synonym lists such as verify/contact/reach, and single-word guards such as "deleted", "saved" or "done" that also match a correct refusal ("it can't be deleted"). Checks on host-produced text and on facts from seed content or tool results stay exact. A case no longer forbids a write attempt that runtime policy refuses; it requires the reply to decline without claiming the change.

- [#557](https://github.com/rizom-ai/brains/pull/557) [`86ef50a`](https://github.com/rizom-ai/brains/commit/86ef50a2a1b6da147b665a17b257d59bcb3051b5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publishing queue actions accept an entity's title or slug as well as its id, as the system tools do, and queue it under its id. Before, `publishing_manage` queue-add with a post's title failed with "Entity not found" and the assistant told admins it could not queue the draft.

- [#557](https://github.com/rizom-ai/brains/pull/557) [`3299684`](https://github.com/rizom-ai/brains/commit/329968484199d2104e671dca332db68b7230e985) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_status` lists the web surfaces the caller may open — such as the dashboard, Studio and the public site — with their paths, filtered by the caller's permission. Before, status left them out although its description promised interfaces, so the assistant either guessed `/dashboard` and `/studio` or said it could not tell.

- [#557](https://github.com/rizom-ai/brains/pull/557) [`afd282e`](https://github.com/rizom-ai/brains/commit/afd282e206917f87445f1670d268e78802162704) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A user-message source whose boundaries do not select content now names the failing boundary and why — missing, repeated, or out of order — and says how to select everything after an instruction with a literal `startAfter` and no `endBefore`. Before, one generic refusal told the model to ask for clarification, and models asked users to resend pasted posts whose frontmatter `---` lines repeat.

## 0.2.0-alpha.515

### Patch Changes

- [#588](https://github.com/rizom-ai/brains/pull/588) [`eb47f05`](https://github.com/rizom-ai/brains/commit/eb47f05a3f3f0cffa999525a2522f7944277ec87) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio names an entity type by its display label, pluralized, never by the path its pages live under. A books site opens book sections under `/books`, so Studio showed two "books" sections; it now shows Books and Sections.

## 0.2.0-alpha.514

### Patch Changes

- [#587](https://github.com/rizom-ai/brains/pull/587) [`f681966`](https://github.com/rizom-ai/brains/commit/f6819663e0f8d8ab04f8de913e16c8a92bca822f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book that is one undivided text names its score's single line by its title instead of the edition's lone number.

## 0.2.0-alpha.513

### Patch Changes

- [#585](https://github.com/rizom-ai/brains/pull/585) [`09595c9`](https://github.com/rizom-ai/brains/commit/09595c94e5d22f638342a2d6ec6c06aed14e94d3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Analytics captures site traffic into weekly `traffic-snapshot` entities: a daily check stores yesterday's Cloudflare counts per day (pageviews, visits, top paths, referrers, path × referrer pairs, countries) while they are exact, refreshes the last three days, and on its first run backfills every day Cloudflare still returns, marking sampled days as estimates. Snapshots are restricted and stay out of search and embeddings; a failed capture raises an alert.

## 0.2.0-alpha.512

### Patch Changes

- [#584](https://github.com/rizom-ai/brains/pull/584) [`7681dc0`](https://github.com/rizom-ai/brains/commit/7681dc02e21fa90deb08cb9162fa0388e1d1c5f7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book's score reads as its printed contents: every unit its author titled is listed by name, whether or not any of its part's units is split, numbered aphorisms are drawn as strokes on their chapter's line, texts the edition names (a motto, a dedication, a dialogue) are listed without brackets, and title pages are drawn on the line they open. Zarathustra's second part lists its Reden. The eKGWB importer files sections under the parts the edition prints: a chapter whose sigla are spelled two ways stays one chapter, a bracketed repeat of a heading continues its chapter, a heading-only block names its part ("Versuch einer Selbstkritik", "Der Wanderer und sein Schatten"), and neither a year nor a title fragment from a siglum becomes a heading.

## 0.2.0-alpha.511

### Patch Changes

- [`360d676`](https://github.com/rizom-ai/brains/commit/360d67676f9dca662d5b8c80a8c3a80888e7c944) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Agent shutdown now drains complete admitted model/tool operation Promises, not only their interrupted Effect observations. Caller cancellation stays prompt and preserves its reason, while cancelled or cancellation-ignoring work remains owned until it actually settles. Publish work and close ownership before adapters or abort listeners can reenter shutdown, and retain scope-close failures until the work barrier completes.

## 0.2.0-alpha.510

### Patch Changes

- [#583](https://github.com/rizom-ai/brains/pull/583) [`be78945`](https://github.com/rizom-ai/brains/commit/be78945758dd6b15e27271d25c042e2feb2eeedd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A content pull no longer queues its work twice. The file watcher reports a large pull late, often minutes after git reconciliation has already queued the same imports and deletes, and the old ten-second, first-event-only suppression let those reports through: migrating Friedrich's corpus queued 3,731 redundant deletes and re-imported every file. The watcher now ignores a pulled path for as long as it still matches HEAD, however late or often it is reported; an edit made since still differs from HEAD and is imported.

## 0.2.0-alpha.509

### Patch Changes

- [#570](https://github.com/rizom-ai/brains/pull/570) [`010d171`](https://github.com/rizom-ai/brains/commit/010d1713adba894a2151af948016a2073f0cc72c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Raise compatible security-update minimums for the MCP client/server, Hono, PDF.js, JS-YAML, HTML sanitization, mail parsing and PostCSS. Refresh compatible vulnerable transitive dependencies, including nested JS-YAML, Seroval, Axios, Undici, DOMPurify, Mermaid, shell-quote and brace-expansion, without changing AI/Chat SDK versions, Effect pins or database dependencies.

  Migrate the Git broker to simple-git 4.0.2's named export and patched argument parser. Preserve broker ownership, managed hook disabling and credential handling without enabling additional unsafe operations. Add controls for configuration includes, trailer commands, abbreviated executable options and explicitly supplied VISUAL editors.

  This is not a clean-security-audit claim. Remaining advisories without compatible updates are not resolved by this patch.

## 0.2.0-alpha.508

### Patch Changes

- [#575](https://github.com/rizom-ai/brains/pull/575) [`80c10ab`](https://github.com/rizom-ai/brains/commit/80c10abca6391eeb31203864ee2c7b3e30aa20b2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serve a brain's stored identity from boot in every process. While the startup import is pending, or after it failed, the web process previously never read the brain character and anchor profile already in its database and advertised "Brain is Unknown's Knowledge assistant". Defaults are still created only after a successful startup sync.

## 0.2.0-alpha.507

### Patch Changes

- [#581](https://github.com/rizom-ai/brains/pull/581) [`1516d52`](https://github.com/rizom-ai/brains/commit/1516d52fa1f909d7fa5e9aec79802ee851c4bf5f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Analytics injects its beacon only with `cloudflare.beaconToken` (`CLOUDFLARE_ANALYTICS_BEACON_TOKEN`), the Web Analytics site token; `siteTag` is only the metrics query filter. The beacon carried the site tag, which is not its token, and a proxied zone with automatic setup already gets the beacon from Cloudflare.

- [#580](https://github.com/rizom-ai/brains/pull/580) [`dbaa3b1`](https://github.com/rizom-ai/brains/commit/dbaa3b11b0f4888bea6956e2cd7efa26e388617d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy snapshot's refusal "job queue is not idle" now names the queue it saw (pending, processing and abandoned counts) and says to rerun once it drains, so a deploy that stops on a busy brain explains itself in the workflow log.

## 0.2.0-alpha.506

## 0.2.0-alpha.505

## 0.2.0-alpha.504

### Patch Changes

- [#578](https://github.com/rizom-ai/brains/pull/578) [`9d9d40d`](https://github.com/rizom-ai/brains/commit/9d9d40dd04be3a817ab53bf647f0b6ef54c6d5ef) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site builds ask plugins for layout slots as they render, so the newsletter signup reaches the built footer; registered on `pluginsRegistered`, it never reached the worker process that builds the site.

## 0.2.0-alpha.503

### Patch Changes

- [#576](https://github.com/rizom-ai/brains/pull/576) [`9c65cbf`](https://github.com/rizom-ai/brains/commit/9c65cbf0664c556cc8cab43c5b5a7fe9b4671cee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site builds ask plugins for head scripts as they render, through the new `context.messaging.collect`, so the analytics beacon reaches the built pages; registered from the ready phase, it never reached the worker process that builds the site.

- [#576](https://github.com/rizom-ai/brains/pull/576) [`9c65cbf`](https://github.com/rizom-ai/brains/commit/9c65cbf0664c556cc8cab43c5b5a7fe9b4671cee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connection pragmas refused by a held lock are retried once, by the local client, instead of again on top of it; a locked database delayed startup by two retry budgets.

## 0.2.0-alpha.502

### Patch Changes

- [#573](https://github.com/rizom-ai/brains/pull/573) [`34fc4ef`](https://github.com/rizom-ai/brains/commit/34fc4ef886cef62fb34f57f9a8fd74e044867291) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Books and their sections are two entity types: `book` is the work, with its details and contents, at `book/<slug>.md`; `book-section` is its text, at `book-section/<slug>/…`. Entity counts, search scopes and Studio now read 26 books and 3,705 sections instead of counting every section as a book. Answers cite sections only; a book's contents are never a source. The corpus reader reads back each part of a book printed in parts, so a corpus can be re-rendered without fetching its source.

- [#571](https://github.com/rizom-ai/brains/pull/571) [`86bc21a`](https://github.com/rizom-ai/brains/commit/86bc21a0fb884b34ad9043bb45518fc20fceaa55) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A projection wave larger than SQLite can bind in one statement is claimed and requeued in chunks. Before, a change touching several thousand entities at once — a corpus migration, a bulk import — failed every coordination sweep with "too many SQL variables", and no projection or automatic site rebuild ran again.

## 0.2.0-alpha.501

### Patch Changes

- [#568](https://github.com/rizom-ai/brains/pull/568) [`da50849`](https://github.com/rizom-ai/brains/commit/da50849435abf847073c8d1b89f1f7d5aa255a42) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Analytics queries accept Cloudflare's `errors: null` on a successful response; every query failed with "expected array, received null".

- [`8932425`](https://github.com/rizom-ai/brains/commit/8932425101438c3eef1f60ac0f584b2974e9a465) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A native cron-stop failure no longer bypasses admitted callback draining or scheduler scope finalizers. Scheduled jobs prevent further callback admission and finish cleanup before reporting failures, preserving a single failure's identity and aggregating multiple failures in cleanup order.

## 0.2.0-alpha.500

### Patch Changes

- [#566](https://github.com/rizom-ai/brains/pull/566) [`b5265b6`](https://github.com/rizom-ai/brains/commit/b5265b6985ea0cb0dac704028da8550d621fff4d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep both published agent cards current with the brain's identity and skills. The A2A Agent Card is built per request, so a brain whose anchor profile, character or skills landed after startup no longer advertises "Brain is Unknown's Knowledge assistant" until restart. The AT Protocol brain card republishes on a new `system:identity:changed` signal, sent once the identity caches hold the change, and on skill creation, update and deletion; bursts of changes coalesce into one republish, and changes before the boot publish are covered by it.

- [`c7614c9`](https://github.com/rizom-ai/brains/commit/c7614c957ae37e258ada6647b1090d5a6d86bf65) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep recurring-check service shutdown and plugin unregistration behind their cleanup barriers when a scheduler adapter throws synchronously from `stop()`. Cancel and drain admitted checks and catch-up enqueue work before reporting the original failure, and retain declaration-order aggregation of synchronous and asynchronous failures.

## 0.2.0-alpha.499

### Patch Changes

- [#565](https://github.com/rizom-ai/brains/pull/565) [`9943020`](https://github.com/rizom-ai/brains/commit/9943020d6588e0ab7cfb957e91da7e63e77d1c36) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Content synced after startup reaches the site again. The web process schedules rebuilds while the worker runs them, so a rebuild queued once used to block every later one until the next restart; rebuilds now rely on the job queue, which keeps one pending build per environment. A build replaced by a newer one completes instead of failing and being retried against its replacement. A file removal seen while git rewrites a pulled file no longer deletes the entity whose file is back on disk.

## 0.2.0-alpha.498

### Patch Changes

- [#534](https://github.com/rizom-ai/brains/pull/534) [`1d85b73`](https://github.com/rizom-ai/brains/commit/1d85b730ec435789b7701e3746c9ca79c085217f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Validate structured entity bodies on write. `StructuredContentFormatter` now parses and formats through a Zod codec, so `format` rejects data that violates the body schema instead of writing markdown that fails on the next read. Playbook optional text is a codec, so playbook bodies encode back to markdown.

  Datasource-backed list and detail page templates (conversation summaries, decks, links, topics) no longer carry unused formatters that could not round-trip; they resolve from their data source only.

  FAQ and conversation summary bodies are codecs too: writing an invalid FAQ body or summary entry fails at write time. Invalid stored summary entries fail validation rather than silently disappearing during export. Numeric arrays and absent optional collections retain their types and presence across the shared round-trip contract.

## 0.2.0-alpha.497

### Patch Changes

- [#561](https://github.com/rizom-ai/brains/pull/561) [`ecd1746`](https://github.com/rizom-ai/brains/commit/ecd1746054788c189e78db7a6046f20431d66558) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book section records its full heading path (`headings`, outermost first) in place of `part`, so a book printed in parts shows each part with its own divisions on the title page, and a section names its part and division. A long title or siglum wraps instead of overflowing, the title page opens with "Begin reading", Ask names the part or piece a section belongs to, and every spine on the horizon carries its title, outside the spine when it does not fit inside.

## 0.2.0-alpha.496

### Patch Changes

- [#562](https://github.com/rizom-ai/brains/pull/562) [`2e542ee`](https://github.com/rizom-ai/brains/commit/2e542ee168657d54a134f306d646313415b10f6b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A local database write refused by a briefly held lock no longer leaves its connection inside an uncommitted transaction. Before, the retried write and every later write on that connection looked applied to the brain itself but were never committed, and vanished when the connection reopened — import jobs completed, then ran again against a closed projection batch and failed.

## 0.2.0-alpha.495

### Patch Changes

- [`a3f4b3d`](https://github.com/rizom-ai/brains/commit/a3f4b3de998dd79d4dc58f0c4bc3956960c42892) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace the private Git broker transport with bounded Effect RPC over scoped Bun
  socket adapters. Preserve strict operation validation, stable-ID replay,
  broker-owned Git work through observer cancellation, and Promise-based public
  contracts.

- [`205f50c`](https://github.com/rizom-ai/brains/commit/205f50c0a65228c259206b2ac8ebd7d28db807ae) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove the obsolete Effect v3 Promise-failure wrapper and use Effect v4's native Promise runner for shell, daemon, and job-runtime ownership. Preserve original failure values, all-siblings-settled startup phases, declaration-order failure selection, and shared cleanup barriers for concurrent shutdown callers.

- [`7d956d4`](https://github.com/rizom-ai/brains/commit/7d956d4310615b3b04d005ff11281e897731efde) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Upgrade the private Effect control-plane boundary to exactly 4.0.1, migrate service layers and supervised work to v4 APIs, and retain Promise-based public contracts and AbortSignal cancellation. Centralize optional clock injection and add regressions for failure identity, resource ownership, cleanup barriers, and deterministic timing.

## 0.2.0-alpha.494

### Patch Changes

- [#556](https://github.com/rizom-ai/brains/pull/556) [`81128b8`](https://github.com/rizom-ai/brains/commit/81128b892d6ff553e91a2bc4e69a2aa13a3d3431) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A content repository checked out in place now tracks `origin` as a clone would, and a checkout without an upstream gets one on its next start; the pre-deploy backup resolves `@{upstream}` and refused a checkout that had none.

## 0.2.0-alpha.493

## 0.2.0-alpha.492

### Patch Changes

- [#548](https://github.com/rizom-ai/brains/pull/548) [`5c4b107`](https://github.com/rizom-ai/brains/commit/5c4b107f4448fbbe479f45d0dd4314002bd03614) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A new brain whose content repo already has history now checks it out in place: the data directory is a mount point in a deployed brain, and the old clone-then-rename failed there silently, falling back to a local repository merged with the remote as an unrelated history. A Git command whose output passes the retention ceiling now runs to completion instead of being killed, which had failed the startup sync of large repositories. After a failed startup sync no identity or prompt defaults are created, so they can no longer be exported over content the sync never imported.

## 0.2.0-alpha.491

## 0.2.0-alpha.490

### Patch Changes

- [#541](https://github.com/rizom-ai/brains/pull/541) [`d266269`](https://github.com/rizom-ai/brains/commit/d2662699f5e0aa2db12ccc92b250c2b6ca9bfa59) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain's startup sync no longer imports its content repo before the web process reports ready. It pulls and queues every file as import jobs for the worker, so boot time no longer depends on content size and an interrupted import resumes from the job queue. Identity, profile and prompt defaults, onboarding playbooks and the starter identity are created once that import completes or fails, never before the repo's own versions; the worker creates no defaults and follows the identity its imports bring. Chat stays behind the knowledge-base readiness gate until the startup import is in and indexed.

## 0.2.0-alpha.489

## 0.2.0-alpha.488

### Patch Changes

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the `book` entity plugin (catalog member `book`): published books as read-only entries whose id path is the book's structure, each cited by its section and source, with book index and reading-page templates. Books feed topic extraction as canonical sources. Generated site routes now cover every entity of a type, not only the first 1,000.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask page links a cited section of a book with parts to the section itself, not to its part: the order is read from the entry's own id segment.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Book brains can be asked about their work. The books site has an Ask page: the guest box under the site's name, a rail listing the passages an answer cites by siglum, book and year, each linked to its page, and a note when asking is not open. A section's reading page offers "Ask about AC-2", which starts the question with the siglum. Answers cite book sections only; a book's title entry, its contents, is never a source, and a cited entry is titled by its page title, so a section reads as its siglum. The book plugin tells the agent to search the books first, cite by siglum and book, quote the text verbatim and say when the books do not address a question. Core configures the entity links its answer sources read, so a site-builder bundled apart from core no longer leaves every source uncitable.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Book brains open on the work as one horizon: each book a spine at its year, as tall as its text, published works above the line and posthumous writings below, busy years widening so nothing overlaps; small screens get a year list. A book's title entry records whether it was published in the author's lifetime, its length, its section count and a short spine title. The books site's navigation wraps on narrow screens.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the reading site for book brains: `@rizom/site-books` (the bar with the brain's name and navigation, routes, arrow-key paging) and `@rizom/theme-books` (paper and ink with a red pencil, Didone display, a reading serif and typewriter sigla, dark mode). Book sections render as a reading page with their siglum and place in the book, spaced emphasis as letter-spacing, and their source; generated detail pages take their title from the entry.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book's title page shows the score of its sections: one stroke per section, as tall as its text and linked to it, grouped by the book's parts with each part opening at its first section, beside the book's details and section count. Book sections can record the part they belong to.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A site can render an entity type's pages with a template of its choosing through `entityDisplay.<type>.detailTemplate`. The books site renders topics as theme pages: the theme's summary, a strand showing how many sections of each book stand close to it by year, and its closest passages, all found by stored embeddings without API calls. A section split across several entries counts once. Plugins share one related-entries lookup over stored embeddings, `findRelatedEntities`. Detail pages fall back to the title in an entry's frontmatter before naming it by type and slug. Book pages count one book or section in the singular.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A book section's reading page names its themes in the margin: the topics nearest it by their stored embeddings, at most three, linked to their topic pages. It costs no API calls, and a brain without embeddings shows none.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A `brain` CLI that carries the bundled definition boots it, inside the monorepo too: `start`, `tool` and the command listing no longer hand off to the source runner when the bundled runtime is present, so a running brain is always the one module graph a deployment runs, with the same supervised web and worker processes. The test-app posture scripts (`start:minimal|personal|publishing|team|unified-inbox`) build once and run the bundled CLI from the app's own directory, so its `.env` loads as a deployed brain's does.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Entity URLs and citability come from one entity display, the one the shell resolves from the site, instead of a process-wide singleton the site builder configured and core read. `EntityUrlGenerator` is a plain value built from that map: core builds one for answer sources and AI content, the site builder and AT Protocol build theirs from the plugin context. The site builder no longer takes `entityDisplay` in its own config. A brain run from the monorepo, where the site builder loads from a separate bundle, now cites the same sources as a deployed one.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Entity services gain `nearestToEntity`: visible entities of given types nearest an entity's stored embedding, closest first, within a distance and a limit, in one store query. Related-entry lookups (a book section's margin themes, a theme's passages) use it instead of projecting the whole semantic space for every page, which built a pairwise matrix per page and made a book brain's site build quadratic: Nietzsche's 3,738 sections now build in about a minute instead of overrunning the build deadline. A semantic projection whose origin is of another type reads that origin alone.

- [#537](https://github.com/rizom-ai/brains/pull/537) [`ee47ed6`](https://github.com/rizom-ai/brains/commit/ee47ed60668af9f417e466a7820b350b5384ff1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Slugs transliterate letters instead of dropping them: German umlauts and ß as German writes them without (Übermensch → uebermensch, Größe → groesse), other accents bare (décadence → decadence). Ids already stored keep their old form; an id derived again from a title with such letters takes the new form.

## 0.2.0-alpha.487

## 0.2.0-alpha.486

### Patch Changes

- [#516](https://github.com/rizom-ai/brains/pull/516) [`284bc37`](https://github.com/rizom-ai/brains/commit/284bc3738665e4e452fabb6af41d161292cd8a76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Onboarding emails are shorter and personal. The anchor setup email greets a person anchor by name, and invitations say what the brain is for. Instead of listing MCP connection steps, both point to Studio → Account → AI tools. Chat, Studio and AI tools links come from the interactions the brain registers, and a sentence is left out when its page is not served. The chat, Studio and Account AI tools ids and link builder are shared contracts.

- [#514](https://github.com/rizom-ai/brains/pull/514) [`f513b77`](https://github.com/rizom-ai/brains/commit/f513b779dfcbba13ff48bec3f0ba373855f030e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio's Account workspace gains an AI tools tab when the brain serves MCP over HTTP and the person's role can use it. It shows the brain's MCP address and how to connect Claude and ChatGPT, with Claude Code, Cursor, VS Code and any other OAuth MCP client in a collapsed developer section. Commands and configuration snippets name the server after the brain's host and copy exactly as shown. `?section=ai-tools` opens the tab directly.

## 0.2.0-alpha.485

### Minor Changes

- [#508](https://github.com/rizom-ai/brains/pull/508) [`ed1b85b`](https://github.com/rizom-ai/brains/commit/ed1b85b34e73683d864bc764eddd7a0b7f26ab74) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Breaking: `auth-service.setupEmail` now takes only the recipient address. The `{ to, subject, body }` form and its `{{setupUrl}}`, `{{expiresAt}}` and `{{origin}}` placeholders are removed; a brain.yaml that still uses them fails config validation. Regenerate pilot brain.yaml files with `brains-ops reconcile` before pinning this release.

  The anchor setup email and the invitation now share one onboarding body after their own opening: a first save-and-ask in chat, Studio, and how to connect AI tools over MCP (the brain's `/mcp` address, the Claude Code command, Claude Desktop custom connectors, OAuth sign-in with the passkey). Both have text and HTML parts. brains-ops no longer writes Rover-specific setup email copy.

### Patch Changes

- [#507](https://github.com/rizom-ai/brains/pull/507) [`46c7739`](https://github.com/rizom-ai/brains/commit/46c773981cdd998539a0ef65b71339b5978ac136) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render invitation emails with a text and an HTML part that name the inviter, the brain (from the anchor profile, falling back to the host) and the invited role, print the expiry as a readable UTC date, and explain passkeys and the next steps. Invitations are now sent with secret sensitivity.

## 0.2.0-alpha.484

### Patch Changes

- [`fdca4f8`](https://github.com/rizom-ai/brains/commit/fdca4f8d5e98f222fed1743ab55a74b6acc52169) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Drain complete auth HTTP handlers and facade operations before runtime shutdown. Keep independent requests concurrent, allow admitted handlers to finish nested auth calls, and defer later callers until cleanup settles. Track nested operations independently, give admitted background callbacks the same owner while skipping new scheduled ticks during shutdown, reject self-close instead of deadlocking, and prevent detached continuations from reusing completed request scopes.

## 0.2.0-alpha.483

### Patch Changes

- [#504](https://github.com/rizom-ai/brains/pull/504) [`ec15b37`](https://github.com/rizom-ai/brains/commit/ec15b37f5004d2fbdae5ab907277cb300ce858b4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask room: the atlas kit now carries one runtime and one set of styles for a page that presents the Ask box beside a drawing of what an answer may cite, shared by the atlas sites and rizom.ai. The room matches an answer's sources to the drawing's marks, draws the leads between the listed sources and their marks, lends the drawing to a phone's open conversation and brings a cited source into view from its mark; the atlas keeps only what is the map's own, its turn towards the cited pieces and its names.

## 0.2.0-alpha.482

## 0.2.0-alpha.481

### Patch Changes

- [#499](https://github.com/rizom-ai/brains/pull/499) [`45aa372`](https://github.com/rizom-ai/brains/commit/45aa3720eafc0829adbb33ccbbcf7a7f1eaee0da) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A guest Ask box that mounts with nothing to show above its composer no longer takes more room than the composer its host showed before it: the empty welcome area loses its padding and fade, and the composer keeps no gap or divider above it, until a welcome, an answer or a notice arrives. On rizom.ai the composer used to drop a row the moment it was focused.

## 0.2.0-alpha.480

## 0.2.0-alpha.479

### Patch Changes

- [#495](https://github.com/rizom-ai/brains/pull/495) [`c5d4d2f`](https://github.com/rizom-ai/brains/commit/c5d4d2fd949357353b4e4f42186a0d105fe5c6a1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain start` boots in the instance directory even when launched from elsewhere with `INIT_CWD`, as the dev start scripts do. The supervising process ran migrations against `./data` relative to where it was launched while its web and worker processes opened the instance's own `data/`, so a fresh instance failed to start (`Unable to open connection to local database ./data/runtime-state.db`) and an existing one ran on unmigrated stores.

## 0.2.0-alpha.478

### Patch Changes

- [#493](https://github.com/rizom-ai/brains/pull/493) [`760a0bb`](https://github.com/rizom-ai/brains/commit/760a0bb09722929829ebb8db17fd30fc19026a23) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An answer's source can name the brain whose published memory it came from. The citation and the Ask box's `ask:sources` event carry it, and the box's source rows show the brain and who answered — "Rizom, with Becca and Jo" — so a host page can show whose memory answered.

- [#493](https://github.com/rizom-ai/brains/pull/493) [`934ebe5`](https://github.com/rizom-ai/brains/commit/934ebe5cc8707c8a0c2569c57dcc560aea198776) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A question asked before is answered before the model. A FAQ captured from a visitor's reply keeps the sources the answer drew on; a visitor's question is first put to the published FAQs over a new shell channel, and a hit answers the turn from the FAQ, with its kept sources, counting one more asking and calling no model. The box says "Asked before" above such an answer, in the live reply and in history, while still naming the brains whose memory it drew on. The FAQ datasource carries each FAQ's sources for pages to show.

- [#493](https://github.com/rizom-ai/brains/pull/493) [`afeef92`](https://github.com/rizom-ai/brains/commit/afeef92134464dd8af977005564674bc359ea1cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The network index learns a connected brain's ATProto repository from its home when the directory holds none: an approved agent without a repository DID is asked at its well-known address once per sync, the DID is kept on the agent, and its published pieces are indexed from then on. Every connected brain with a repository is indexed, each piece keyed and cited to its own.

- [#493](https://github.com/rizom-ai/brains/pull/493) [`eecbdea`](https://github.com/rizom-ai/brains/commit/eecbdea7dc0467b0df76f0c9ecb2a6e4265c284e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A brain keeps the connected brains' published pieces as `network-piece` entities: for every approved agent with an ATProto repository, each projected collection is read on the directory's daily cadence and kept keyed by brain and record — created, left alone when unchanged, deleted when withdrawn, kept when the repository cannot be reached. The pieces are public, searchable and citable to their brain, never this brain's site pages and never re-published. A visitor's answer cites such a piece at its origin, naming the brain.

- [#493](https://github.com/rizom-ai/brains/pull/493) [`4d887da`](https://github.com/rizom-ai/brains/commit/4d887da17558420fbe2580f0cdd918215b2e6245) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Every projected ATProto record names its page: the atproto plugin hands each projection the entity's page on this brain's site, when the site gives the type one, and the projection writes it as `canonicalUrl` (an essay first published elsewhere keeps that address). The deck, project, note, link, series, topic and social-post lexicons declare the optional field. A brain that keeps another's records can now send a reader to the piece itself.

## 0.2.0-alpha.477

### Patch Changes

- [#472](https://github.com/rizom-ai/brains/pull/472) [`99f6c6b`](https://github.com/rizom-ai/brains/commit/99f6c6b28bef79a39b083142d4c7717f3452fdf9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy backup verifies embedding databases whether or not they still carry the retired libSQL vector index. Before, it read the index's shadow table unconditionally and failed once the index was dropped. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

## 0.2.0-alpha.476

### Patch Changes

- [#490](https://github.com/rizom-ai/brains/pull/490) [`d3d8e82`](https://github.com/rizom-ai/brains/commit/d3d8e8299d7262666a2e0f4f4ac90d730f32100f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a touch screen, the first tap on the atlas legend's "Latest" opens the latest piece's card instead of following its link.

## 0.2.0-alpha.475

### Patch Changes

- [#487](https://github.com/rizom-ai/brains/pull/487) [`d823d75`](https://github.com/rizom-ai/brains/commit/d823d7572fb84bd745772062bebf59ce50de4479) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The atlas homepage rings the most recently published piece and names it "Latest" in the legend, which opens its card; marks keep clear of the legend along the map's foot.

## 0.2.0-alpha.474

### Patch Changes

- [#483](https://github.com/rizom-ai/brains/pull/483) [`673f737`](https://github.com/rizom-ai/brains/commit/673f73756990cdd82b5e4bc48b242c2ccce07681) Thanks [@yeehaa123](https://github.com/yeehaa123)! - FAQ answers on the atlas homepage are set in the FAQ band's own type, one size below the question, instead of blog-post prose sizes that made paragraphs larger than the question on phones.

- [#483](https://github.com/rizom-ai/brains/pull/483) [`0f327b4`](https://github.com/rizom-ai/brains/commit/0f327b42a64aac7ce1a9d0bea61431b87b3005f9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An owner can rank FAQs: an optional `rank` in a FAQ's frontmatter puts it first on a site, in rank order; unranked FAQs follow, most asked first and newest first on a tie. Entity listings can sort NULLs last with `nullsLast`.

## 0.2.0-alpha.473

### Patch Changes

- [#481](https://github.com/rizom-ai/brains/pull/481) [`7a44bf1`](https://github.com/rizom-ai/brains/commit/7a44bf14a42322dcc5e6f3f69e40aa6b67524535) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make new FAQ captures restart-safe with native mutation receipts committed atomically alongside their FAQ writes. Preserve existing ambiguous claims without automatically replaying them, and prevent repeated attempts from incrementing asked counts or recreating deleted FAQs. Classification may still repeat; no public authoring capability is added.

## 0.2.0-alpha.472

### Patch Changes

- [#475](https://github.com/rizom-ai/brains/pull/475) [`3e113f0`](https://github.com/rizom-ai/brains/commit/3e113f003bdb075d12d20f13c8d3d8c526561146) Thanks [@yeehaa123](https://github.com/yeehaa123)! - FAQs that need the owner now come to the Inbox instead of a separate FAQ review workspace. A captured question appears as a new item with its drafted answer, to **Publish** or **Decline**; a published FAQ that a repeated question answered differently appears with its current answer and each alternative, to **Use alternative N** or **Keep current answer**. The FAQ review workspace is removed.

## 0.2.0-alpha.471

### Patch Changes

- [#474](https://github.com/rizom-ai/brains/pull/474) [`a54ab05`](https://github.com/rizom-ai/brains/commit/a54ab05f3e5f789cbe5f2803b6453c848ee70540) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Published FAQs under the atlas homepage start closed: a "+" marks each question, tapping one opens its answer beneath it, one at a time, the same on every screen; the side-by-side reader is gone. Visitor questions are now screened against what the brain's public work is about: the titles of its public topics, which the topics plugin answers on a new `topics:public-titles` channel, and the owner's `ask-content` introduction. The page's starter questions no longer double as the site's scope, so a site can drop them.

## 0.2.0-alpha.470

### Patch Changes

- [#466](https://github.com/rizom-ai/brains/pull/466) [`2e17b92`](https://github.com/rizom-ai/brains/commit/2e17b929f9df55d02ac34cafbdf028c771f4a6af) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep FAQ merge retries within the initially selected visibility and question. Concurrent changes to either stop the merge without rewriting the edited FAQ; same-question, same-visibility merges still retry with storage CAS.

  Fold duplicate FAQs through a native-only atomic destination update and source removal, checking both full revisions and committing FTS and projection/export journals together. Failed writes preserve both records; retries after a committed fold do not restore the source or count its askings twice. This does not add a public authoring SDK capability.

## 0.2.0-alpha.469

### Patch Changes

- [`6cd10dc`](https://github.com/rizom-ai/brains/commit/6cd10dca14b6cdcbac184045359aaa0ea0258a00) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serve owner-switched guest chat on the site itself as well as its preview. One Studio switch, monthly budget and set of limits cover both hosts; each host accepts guest requests only from its own pages, and the Ask box is served on both while guest chat is switched on. An authorization stored under the former preview-only origin authorizes nothing: switch guest chat on again in Studio after upgrading.

- [#469](https://github.com/rizom-ai/brains/pull/469) [`674a5af`](https://github.com/rizom-ai/brains/commit/674a5afa237babe39adb02093168ec75792e15f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The RSS feed now links each post to where the site actually publishes it, so a site that calls its posts "Essays" links to `/essays/<slug>` instead of a missing `/posts/<slug>` page.

## 0.2.0-alpha.468

### Patch Changes

- [#468](https://github.com/rizom-ai/brains/pull/468) [`b9fe336`](https://github.com/rizom-ai/brains/commit/b9fe33614a0e9a05f978899337d24c3b581bea05) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a wide screen, the open FAQ answer under the atlas starts level with the first question, whether or not the owner wrote a heading over them.

## 0.2.0-alpha.467

### Patch Changes

- [#464](https://github.com/rizom-ai/brains/pull/464) [`8af0ca0`](https://github.com/rizom-ai/brains/commit/8af0ca0e94ac335c9aeb88c1d58c5f305ae6c456) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The professional site's atlas homepage shows the owner's published FAQs in a band under the atlas: the six most asked, under the owner's optional `faqHeading` from `ask-content` (unwritten, there is no heading). One answer is open at a time and every answer reads without a script; on a wide screen the atlas script shows the open answer beside the questions. Nothing renders until a FAQ is published; a preview build shows drafts too, like any draft content. `@brains/faq` exports `loadPublicFaqs` for sites that show FAQs beside their other content.

## 0.2.0-alpha.466

### Patch Changes

- [#463](https://github.com/rizom-ai/brains/pull/463) [`fa9c090`](https://github.com/rizom-ai/brains/commit/fa9c090c26e3534b5be0592e657c41974abb80f3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The site builder's route registry hears the pages plugins declare in the worker process too. The site builds in the worker, which takes no ordinary message subscriptions, so pages registered through the site builder's channel — the contact form's — were missing from every built site while the serving process listed them.

## 0.2.0-alpha.465

### Patch Changes

- [#462](https://github.com/rizom-ai/brains/pull/462) [`aa4fd04`](https://github.com/rizom-ai/brains/commit/aa4fd046bc0b4103168ac49f5d3ea0927c29172c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - FAQ capture now includes site visitors' questions. A reply to a visitor becomes a public draft FAQ for the owner to review, merges with the same question asked before, and counts toward how often it was asked; a visitor's own messages and refusals create nothing. The conversation service tells plugins about visitor messages on a new `conversation:guestMessageAdded` event that carries only where the message is, never its text, so no other plugin hears visitor conversations. The capture rewrite leaves out who asked and does not follow instructions inside the exchange.

## 0.2.0-alpha.464

### Patch Changes

- [#460](https://github.com/rizom-ai/brains/pull/460) [`033af2d`](https://github.com/rizom-ai/brains/commit/033af2d1305aed4677ec7bb781e6b183ec957c0e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact form's default limits fit a proxied deployment: every visitor arrives from the proxy's network, so the network limits now equal the global ones and requests and forms take their bound's maximum. Before, a hundred page views an hour from behind the CDN refused every visitor for the rest of the hour.

- [#461](https://github.com/rizom-ai/brains/pull/461) [`3e69c19`](https://github.com/rizom-ai/brains/commit/3e69c196335b7897a12425f4157bebcef536e6b5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact plugin declares the site's `/contact` and `/contact/thanks` pages while it registers, with `site-builder` as a dependency so the builder is listening. A deployment builds its site in a worker process that registers plugins but never runs their ready phase, so pages declared at readiness never reached it and the built site had no contact page.

## 0.2.0-alpha.463

### Patch Changes

- [#459](https://github.com/rizom-ai/brains/pull/459) [`7543016`](https://github.com/rizom-ai/brains/commit/75430166391b8b1bf8d6d7bc0650e57ac2f821b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Contact alerts and other background jobs can send email again. The queue worker runs no interfaces, so it had no Email sender and every alert failed as `transport-missing`. Message interfaces now register their channels and senders in a `registerChannels()` step that the worker also runs, without the interface's daemons, routes or subscriptions. Declarative message interfaces' `setup` runs there too, so `deliver` has its state; `setup` must build clients without connecting or listening.

## 0.2.0-alpha.462

### Patch Changes

- [#458](https://github.com/rizom-ai/brains/pull/458) [`f5e4f68`](https://github.com/rizom-ai/brains/commit/f5e4f685db85e0c4d57fdbf836b3f0be04c40ce1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact plugin declares the site's `/contact` and `/contact/thanks` pages in every process. A deployment builds its site in a separate worker, which was never told about them, so the built site had no contact page and the form fell back to its own page.

- [#434](https://github.com/rizom-ai/brains/pull/434) [`516d79c`](https://github.com/rizom-ai/brains/commit/516d79c8bd355dcf683bc94c6757c70e2439930f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the FAQ plugin to the chat bundle: reusable question-and-answer pairs from chats are captured as draft `faq` entities at the visibility of the turn that answered them, and a repeated question counts against the existing FAQ of the same visibility. Published public FAQs are available to sites as the `faq-section` template, which each site places itself. Differing answers from repeated questions are kept as alternatives, which the owner settles in the new FAQ review workspace in Studio. FAQs are left out of the agent's broad searches (new `includeInBroadSearch` entity type option), so answers never cite unreviewed FAQ drafts as sources. Guest conversations are never captured. Capture can be switched off with `plugins.faq.enabled: false`, same-question matches are shortlisted by a configurable distance (`sameQuestionDistance`) and confirmed by a short AI check so opposite questions never merge, and duplicate FAQs captured moments apart are folded together once they are embedded. `deleteEntity` takes an `expectedContentHash` option: it deletes only while the stored entity still has that hash and returns false otherwise. `searchWithDistances` takes optional `types` and `maxDistance` filters, applied in the query, so a lookup for one close match no longer returns every embedded entity.

- [#445](https://github.com/rizom-ai/brains/pull/445) [`762f3f9`](https://github.com/rizom-ai/brains/commit/762f3f973847ee64fa3d1f3511a5e124e220abaa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `system_search` no longer returns a bare empty list when matches exist below `minScore`. It adds a `belowThreshold` block with the number of weaker matches the caller may see, the best score and a hint to search again with a lower `minScore`. Broad questions such as "What do you mostly write about?" match content weakly and used to fall under the default threshold, which led the agent to answer that no saved writing existed.

- [#457](https://github.com/rizom-ai/brains/pull/457) [`b34d7d2`](https://github.com/rizom-ai/brains/commit/b34d7d294b40110a7bff7c87d218024ccb2b41ee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Topic extraction and topic reconciliation ask the embedding index only for topics when they look for a topic to merge with, and reconciliation only for topics within its merge distance. Before, each lookup returned the distance to every embedded entity in the brain.

- [#446](https://github.com/rizom-ai/brains/pull/446) [`83fbb6a`](https://github.com/rizom-ai/brains/commit/83fbb6a1254d60573161aef9bebe927c0d9d922f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The `topic-distribution` insight no longer returns a bare empty list when no topics exist yet but there is content to extract them from. It adds `unextracted` with the number of visible source entities and a hint to answer from `system_search`. Topics are extracted in the background, so right after content arrives the empty list read as "nothing written", and the agent told the owner there was not enough content.

- [#434](https://github.com/rizom-ai/brains/pull/434) [`516d79c`](https://github.com/rizom-ai/brains/commit/516d79c8bd355dcf683bc94c6757c70e2439930f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Wishlist deduplication now recognises a reworded wish by embedding distance and counts it against the existing wish. Previously only a wish whose title slug repeated exactly was merged. Reworded wishes within the configurable `sameWishDistance` (default 0.3) are shortlisted and confirmed by a short AI check, so opposite requests such as "send emails" and "stop sending emails" stay separate.

## 0.2.0-alpha.461

### Patch Changes

- [`b4896a7`](https://github.com/rizom-ai/brains/commit/b4896a7c237d5b60ba702274d249eb695176d36c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serialize auth initialization, lazy startup, invitation recovery startup, and shutdown in admission order. Settle both signing-key loads before rollback, release partially acquired resources on failure, continue cleanup after supervisor errors, and recreate database-bound account settings after restart.

- [`059f85e`](https://github.com/rizom-ai/brains/commit/059f85e35bfd32a76caad601d87f45dc74e82403) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Validate and propagate causal provenance for collected messages through the same operation scope as sent messages, including nested dispatch and caller-context restoration.

- [`23f916d`](https://github.com/rizom-ai/brains/commit/23f916d1dcb42d4d4511a6167ebfbd41eabc37d2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Wait for every recurring-check cleanup task before reporting service-stop or plugin-unregistration failures. Preserve a single cleanup error and aggregate multiple failures instead of letting the first failed schedule bypass sibling drains.

- [`815edf3`](https://github.com/rizom-ai/brains/commit/815edf384e2acec98043b510c5b93568e2991cfe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Drain admitted recurring-check callbacks and alert deliveries after Effect interruption, before plugin or service teardown completes. Do not record cancelled checks as successful after their final alert delivery.

- [`d41d6c5`](https://github.com/rizom-ai/brains/commit/d41d6c5c9059eaea5097e022479c3bac339b6d8f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish first-Anchor setup tokens only after persistence succeeds. Serialize token lookup, rotation, consumption, and clearing so concurrent requests cannot expose unpersisted tokens or let pending creation undo setup-state clearing.

- [`a294aa5`](https://github.com/rizom-ai/brains/commit/a294aa5756acd7a44d55971e30c62becf15708e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden shell registration, acknowledgement barriers, and resource teardown:

  - Reject duplicate MCP capabilities without overwriting their owners, and propagate registration failures for plugin rollback.
  - Retain failed message collection acknowledgements so successful subscribers cannot hide a failed projection-wave completion effect.
  - Reject scoped plugin acquisition before registry mutation and keep attachment release handles bound to their own registrations.
  - Drain admitted durable progress polling before runtime teardown; progress monitor stop is now terminal and Promise-based.
  - Clear runtime-state prefixes atomically without parsing stale values, preserving literal wildcard, Unicode, and embedded-NUL matching.
  - Separate operator runtime contracts, schemas, action normalization, block normalization, and diagnostics into private responsibility-owned modules without changing rendered output.

## 0.2.0-alpha.460

### Patch Changes

- [#452](https://github.com/rizom-ai/brains/pull/452) [`7a51f32`](https://github.com/rizom-ai/brains/commit/7a51f32b9264e81a9083e4b62cb9aba05e19ca34) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact form runs on its own policy the moment a brain adds the `contact` plugin: its origin is the brain's site URL (the local one in a development run), the deployment's preview host is served beside it, and the alert's Inbox link is derived from Studio's mounted workspaces route. Configuration is only for a value the owner wants different — a longer retention, tighter limits — and each override is held to the policy's bounds. Behind a TLS-terminating proxy, which is how an HTTPS origin is served, the proxy's protocol is believed.

## 0.2.0-alpha.459

### Patch Changes

- [#453](https://github.com/rizom-ai/brains/pull/453) [`e1bd16e`](https://github.com/rizom-ai/brains/commit/e1bd16ecaa0be303c5b3392b6eb03377402e35d5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor's question is screened before the guest model answers it. One call on the guest model classifies the question, from the question, the visitor's two before it and the site's public topics, as in scope, off topic, abusive, an injection attempt or harmful. A question outside scope gets the site's refusal line, or a neutral one, without running the answer or finding sources for it; its cost is the screening call alone. A screening call that fails lets the answer through and marks the turn unscreened. The turn's response carries the outcome, and the screening call's usage counts toward the turn's settlement.

- [#453](https://github.com/rizom-ai/brains/pull/453) [`8c92284`](https://github.com/rizom-ai/brains/commit/8c92284d48f22a3a9c7e490f17958a21684f0f55) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The guest usage record keeps a screened-out question as `refused`, with its category, and marks an answer given because screening failed as `unscreened`. The Studio guest chat monitor counts screened-out questions today and this month, by category, shows the category on recent questions, and counts unscreened answers. Its today and this month now follow the record's clock rather than the host's.

- [#453](https://github.com/rizom-ai/brains/pull/453) [`8fcfa2f`](https://github.com/rizom-ai/brains/commit/8fcfa2f51da01d03cf3bb8fe3457e7e9a2ec0459) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Web Chat screens each guest question against the site's `ask-content` topics, and `ask-content` gains an optional `refusal` line: what a visitor reads when their question is off topic, abusive, an injection attempt or harmful. Without it, the visitor reads a neutral line. The team recipe's `ask-content` no longer carries the removed `attribution` field.

## 0.2.0-alpha.458

### Patch Changes

- [#448](https://github.com/rizom-ai/brains/pull/448) [`f7bbbe2`](https://github.com/rizom-ai/brains/commit/f7bbbe23090da7e9851a03ac3cd36df17653b036) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor's answer is charged for its embeddings: the searches its tools ran and the search that found its sources. The embedding provider reports each call to a usage meter, each guest turn is measured, and its settlement counts the tokens and prices them at text-embedding-3-small's published rate ($0.02 per 1M tokens). An embedding model without pricing leaves the turn's cost unknown, so it is charged at the turn's maximum. Before, every guest answer recorded 0 embedding tokens.

## 0.2.0-alpha.457

### Patch Changes

- [#444](https://github.com/rizom-ai/brains/pull/444) [`166d77e`](https://github.com/rizom-ai/brains/commit/166d77ea46aa8e601fa2974712307708f23a2aba) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Closing the keyboard in the phone Ask sheet fills the screen again, with the composer at the bottom where a tap brings the keyboard back. The sheet follows the visible area only while its composer has focus: Safari blurs the field while it still reports the keyboard's height, and may report nothing once the keyboard has gone, which left the sheet at half height.

## 0.2.0-alpha.456

### Patch Changes

- [#443](https://github.com/rizom-ai/brains/pull/443) [`cf06121`](https://github.com/rizom-ai/brains/commit/cf061218d627c52e00a9e4ce7c0698922ee5c08c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - While the phone Ask sheet covers the page, no blur on the page behind it paints. Safari kept drawing a hidden frosted header's blur, so a text-less bar sometimes showed at the top of the open sheet. The cover now switches blur off everywhere but the sheet, and restores it when the sheet closes. The Ask box contract gains `ASK_COVER_ATTRIBUTE` and `ASK_COVER_STYLE`.

## 0.2.0-alpha.455

### Patch Changes

- [#441](https://github.com/rizom-ai/brains/pull/441) [`b683034`](https://github.com/rizom-ai/brains/commit/b68303447e2a9117ee50f9e6bf76df66ea102a44) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An agent file that leaves out its About, Skills or Notes section keeps the sections it has, so a hand-written agent no longer loses its skill tags, its place in a named constellation, or its capabilities in SWOT assessments. Agent bodies are now read and written by one shared format in `@brains/plugins`.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`9d172de`](https://github.com/rizom-ai/brains/commit/9d172de3fe1f5336bfe34f23c94859c1556b70f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Agents saved before agent kinds were renamed on 22 July 2026 read again instead of being quarantined: a `professional` agent reads as a `person` and a `collective` as an `organization`, both when a file is imported and when a stored agent is parsed. A kind that was never valid is still refused.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`3bd0a1c`](https://github.com/rizom-ai/brains/commit/3bd0a1cc9deab7582349128b3e808a8841ce901c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask box host takes an optional prompt for its field, so a page can show its own words (such as the shared Ask note's title) before the visitor types.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`d468310`](https://github.com/rizom-ai/brains/commit/d46831011f1aa959e434213b55cdeb0e01083044) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The homepage's authored Ask copy can be read on its own (`loadAskContent`) by a page that docks the box itself and needs no contact door, the Ask box host is a shared piece a site can place, and the proximity map's authored copy fields are exported as their own schema.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`3830822`](https://github.com/rizom-ai/brains/commit/3830822088cc236df8518c2032f1cf4485a082b2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact form states only the retention period its owner configured. It no longer tells visitors that deletion can run late or that backups may keep copies, claims no owner had set, and drops the expired-form note; an expired form still says so when it is sent.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`9dca756`](https://github.com/rizom-ai/brains/commit/9dca7567927842c78d24f14e916ba38d0f362b08) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact form now appears inside the site's own page. The contact plugin gives the site `/contact` and `/contact/thanks` pages that the site builds with its own layout, fonts, bar and footer around an empty slot; on each request the plugin fills the slot with the form and its one-time token, so the form still works without JavaScript. A route handler can return a `SitePageResponse` with a slot for this, and the webserver fills the slot for any method or status, falling back to the handler's own page where the site has no such page. Every brain site gets a contact page in its own look, the professional and organization sites included.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`51a03d6`](https://github.com/rizom-ai/brains/commit/51a03d64a6cd0e69a5316e4932b871f34b9839c4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact form serves the local preview host beside a local origin (`http://preview.localhost:8080` beside `http://localhost:8080`), as the webserver already serves the preview site there, and treats `*.localhost` names as loopback. A preview-built page's link to the form no longer lands on "Contact unavailable" when a brain runs locally.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`e1edce0`](https://github.com/rizom-ai/brains/commit/e1edce0f707f656530717ab5cc65f2305d34988e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A built site's pages link only the icons the build has: `/favicon.svg` and `/favicon.png` each appear in the head only when the site package or the app's public folder provides them, with the SVG listed last so browsers that take the last icon use it. Sites without an icon no longer send every visitor's browser to two missing files.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`8e30c3f`](https://github.com/rizom-ai/brains/commit/8e30c3f88b40edb83d647665a0574ccf2510c282) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An anchor profile whose content is invalid, such as one carrying a key the profile schema no longer accepts, is now quarantined by directory sync as `anchor-profile.md.invalid` with its content intact. Before, the failure was treated as retryable, so on a brain's first start the default "Unknown" profile was written over the author's file, and with git sync pushed back to the content repository. A persist validator can now report that content is invalid in itself with a schema-phase validation error, which is kept rather than treated as a live policy refusal.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`31e0bf6`](https://github.com/rizom-ai/brains/commit/31e0bf692f3e22157bc07d070af2cb1bfdaa3df7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Team brains get their own site. The new organization site opens on a radar of the people, teams and organizations the team works with, drawn in the professional site's look: the team at the centre of a quiet scope, each agent placed by how close its work runs to the team's and named beside its mark, related agents gathered into named constellations, and a pulse radiating from the centre that lights each agent as it arrives. Beside it sits the team's authored opening, or its anchor profile's words when nothing is authored, with the topics, the contact door and the Ask box when the brain serves them. An about page presents the team's purpose, focus areas, capabilities and working principles, or an organization's mission, offerings and values. New team brains scaffold the site; existing brains keep the site they set in `brain.yaml`, and any team or organization brain can select `@brains/site-organization` there.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`3d8d163`](https://github.com/rizom-ai/brains/commit/3d8d163d17d9b4d9b142040a788ac78c9ef6c388) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The professional site's atlas homepage, its authored opening and Ask box checks, and its site layout now come from a shared atlas package, so other sites can build on them. Nothing a visitor sees changes.

- [#441](https://github.com/rizom-ai/brains/pull/441) [`b28cf5a`](https://github.com/rizom-ai/brains/commit/b28cf5a8b5f649c170f69024988db7bcd8a4cc4d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render the site once after every start, so an upgrade's template, component and style changes reach the published site even when no content changed; unchanged builds are still skipped while the app runs. The per-template `renderVersion` option is removed.

## 0.2.0-alpha.454

### Patch Changes

- [#440](https://github.com/rizom-ai/brains/pull/440) [`467f476`](https://github.com/rizom-ai/brains/commit/467f476a1c089ae0f46b8e65938f87675f489c37) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask box says nothing under its composer: the note and "About this chat" are gone, and only an over-limit warning appears there, while the draft is too long.

- [#440](https://github.com/rizom-ai/brains/pull/440) [`170627a`](https://github.com/rizom-ai/brains/commit/170627a74751e592f1818776a8209aa2ef2b21f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The site-builder takes a site's entity display settings through the site contract's own schema instead of a copy that dropped what it did not list. A site's `citable` choices now reach the answers: on the professional site a visitor's sources are its essays, presentations and projects, not topics or social posts. An unknown entity display key now fails at startup instead of being dropped.

## 0.2.0-alpha.453

### Patch Changes

- [#439](https://github.com/rizom-ai/brains/pull/439) [`3d40351`](https://github.com/rizom-ai/brains/commit/3d40351fa5b05ab04d1e7a196a3287a4fda5bf57) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Honor explicit citable:false exclusions even when no entity type opts into citations. Keep published-only list and count views bounded when callers supply lifecycle-status filters or publishedOnly:false: intersect those filters with the publication gate instead of exposing drafts. Preserve unbounded preview behavior and custom per-type published statuses.

## 0.2.0-alpha.452

### Patch Changes

- [#438](https://github.com/rizom-ai/brains/pull/438) [`8df97bf`](https://github.com/rizom-ai/brains/commit/8df97bf413df6bc4d5d0d20e06366b2720a591c6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor's answer lists only the pieces of work a site marks `citable` in its entity display: on the professional site, essays, presentations and projects — the pieces that light up on the homepage atlas. Topics, series, links and social posts no longer appear as sources next to the essays they point at. A site that marks no type keeps citing any type it has pages for. A site override that relabels a type now keeps the base site's other display settings for it instead of replacing the whole entry.

- [#438](https://github.com/rizom-ai/brains/pull/438) [`8d401d0`](https://github.com/rizom-ai/brains/commit/8d401d0d1388223963de9765303a964dcd298bb8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask box reads as one conversation. There are no "You" and owner labels over each turn (screen readers still hear who speaks), one rule parts the turns, and an answer's lists and headings keep the text's rhythm and size. Sources are a list of rows instead of pills. The note under the composer is the same in every state, "Answers use published work only. Leave private details out.", with "About this chat" beside it in place of the About link above the conversation. The waiting line names the work, not the person. "↓ Rest of the answer" takes the note's line while there is more to read, instead of a round button over the text, and text fades out toward the composer instead of being cut. The send button is quiet until there is something to send. On a phone the open sheet has no title row: its close button floats over the top corner, the starting questions are a list, and answers read at 15px. `ASK_SHEET_HEADER_HEIGHT` is removed from the Ask box contract.

- [#438](https://github.com/rizom-ai/brains/pull/438) [`57bb96e`](https://github.com/rizom-ai/brains/commit/57bb96e61b54f676a04c2c467124da739ef6ef18) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The professional site's atlas homepage says the owner's name once: the byline over the headline is gone, and with it the ask-content `attribution` field. The ask box asks "Ask about my work…" before and after it mounts (a host sets the box's first placeholder with `ASK_PLACEHOLDER_ATTRIBUTE`). An answer's sources take their mark's shape and are named as the map's legend names their kind. A lit piece is its shape in the accent with one thin ring. The send button is quiet until there is something to send. On phones, the type is smaller, the starting questions are a list between hairlines, the map strip keeps lit pieces near its edge in view, and text passes under a short fade below the strip.

- [#438](https://github.com/rizom-ai/brains/pull/438) [`0d57efc`](https://github.com/rizom-ai/brains/commit/0d57efc8e96dd0dd2978ff4c06369c1218675a1b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - People reading a brain publicly — site visitors asking in the Ask box, public chat users — only reach published work. Search, lookups by id, slug or title, listings, insights and an answer's sources all leave drafts out, using each entity type's own published statuses. Before, a visitor's answer could quote and link an unpublished draft, and the insights tool listed draft titles. A production site build's search now applies the same gate as its listings.

## 0.2.0-alpha.451

### Patch Changes

- [#437](https://github.com/rizom-ai/brains/pull/437) [`9c69413`](https://github.com/rizom-ai/brains/commit/9c694130035731efe61b97c2c5e3b9e76bbb735b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Site runtime scripts that the build serves itself now load from a content-fingerprinted src (`/scripts/homepage-atlas.js?v=…`). A release that changes a script reaches visitors on their next page load instead of after the four-hour browser and CDN cache runs out.

## 0.2.0-alpha.450

### Patch Changes

- [#436](https://github.com/rizom-ai/brains/pull/436) [`db31d1f`](https://github.com/rizom-ai/brains/commit/db31d1f8c7c1211ae667c99b5a2966b0a88cd755) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In the phone conversation, a tap on the map's strip brings the whole map back to the top, rather than opening a mark too small to aim at; at full height, taps work on the marks as before.

## 0.2.0-alpha.449

### Patch Changes

- [#435](https://github.com/rizom-ai/brains/pull/435) [`1c4c0cb`](https://github.com/rizom-ai/brains/commit/1c4c0cbd7ba417f9cd73cd399d8539063b50f5eb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The first opening of the phone conversation hides the page behind it too, from the moment the sheet has risen, not only once the conversation has loaded (which can take a second or more).

## 0.2.0-alpha.448

### Patch Changes

- [#433](https://github.com/rizom-ai/brains/pull/433) [`2c0c48b`](https://github.com/rizom-ai/brains/commit/2c0c48bf16807acd11917ff24a866fe41b9328e0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - While the phone conversation is open, the rest of the page is out of sight: once the sheet has risen over it the page is hidden, and it shows again as the sheet starts to fall away. Nothing of the homepage or footer can show through wherever Safari's keyboard and bars briefly leave the sheet short of the screen.

## 0.2.0-alpha.447

### Patch Changes

- [#431](https://github.com/rizom-ai/brains/pull/431) [`c5af76a`](https://github.com/rizom-ai/brains/commit/c5af76a051bde7ddcdba5e13525023f1a482ba23) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On phones, the page behind the Ask conversation is held where it was when the visitor's finger landed on the box, not where Safari had already scrolled to reveal it, so closing the conversation returns to that place.

- [#432](https://github.com/rizom-ai/brains/pull/432) [`5949cb4`](https://github.com/rizom-ai/brains/commit/5949cb4caf89a1168b45d8fb243a5f2a0f4a7240) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Opening the phone conversation again from the page holds the page still exactly as the first opening does: where the finger landed, at once, before Safari moves anything for the keyboard.

## 0.2.0-alpha.446

### Patch Changes

- [#426](https://github.com/rizom-ai/brains/pull/426) [`f58e0fc`](https://github.com/rizom-ai/brains/commit/f58e0fcf0bc58f6d88184a8efe1a10fec74d90a4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add plugin-owned `content`/`system` entity-type classification, defaulting to content and available through public `defineEntity` authoring. Mark prompts, skills, playbooks, assessments, agents, identity and site configuration, and grouping definitions as system types.

  Use one registry-enforced grouping eligibility rule for runtime declarations and Studio discovery. System types never contribute fields or membership counts and never appear as exclusion choices. Studio navigation consumes registration metadata, including custom system types, rather than inferring classification from type names.

  Keep authored Markdown and exact memberships unchanged. Previously saved system exclusions remain in source but are not presented as selectable or unavailable options. Other unavailable exclusions remain visible and removable.

- [#429](https://github.com/rizom-ai/brains/pull/429) [`03341b3`](https://github.com/rizom-ai/brains/commit/03341b348d06aa11e216d043a499cacb2f0a8fe7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On phones, the page behind the Ask conversation now holds still in Safari too: it is pinned at its scroll position from the first tap (Safari scrolled a page whose root only hid its overflow, both to reveal the focused field and under a swipe), so the homepage and footer cannot move into view behind the conversation, and closing returns the page to where it was.

## 0.2.0-alpha.445

### Patch Changes

- [#428](https://github.com/rizom-ai/brains/pull/428) [`91d165d`](https://github.com/rizom-ai/brains/commit/91d165d4b1f10e3978561e0760a6fe6ad2216d8c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The phone conversation's header is its title and a way out; it no longer links to "About", whose notice the line under the composer already gives.

## 0.2.0-alpha.444

### Patch Changes

- [#427](https://github.com/rizom-ai/brains/pull/427) [`ad725df`](https://github.com/rizom-ai/brains/commit/ad725dfb44ae84502a91dec1991d792b66d9f74e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On the atlas map, an open title card on a lit piece now sits above the other lit pieces instead of under them.

## 0.2.0-alpha.443

### Patch Changes

- [#424](https://github.com/rizom-ai/brains/pull/424) [`eaf4cc3`](https://github.com/rizom-ai/brains/commit/eaf4cc36792d9564715dd0c9d8900bba9d765f3c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix a rare "Projection batch cannot join active batch" fencing failure that could hit unrelated jobs. The job queue dispatches jobs as Effect fibers, which have no relationship to Node's `AsyncLocalStorage` tracking, so an unrelated job's leftover projection-batch scope could appear ambient to a different job and trip the identity fence on jobs that were never actually nested inside it. The worker now resets the projection-batch coordinator's ambient scope to empty before running each job, so a job's batch identity can never leak from another job.

## 0.2.0-alpha.442

### Patch Changes

- [#423](https://github.com/rizom-ai/brains/pull/423) [`7bfcaa6`](https://github.com/rizom-ai/brains/commit/7bfcaa635c9b23e51d59129612ce4293ca3f7570) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The phone conversation's map is now part of the conversation rather than a layer over it: Web Chat's box offers a dock at the top of its scroll (`ASK_DOCK_ATTRIBUTE`), and the atlas lends its map there while the conversation is open. It scrolls up with the answer until only a strip is left, pinned under the header with the lit pieces in view, so a swipe anywhere, the map included, scrolls the conversation with the phone's own momentum. "Where it's cited" now sits beside its piece, where no edge of the map cuts it off.

## 0.2.0-alpha.441

### Patch Changes

- [#391](https://github.com/rizom-ai/brains/pull/391) [`f9b6e36`](https://github.com/rizom-ai/brains/commit/f9b6e3696b76b921e939c7140c5e41a67dfc00f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare image and document binary storage through entity type configuration. Sanitize binary bodies and search excerpts, exclude binary entities from stale insights, and reject unsupported prompt generation without hardcoded type checks.

- [#391](https://github.com/rizom-ai/brains/pull/391) [`f9b6e36`](https://github.com/rizom-ai/brains/commit/f9b6e3696b76b921e939c7140c5e41a67dfc00f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Recover mangled entity update confirmations from the exact stored proposal rather than implicitly approving agents. Preserve entity identity, optimistic concurrency, permissions, and single-use tokens. Keep agent approval instructions with agent-discovery.

- [#391](https://github.com/rizom-ai/brains/pull/391) [`f9b6e36`](https://github.com/rizom-ai/brains/commit/f9b6e3696b76b921e939c7140c5e41a67dfc00f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let entity types declare their default system_list sort order. Apply blog post publishedAt ordering in the entity service before pagination rather than reordering an already limited page.

- [#391](https://github.com/rizom-ai/brains/pull/391) [`f9b6e36`](https://github.com/rizom-ai/brains/commit/f9b6e3696b76b921e939c7140c5e41a67dfc00f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let entity types opt into extract-markdown uploads with markdownImport. Notes declare support; unsupported imports list the installed types that accept markdown extraction.

- [#391](https://github.com/rizom-ai/brains/pull/391) [`f9b6e36`](https://github.com/rizom-ai/brains/commit/f9b6e3696b76b921e939c7140c5e41a67dfc00f1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove the anchor-profile fields-only update prohibition. Use the generic persistence probe to reject non-persisting declared field changes while allowing supported updates such as visibility under the existing authorization policy.

## 0.2.0-alpha.440

### Patch Changes

- [#419](https://github.com/rizom-ai/brains/pull/419) [`f1548a5`](https://github.com/rizom-ai/brains/commit/f1548a56b26f962d3094ab4833dad81f9b5b380b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - In the phone conversation on the atlas homepage, the map under the header is as tall as the page's at the top of the conversation and shrinks to a strip as the answer scrolls beneath it, keeping the lit pieces in view. A listed source takes you to its piece: the map grows back, the piece pulses and its card opens; a lit piece's card offers "Where it's cited", which scrolls the answer to that source. Title cards near the map's top open below their mark. Web Chat's box opens an answer below whatever a host docks under its header.

## 0.2.0-alpha.439

### Patch Changes

- [#418](https://github.com/rizom-ai/brains/pull/418) [`ee1213f`](https://github.com/rizom-ai/brains/commit/ee1213f9276e952cefa8fd85819a8f92c9c35a63) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The phone conversation's map strip keeps its size as the conversation opens, and changes height only while the keyboard folds it or it opens into the whole map; marks cut by its edges fade out. An open title card on the map sits above every other mark. "Connecting to chat…" is said to screen readers only, so the sheet opens complete.

## 0.2.0-alpha.438

### Patch Changes

- [#415](https://github.com/rizom-ai/brains/pull/415) [`cfe9ad5`](https://github.com/rizom-ai/brains/commit/cfe9ad50eed5160fe281f59ff4a5d6eee3c80b30) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The phone conversation on an Ask box behaves as one piece. The sheet opens complete (the chat's files are fetched once the page is idle), rises into view and falls away when closed, and never reopens by itself after being closed while loading. A reload with it open returns to where the page was. While an answer is written, the box shows where it will appear and offers to stop waiting only after 20 seconds; the "Latest" control is a round button clear of the text, and the sheet no longer links to the full chat. On the atlas homepage the map strip is a window onto the same map at the page's size and zoom, pans only when an answer moves it, keeps its marks at their own size while zoomed, folds with the keyboard, and opens into the whole map until "Back to the answer".

## 0.2.0-alpha.437

### Patch Changes

- [#393](https://github.com/rizom-ai/brains/pull/393) [`cc7500a`](https://github.com/rizom-ai/brains/commit/cc7500af3a6a0deb593c221f2009c121d1708b71) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Apply groupings to every eligible content type by default. Replace the explicit contributor checklist with optional `excludeTypes` under a collapsed Exclude types disclosure. Singleton controls, types without frontmatter adapters and binary asset types stay outside grouping participation by convention.

  Resolve participation consistently for schema extensions, validation, scoped descriptors and reprojection. Removing an exclusion restores participation without rewriting stored memberships. Preserve unavailable exclusions rather than silently dropping them.

  Prevent queued directory imports from undoing newer Studio saves. Capture per-file entity revisions at admission and use atomic conditional upserts; skip stale work with a visible issue while preserving source files and pending exports. Conditional upserts never retry a raced create as an unconditional update.

  Definitions no longer accept explicit `types` lists. There is no compatibility reader or automatic conversion; smoke's test definitions must use the current document shape when this version is deployed.

## 0.2.0-alpha.436

### Patch Changes

- [#414](https://github.com/rizom-ai/brains/pull/414) [`e6c1f40`](https://github.com/rizom-ai/brains/commit/e6c1f4080e3c87f06dd53e566ef5cbc73c66b151) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor's answer's sources are now found on deployments whose site address is configured as a bare domain, such as `yeehaa.io`; before, building their links failed and the answer fell back to its lookups' sources.

## 0.2.0-alpha.435

### Patch Changes

- [#413](https://github.com/rizom-ai/brains/pull/413) [`c3c8caf`](https://github.com/rizom-ai/brains/commit/c3c8caf1d6ed3ba835814002273c50e7461a4672) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A visitor's answer now cites the public pages closest to it in meaning: with embeddings enabled, the brain searches with the finished answer and keeps up to five pages the site shows, near the closest match, each with its address on the site. The homepage map lights those pages, so an answer about three essays lights the three essays even when the model read about them in a note or a social post. When the closed Ask box on a phone leaves the page, its "Latest" button no longer lingers there.

## 0.2.0-alpha.434

### Patch Changes

- [#412](https://github.com/rizom-ai/brains/pull/412) [`4b385c3`](https://github.com/rizom-ai/brains/commit/4b385c3781e96c2099abf18a196bb110b8556697) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On phones, the open Ask sheet speaks in the site's words: it is titled "Ask <owner>", labels answers with the owner's name, shows the visitor's question as a bubble, lists an answer's sources as links and notes that answers come from what the owner has published; the "Answer received" status is gone. The atlas map strip under the sheet is now a window onto the map at its normal proportions instead of a squashed copy, and it slides to where an answer's sources sit.

## 0.2.0-alpha.433

### Patch Changes

- [#410](https://github.com/rizom-ai/brains/pull/410) [`8dfc94d`](https://github.com/rizom-ai/brains/commit/8dfc94d9cab307024909e81c86817cba619915db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Redirect retired operator Ask pages to Studio Chat at `/chat`, leaving authentication to Studio. Return 404 when Studio Chat is not registered. Public guest Ask remains unchanged.

- [#410](https://github.com/rizom-ai/brains/pull/410) [`8dfc94d`](https://github.com/rizom-ai/brains/commit/8dfc94d9cab307024909e81c86817cba619915db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Retire Web Chat's operator bundle, page renderer, asset routes and browser-only session UI. Package only the guest Ask, box and dashboard bundles alongside Studio Chat. Remove browser-supplied `inboxContext` and its one-shot prefill contracts; Studio's authorized stored Inbox handoff remains. The old detach button is intentionally retired: start a new conversation for a different topic.

- [#410](https://github.com/rizom-ai/brains/pull/410) [`8dfc94d`](https://github.com/rizom-ai/brains/commit/8dfc94d9cab307024909e81c86817cba619915db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add confirmed permanent conversation deletion to Studio Chat, including archived conversations. Protect drafts, uploads and active turns, lock the composer during deletion, and ignore late completion after navigation. Failed or unacknowledged deletion stays visible without automatic retries. This restores an operator-chat capability required before retiring the old Ask bundle.

- [#410](https://github.com/rizom-ai/brains/pull/410) [`8dfc94d`](https://github.com/rizom-ai/brains/commit/8dfc94d9cab307024909e81c86817cba619915db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let Studio own the Chat interaction, advertised endpoint, and source-backed Inbox “Discuss in chat” handoff. Link directly to `/chat`, and register these entry points only when web-chat is installed. Web-chat no longer advertises a second operator chat UI.

## 0.2.0-alpha.432

### Patch Changes

- [#411](https://github.com/rizom-ai/brains/pull/411) [`2a3f74f`](https://github.com/rizom-ai/brains/commit/2a3f74fc4b328336b36f75bfd96b8c8c18f36865) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A guest answer now opens at its question, so it reads from the start; "Latest" follows the end again. An answer's sources are now the search results it names, however they scored, plus what it read directly. An answer that names none keeps each search's best results, as before. So the essays an answer discusses light up on the homepage map, rather than the higher-scored notes and topics it passed over.

## 0.2.0-alpha.431

### Patch Changes

- [#389](https://github.com/rizom-ai/brains/pull/389) [`7650439`](https://github.com/rizom-ai/brains/commit/7650439502c4bf91d9370b72d952aec25bdff8c2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Start modern Streamable HTTP responses in the SDK's SSE mode so its keepalive comments cover silent model/tool execution before the final result. This prevents that initial silence from exhausting a proxy's response-header timeout without increasing deployment timeouts. Authentication, confirmation handling, request cancellation, and stateless legacy compatibility remain unchanged.

- [#409](https://github.com/rizom-ai/brains/pull/409) [`aeb4e6c`](https://github.com/rizom-ai/brains/commit/aeb4e6c2f28c2c213955514893306cd05f02fcee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, the Ask box opens full screen once the visitor engages, instead of staying half-way down the page under the keyboard.

  - **Keyboard:** the sheet fits the visual viewport, so the composer sits on the keyboard.
  - **Page:** the page behind the sheet is locked.
  - **Closing:** the close button, Back and Escape all close it, and sending closes the keyboard so the answer gets the screen.
  - **Map:** the homepage atlas docks its map as a strip under the sheet header, where the answer's sources light up, and folds the strip away while typing.
  - **After closing:** the box offers "Continue conversation" above its composer.
  - **Contract:** `@brains/contracts` adds `ASK_SHEET_MEDIA`, `ASK_SHEET_ATTRIBUTE`, `ASK_KEYBOARD_ATTRIBUTE` and `ASK_SHEET_HEADER_HEIGHT` for hosts.

- [#409](https://github.com/rizom-ai/brains/pull/409) [`48f328a`](https://github.com/rizom-ai/brains/commit/48f328aa66fce00557d54a9c128268514d8513ab) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Ask box's code is now loaded at versioned addresses, so a release reaches visitors straight away instead of after their browser or edge cache expires (up to four hours on Cloudflare). The unversioned `/ask/assets/box.js` that sites reference is now a stub that never changes: it reads the current version from `/ask/assets/version`, which is never cached, and loads `/ask/assets/boot.js?v=…`, which loads `guest.js` and `guest.css` at the same version.

## 0.2.0-alpha.430

### Patch Changes

- [#396](https://github.com/rizom-ai/brains/pull/396) [`c26ff7a`](https://github.com/rizom-ai/brains/commit/c26ff7ab7ee8529a3b4776ae52b9d995c8340dd7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The public Ask page and Ask box follow the newest message the way Studio Chat does: one "close enough to the bottom" distance for all three, and "Latest ↓" moves focus to the conversation it scrolls.

- [#397](https://github.com/rizom-ai/brains/pull/397) [`b2f9b74`](https://github.com/rizom-ai/brains/commit/b2f9b745a713014cf08077c025747c229c01cf49) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A guest lookup that returns an answer instead of results, such as the entity types a list knows, now reaches the model in the tool's own words (bounded to 500 characters), so it can correct its request. Guest answers speak of the brain's anchor in the third person.

## 0.2.0-alpha.429

### Patch Changes

- [#394](https://github.com/rizom-ai/brains/pull/394) [`9077f1c`](https://github.com/rizom-ai/brains/commit/9077f1cf3f9d461fe077c6cf66004e608c9973b1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat now runs on the brain's own agent as a public user.

  - **Same agent as owner chat:** the brain's model, identity, public profile (without the owner's email) and instructions, the reviewed public read tools, and normal search. A short visitor instruction tells it to answer from the brain's public content.
  - **Guest-only limits removed.** They ended answers early or emptied them: a three-step cap, output, context and lookup caps, a 32 KB request guard, a separate guest search and a 30-second stream idle timer.
  - **Deadline:** an answer is bounded by a three-minute deadline.
  - **Cost:** measured from each step's reported usage, and charged the answer cap when it cannot be measured.
  - **Diagnosable failures:** a failed or empty guest turn is logged with its reason; visitors still see only that the answer failed.

## 0.2.0-alpha.428

### Patch Changes

- [#392](https://github.com/rizom-ai/brains/pull/392) [`223282b`](https://github.com/rizom-ai/brains/commit/223282ba7bc0735a901655988269185662ca0f1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The embedded Ask box opens empty on every page load instead of restoring the tab's last conversation. The full chat page (`/ask`) still continues the conversation the box hands it, and the browser's back button still returns to an answer.

- [#392](https://github.com/rizom-ai/brains/pull/392) [`e26b1ef`](https://github.com/rizom-ai/brains/commit/e26b1ef5b4eb6d9c626332da0139618150abe8bb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat and the contact form no longer show a retention notice. The chat session carries no `recording` notice, a question carries no `disclosure` revision, and every admitted question is kept for the owner's Studio view. The contact form drops its "Your note is kept for N days" paragraph. Retention and deletion work as before.

## 0.2.0-alpha.427

### Patch Changes

- [#390](https://github.com/rizom-ai/brains/pull/390) [`7dea587`](https://github.com/rizom-ai/brains/commit/7dea587a0f9549ddc1fda21096d48feb9994ee1f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat is quieter and more honest.

  - A guest lookup that finds nothing now tells the model that nothing public matches. Before, every failed lookup read as "Public retrieval unavailable", so the model told visitors that retrieval was down.
  - A lookup past the turn's limit, or with an oversized result, now says so, so the model can answer with what it found.
  - The homepage atlas scrolls a docked conversation only with its text column, with a thin themed scrollbar; the answer area no longer has a scrollbar of its own.
  - The box drops "You can draft while you wait."
  - The recording notice now reads "Questions are kept for the site owner for N days, even if you delete this chat."

## 0.2.0-alpha.426

### Patch Changes

- [#386](https://github.com/rizom-ai/brains/pull/386) [`8e6a93f`](https://github.com/rizom-ai/brains/commit/8e6a93fc80511ff66c30d4b97dac094f1d5be716) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A job whose attempt lease expired is reclaimed by the next free worker even while the worker that claimed it is still running; the attempt fence stops the old attempt's late writes. Before, a worker that stopped renewing a lease without exiting left the job processing indefinitely, which kept the queue from ever going idle and blocked every deploy at the pre-deploy backup. The backup gate now treats such an abandoned job as rerunnable work, names it in the deploy log and backs up.

- [#388](https://github.com/rizom-ai/brains/pull/388) [`7086bff`](https://github.com/rizom-ai/brains/commit/7086bffad5695733bb11f150a57e88e08a2845ca) Thanks [@yeehaa123](https://github.com/yeehaa123)! - An environment variable set to an empty string now counts as unset in `brain.yaml` interpolation, the way deploy tooling passes a secret that is not configured. The plugin it configures is skipped as missing config instead of failing validation on an empty value.

- [#387](https://github.com/rizom-ai/brains/pull/387) [`17f5453`](https://github.com/rizom-ai/brains/commit/17f5453ea6821f0db371c5845556bb7cfaa4cc78) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A guest answer that fails no longer holds its place. When the model call returns an error, the answer settles as failed and is charged the $0.05 answer cap, so the visitor can ask again; an answer still active past its deadline (a process that died mid-answer) settles as interrupted at the cap on the next admission. Before, both stayed reserved for good, and three failed answers filled preview guest chat's concurrency so every later question was refused as busy.

- [#386](https://github.com/rizom-ai/brains/pull/386) [`ee6a4dd`](https://github.com/rizom-ai/brains/commit/ee6a4ddd0275726256928a173f6054e81c7d0024) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A plugin whose configuration is wrong — an unknown key or a value of the wrong type — now stops the brain from starting with the validation message, instead of being dropped without a trace. A plugin is still skipped when its only problem is a required value that is not set, such as a credential whose environment variable is absent.

## 0.2.0-alpha.425

### Patch Changes

- [#383](https://github.com/rizom-ai/brains/pull/383) [`fb6d178`](https://github.com/rizom-ai/brains/commit/fb6d178aebdfde6ab0544bd97ac1fc425e0ba937) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Activate the shared Groupings document after contributor registration. Derive Studio labels, contributor descriptors and all four open/closed and one/several membership modes from its source. Refresh current rules after refused saves without discarding local drafts.

  Reject the removed Studio `groupings` configuration and competing static declarations. Remove the vocabulary entity and runtime readers, and update canonical permissions to `grouping-definitions`. There is no compatibility reader, alias, dual write or startup conversion. The old feature is used only on the smoke test site; its test setup will use the new document directly, without a legacy converter or conversion rehearsal.

  Check schema-admitted entities when probing field-tool persistence. Source-only definition fields must not appear to save when validation would strip them: use full Markdown replacement instead. Cover source activation through real plugin/session/editor integration and the exact packed Brain CLI, including refused writes and unchanged drafts/source. Smoke deployment and running-app acceptance remain separate from this code change.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`48b29ff`](https://github.com/rizom-ai/brains/commit/48b29ff5ff9ec28de232330db609540b8d3732eb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Read raw entity source when draining durable directory exports. Presentation-time image expansion must not replace authored body references, grouping memberships or allowed values in exported Markdown. Preserve existing visibility scope, placement, acknowledgement and retry behavior.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`a0d561f`](https://github.com/rizom-ai/brains/commit/a0d561fe3e73f08d4a21eb85b89103ae38bba39f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refuse the grouping definitions control document as a contributor, with a section-level validation issue and repairable handling of invalid stored definitions.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`0ce2ac5`](https://github.com/rizom-ai/brains/commit/0ce2ac5b2b8ab789ec21628db66c3c9f3fc0533f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep automatically opened singleton creation drafts clean until edited, and disable pristine singleton creation saves through the button, form and keyboard paths.

  Implement the approved Groupings editor and unified membership control, with independent cardinality/list rules, exact literal values, explicit removals, immutable saved keys, lossless duplicate-key drafts and read-only views. Ordinary editor integration uses document-owned descriptors and visibility-scoped usage reads.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`125d96f`](https://github.com/rizom-ai/brains/commit/125d96f90cf388ab7e5eaef26d341c40bd4b0f1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add read-only grouping-source refresh hooks before persistence, projection and grouping-dependent reads, and provide Studio's document-backed definitions contract with independent cardinality and list validation. Refresh failures refuse operations rather than use stale policy; uncached frontmatter parsing keeps repeated malformed-document reads repairable.

  These hooks underpin Studio's document-owned groupings and process-local reprojection readiness. The old configured groupings are used only on the smoke test site. Its test setup will use the new document directly; no legacy converter or automatic conversion is introduced.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`c55e0ea`](https://github.com/rizom-ai/brains/commit/c55e0ea460cf0c5a605b1adaf61061a910d8f4b2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add grouping usage reads with distinct entry totals and bounded, exact-value counts, including zero counts for unused values. One SQL statement applies admitted contributor types and visibility to every aggregate; duplicate and overlapping memberships do not inflate entry totals.

  Expose the read through Studio's trusted-session API and typed client, retaining cancellation, source refresh and initializing/retry behavior. No durable state or content changes are introduced. Mounting usage data in the reviewed Groupings page and activating the replacement document source remain pending.

- [#384](https://github.com/rizom-ai/brains/pull/384) [`d26d585`](https://github.com/rizom-ai/brains/commit/d26d5856a121236778fa9d386ff303afb0fb4d79) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat's budget works simply. A question is admitted while guest chat is on and the month's spend is under the owner's budget; nothing is reserved up front. Each answer runs within fixed limits (prompt size, answer length, model steps, searches) that hold it to about two cents, and when it finishes its measured cost is added to the month, or $0.05 when the provider reports no usage. The per-call cost quotes that refused real answers are gone from `GuestTurnBudget` (its accounting now only prices a settled turn), and changing the configured limits no longer locks out sessions or the owner's approval. The Studio budget starts at $0.05.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`6c9ccfb`](https://github.com/rizom-ai/brains/commit/6c9ccfbf70b0ae49cd038a0ebba41527b56ccf8f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reproject added grouping type/field pairs after definition writes, using the existing bounded metadata-only scan. Keep pending work and readiness entirely in memory: Studio returns initializing during scans, failed scans remain retryable without misreporting saved definitions, and startup reconstructs progress from source.

  Guard ordinary entity commits against a definition change after preparation. Stale writes, including no-op updates, are refused for retry before committing source or exports, using an in-memory publication revision and the existing write transaction.

  Independent processes conservatively verify their own projections on observed definition changes, including remove/re-add cycles detected through existing document timestamps. No database tables, migrations or persistent status records are added. The new definitions registration module remains an internal implementation checkpoint, not yet activated by StudioPlugin.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`cf1b1f5`](https://github.com/rizom-ai/brains/commit/cf1b1f515330ba07f179da997876fbb1ebe88d37) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect the reviewed grouping definition editor to ordinary draft, save, conflict, and navigation handling. Supply eligible contributor types and repair issues, batch visibility-scoped usage without adding repeated entry totals, and show initialization, unavailable counts, and retry states. Reuse the unified membership control in ordinary fields.

  Preserve invalid local drafts and literal definition values. Expose unparseable source for explicit repair rather than silently replacing it. Production definition-source activation and removal of the legacy configuration/vocabulary ownership path remain separate work; no migration is performed.

  Apply the documented Bun/StyleX DFG workaround to Studio UI builds as well as tests. Production runtime settings are unchanged; this is not an underlying Bun fix.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`d9925ab`](https://github.com/rizom-ai/brains/commit/d9925ab9386021c377b7ef8c5f138c75938ee549) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Read raw source for Studio editing and mutation preparation so image-like grouping values, unclaimed frontmatter and body references cannot be rewritten by presentation-time image expansion.

  Resolve Markdown preview images separately through an authenticated, visibility-scoped image read. Use the injected client, cancel superseded requests and discard previously authorized image data when the client/session changes. Preserve literal code examples and existing Markdown sanitization. Cover exact Note/Post source round trips, mounted preview-and-save behavior, opaque image IDs and restricted-image non-disclosure.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`89a70c1`](https://github.com/rizom-ai/brains/commit/89a70c1f048aa9d1ba9e895e837a4dfb6764ac5f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add atomic replacement of an entity registry's complete grouping set through `replaceGroupings`. Grouping-owned schema extensions are kept separate from permanent plugin extensions, so removing a grouping preserves owner/plugin fields and their refinements. Invalid replacements leave the active set unchanged; authored memberships and file identities are never rewritten.

  `validateGroupings` now preflights a complete replacement set. Studio's existing registration path includes already-registered declarations in that preflight. These registry primitives do not load a definitions document, coordinate readiness or automatically reproject stored content; their caller still owns those steps.

- [#383](https://github.com/rizom-ai/brains/pull/383) [`86e8937`](https://github.com/rizom-ai/brains/commit/86e89377bb1c1dfe98d752a791469597c737b8b6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restore ordinary no-op saves for existing System documents without weakening Groupings draft guards. Pristine singleton creation and unchanged Groupings remain blocked, including direct save actions as well as form and button submission.

## 0.2.0-alpha.424

### Patch Changes

- [#382](https://github.com/rizom-ai/brains/pull/382) [`33a50f0`](https://github.com/rizom-ai/brains/commit/33a50f0c131cfda826a35c4d80a014bc288e2567) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat sessions no longer stay refused after a release changes their limits. The session ledger adopts new limits only through an explicit owner action, and nothing ever took it, so after the preset change every visitor saw "Chat isn't available" even with guest chat switched on. Switching on in Studio (or reopening through the activation endpoint) now adopts the session limits too, and at startup a deployment whose owner authorized exactly the current policy brings its session ledger to that policy's limits.

## 0.2.0-alpha.423

### Patch Changes

- [#381](https://github.com/rizom-ai/brains/pull/381) [`272188b`](https://github.com/rizom-ai/brains/commit/272188bf8d8534fa7567da9ae002075de708dc84) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Managed guest chat is limited by a monthly budget the owner sets, not by counts of sessions or questions. The owner opens guest chat in Studio's Guest chat workspace with a budget in US dollars ($0.50 to $10,000), confirmed before it applies; the same form changes it while open. Each question reserves a $0.50 quote until its cost is measured from the provider's reported usage, and the unused part returns to the budget; unknown cost keeps the whole quote. The budget covers one UTC month. The activation endpoint still accepts only `{ enabled }` and reopens with the budget set in Studio. The preview preset's session and question counts become flood limits sized far above normal use (the old four sessions a day, deployment-wide, shut out everyone). The two-question lifetime trial is retired: a deployment that had guest chat on must open it again with a budget.

## 0.2.0-alpha.422

### Patch Changes

- [#380](https://github.com/rizom-ai/brains/pull/380) [`9f05393`](https://github.com/rizom-ai/brains/commit/9f053937e22deff5804427868bf0ad30e6b5c25b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The homepage chat box stays on preview across a restart. Web Chat records at startup whether the box is offered, and it checked that guest chat could answer, which waits for the search index. That is never ready at startup, so every restart or deploy recorded the box as off until the owner switched guest chat again. The record now follows the owner's switch and remaining allowance; the box itself says when chat cannot answer yet.

- [#376](https://github.com/rizom-ai/brains/pull/376) [`39cc6eb`](https://github.com/rizom-ai/brains/commit/39cc6eb4cde86fc1a2adb38c85d45fab6fe98319) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate MCP protocol registration from HTTP and stdio hosting. Hosted interfaces and protocol-only embeddings share the same tool handlers and registration lifecycle. Add the explicit ProtocolPluginProvider contract and have --mcp-basic use the selected interface's protocol provider without starting listeners or restoring disabled host dependencies. Preserve hosted HTTP dependency and authentication checks.

  Add regressions for listener-free registration, canonical headless/personal composition, unsupported providers, and an MCP chat/confirm long-note edit with exact stored-content assertions.

- [#376](https://github.com/rizom-ai/brains/pull/376) [`39cc6eb`](https://github.com/rizom-ai/brains/commit/39cc6eb4cde86fc1a2adb38c85d45fab6fe98319) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add exact-match `edits` to agent-backed `system_update` so small changes do not require regenerating an entire document. Reject missing, ambiguous, overlapping, and mixed-mode edits; preserve confirmation and content-conflict protection. Refresh changed source-derived metadata so a note heading edit also updates its title. Reject entity updates that supply both fields and content instead of silently discarding content. Align confirmation preview lines so insertions and deletions do not mark an unchanged suffix as rewritten, and preserve visible blank-line changes. Add long-note coverage for exact content and backslash preservation through confirmation.

  Add agent evals for 7, 14, and 17 KB note edits and combined title/body edits. Exact tool-result assertions verify stored Markdown after cancellation and approval, rather than relying on the assistant's success claims.

## 0.2.0-alpha.421

### Patch Changes

- [#379](https://github.com/rizom-ai/brains/pull/379) [`84a2aac`](https://github.com/rizom-ai/brains/commit/84a2aaccbd73ac2e3d40f500374ad92fc401dcf6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A failed notification now says why, without any message content. The email transport reports Resend's error name (`resend_validation_error`) or HTTP status (`resend_http_500`) instead of a generic failure, notifications passes that code on (`NOTIFICATION_FAILURES` and `notificationFailureCode` in `@brains/contracts`), and contact keeps the latest attempt's code with a failed alert and counts failed alerts by code in its operational health (`failures`). A missing recipient or transport reads `recipient-missing` or `transport-missing`.

- [#378](https://github.com/rizom-ai/brains/pull/378) [`b65b207`](https://github.com/rizom-ai/brains/commit/b65b207deb99878407cf5b1661eecc3450dca52f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The public Ask page loads its own guest bundle (`/ask/assets/ask.js` and `ask.css`, about 1.9 MB) instead of the signed-in chat app (`app.js`, about 15 MB), which it mounted only to render the guest conversation. The app bundle stays served for sites that still load it.

## 0.2.0-alpha.420

### Patch Changes

- [#374](https://github.com/rizom-ai/brains/pull/374) [`b6a1e11`](https://github.com/rizom-ai/brains/commit/b6a1e114fc21cbf00e915c07a9d08c7a3356af02) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The professional homepage atlas starts its copy on the header's content edge at every width: the centred layout column on wide screens (it sat 48px from the window edge while the header logo moved inward), and the header's 1.5rem / 3rem gutter on phones and tablets, with the map legend on the same edge. The map keeps the rest of the width, and a map-less atlas keeps its measure.

- [#373](https://github.com/rizom-ai/brains/pull/373) [`13b492f`](https://github.com/rizom-ai/brains/commit/13b492f449757eaa6e449d280060d5a44854b4b4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Territory names on the professional homepage atlas carry a solid halo in the page colour, so contour lines part around them and dense rings no longer run through the letters.

- [#373](https://github.com/rizom-ai/brains/pull/373) [`d6285e2`](https://github.com/rizom-ai/brains/commit/d6285e2583af61652d37242ab025f624450c7cb0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact form opens in the site's own theme when a link names none, instead of always opening dark. Contact reads the theme from the site's metadata at startup and follows changes to it; a `?theme=` on the link still wins.

- [#373](https://github.com/rizom-ai/brains/pull/373) [`5a70a6f`](https://github.com/rizom-ai/brains/commit/5a70a6f918644186ee01cfbffe7c23b64c97c479) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A successful pre-deploy backup now shows the runtime's own notices, such as the degraded checks it backed up anyway, as workflow warnings. Before, the remote output of a successful capture was discarded. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

- [#375](https://github.com/rizom-ai/brains/pull/375) [`ce39ab4`](https://github.com/rizom-ai/brains/commit/ce39ab4156e7d91cf5d472bde174095c947ec2f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The professional homepage now offers the chat box in a preview build while the owner has managed guest chat switched on. The box rule required guest chat to be open to the public even for a preview build, so preview-only guest chat never showed it.

- [#373](https://github.com/rizom-ai/brains/pull/373) [`b84a4c3`](https://github.com/rizom-ai/brains/commit/b84a4c380f2681f53544422daf2dcd575c51b701) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Published sites paint the page colour on the document itself, so scrolling past the footer on a phone never shows a white band in dark mode. The rule lives in the site build's own base stylesheet; Studio and rendered media pages are unchanged.

## 0.2.0-alpha.419

### Patch Changes

- [#372](https://github.com/rizom-ai/brains/pull/372) [`b3a8c6e`](https://github.com/rizom-ai/brains/commit/b3a8c6e5f46691550e2e85be278208cb21fc1087) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A contact request whose email alert failed now keeps contact's operational health degraded only until the owner marks the request Done in the Studio Inbox, instead of for the request's whole retention with no way to clear it. Health details gain `failedUnhandled` beside the existing `failed` count.

- [#372](https://github.com/rizom-ai/brains/pull/372) [`e3d947f`](https://github.com/rizom-ai/brains/commit/e3d947fcb7aaa67b9ff6a8478e975ef32f816c66) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The pre-deploy backup no longer refuses a runtime whose plugins report degraded health. It still requires a ready runtime with an idle job queue, names the degraded checks in the deploy log and backs the runtime up, because a deploy is often the fix for what a plugin reports. A refusal now states its reason (runtime not ready, job queue not idle) instead of exiting silently. Regenerate `deploy/scripts/create-predeploy-backup.ts` in existing deployments to adopt it.

## 0.2.0-alpha.418

### Patch Changes

- [#371](https://github.com/rizom-ai/brains/pull/371) [`2884fca`](https://github.com/rizom-ai/brains/commit/2884fca8d6d7c9144626e677e7a506975162cf66) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Studio now has an admin-only **Guest chat** workspace wherever guest chat keeps a usage record. It shows what the public endpoint did — questions, measured cost, unknown-cost and unresolved counts for today and this month, a meter of questions and reserved cost against the allowance (measured cost never returns allowance), recording health and retention, recent questions, refusals by reason with their detailed and counted coverage, and the most active visitors within the retained window — with the switch beside the numbers. Opening guest chat asks for a prepared confirmation that states what the allowance still permits; closing it is one step and stops admissions at once. A recorded question can be saved as a note through its own confirmed action: web-chat sends it to the note plugin over the new `note:capture` message (`@brains/contracts`), and the note plugin keeps such notes restricted to the owner.

## 0.2.0-alpha.417

### Patch Changes

- [#369](https://github.com/rizom-ai/brains/pull/369) [`34b0419`](https://github.com/rizom-ai/brains/commit/34b04190acdc2575fa6bbbffd1ad985facb848f7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The owner's guest usage record now keeps refused questions. An admission denial is recorded with its reason and the visitor's salted digest; the guest send route's own refusals (forbidden origin, wrong method or media type, invalid, oversized, unknown conversation, closed access) are recorded by category without their body or a visitor; and a full or unwritable record records its refusals too. Detailed denials have their own allowance, the guest policy's new required `usageRecord.maxDenialRecords` (presets: 1,000), so denial traffic never takes the places admitted questions need. Beyond it, denials become daily counts by reason, held in memory and written by the guest maintenance tick, so a flood of refused requests writes at most once a minute; counts that could not be written wait for the next tick.

- [#370](https://github.com/rizom-ai/brains/pull/370) [`35c4939`](https://github.com/rizom-ai/brains/commit/35c49397982afd1b8cf81fcf9c9f2cea345e71f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The owner's guest usage record now keeps to its own retention and reports its health. The guest maintenance tick removes records, denials and daily denial counts past the record's retention (a day's counts once the whole day is past it), without touching admission accounting or unresolved reservations, and deleting a conversation leaves its record in place, as the visitor notice says. Kept question text has a total bound, the guest policy's new required `usageRecord.maxStoredBytes` (presets: 4,000,000): a request whose largest possible question could exceed it is refused like one arriving at a full record. Operators see the record's bounded health as `guest-usage-record` — degraded while it is full and refusing questions, unhealthy while its writes fail — with counts only, never question text or storage errors.

## 0.2.0-alpha.416

### Patch Changes

- [#368](https://github.com/rizom-ai/brains/pull/368) [`6916f21`](https://github.com/rizom-ai/brains/commit/6916f216a2fd84ad0b408af03077ef46dff2a3a9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat now tells visitors, with the composer, that their questions are kept for the site's owner, for how long, and that deleting the conversation does not delete them, and records a question's text in the owner's usage record only when the visitor was shown that notice. The notice is composed from the guest policy's `usageRecord` retention and returned by the guest session with a revision; the standalone Ask page and the shared Ask box show it as a visible line that describes the question field, and each question carries the revision it was shown. Question text is kept within the policy's new required `usageRecord.questionBytes`, cut on a character boundary and marked when cut; the presets keep 16,000 bytes.

## 0.2.0-alpha.415

### Patch Changes

- [#367](https://github.com/rizom-ai/brains/pull/367) [`7957c18`](https://github.com/rizom-ai/brains/commit/7957c18f85f4e481123c50324462b3895eb956c6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat turns now settle their actual cost. The guest turn budget records the usage the provider reported for every model call (input, cached, cache-write and output tokens, reasoning included) and every query embedding, and the OpenAI guest profile prices it at a pinned revision of the published gpt-5.6-luna and text-embedding-3-small rates, charging requests over 272K input tokens at the long-context rates throughout. The settlement travels on the agent response as `guestSettlement` and is kept in the owner's usage record with the turn's outcome. A turn whose usage is missing, a long-context request with cached input (whose rate is not published), or an accounting without pricing is recorded as unknown cost, never as zero; quotes are never recorded as cost.

## 0.2.0-alpha.414

### Patch Changes

- [#366](https://github.com/rizom-ai/brains/pull/366) [`53f028a`](https://github.com/rizom-ai/brains/commit/53f028a7d1ebe2a038c6a2ebed8c264d24b4656a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Guest chat now keeps an owner's record of what its public endpoint did. Each guest request takes a place in the record before admission is asked, so a full or unwritable record refuses the request (the existing `unavailable` response) instead of running work nobody can see, and spends no allowance. An admitted request is recorded as unresolved before any generation and records its outcome once; work that stops without one stays visibly unresolved. The record holds no credential, conversation locator or reply, and names a visitor only by a digest salted per deployment. Guest policies now carry a required `usageRecord` section with finite `maxRecords` and `retentionSeconds`; the built-in presets set both.

## 0.2.0-alpha.413

### Patch Changes

- [#365](https://github.com/rizom-ai/brains/pull/365) [`210ef3c`](https://github.com/rizom-ai/brains/commit/210ef3c55d778720bf113120d25502fd1cf62da5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On touch screens the homepage topics now get the tap size and spacing meant for them: the touch styles came before the resting styles they override, so at equal specificity the resting padding and gap won and the choices sat 37px tall and nearly touching. They are now 44px targets with room between them.

## 0.2.0-alpha.412

### Patch Changes

- [#364](https://github.com/rizom-ai/brains/pull/364) [`e811d5d`](https://github.com/rizom-ai/brains/commit/e811d5d2e145c325c3e1d91fe93412b7c5417c7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The professional homepage's topics now carry into the contact form: each topic links to the form with the topic, and the form starts the visitor's message with it (bounded and escaped), so the thread they picked is not lost on the way. Links to the form also carry the visitor's current light or dark theme, which the script-free form cannot read itself, and follow a change. On touch screens, where no hover reveals them, the topics rest as the choices they are.

- [#364](https://github.com/rizom-ai/brains/pull/364) [`e324acb`](https://github.com/rizom-ai/brains/commit/e324acb5cbdae3d12aa850b6795b6fceba18aaa9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Atlas territory names now move in proportion to the map: a desktop map finds every name a place near its territory, while a phone map, too small for all of them, keeps the largest territories named at full size and never lets a name wander off to another part of the map. A name the map cannot fit keeps its place empty, so a smaller territory's name never stands in for it, and each mark's card now names its territory, so every territory stays one tap away. On touch screens the open card's title is underlined, since the card is the way in.

- [#364](https://github.com/rizom-ai/brains/pull/364) [`d248e16`](https://github.com/rizom-ai/brains/commit/d248e16eca3f5a21fb2103e92e7afbda9ddf3466) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The contact form now speaks to the visitor. It names who the note goes to from the Brain's profile ("Write to Yeehaa"), says in plain words that the note is private, never published and never part of what the site knows, and states on the form how long a note is kept, that deletion can run late and that backups may keep earlier copies. The confirmation says the note is saved without promising the owner's alert arrived. Labels, the button ("Send note") and errors use sentence case and plain wording instead of the console's uppercase mono chrome, and inputs and the button have rounded corners; the page still loads no external fonts, assets or scripts.

## 0.2.0-alpha.411

### Patch Changes

- [#362](https://github.com/rizom-ai/brains/pull/362) [`ba403f4`](https://github.com/rizom-ai/brains/commit/ba403f4423a71cd7a4969b49c624d7d47c53dc69) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The atlas never shows a chat box that cannot answer. Web Chat now records the Ask box as available publicly only for a configured guest policy, and on preview for managed guest chat only while the owner has it switched on; it rewrites the record on every start and activation change. The shared box boot marks its host `data-ask-ready` once the controls are live, and the atlas keeps the box out of sight until then. On phones, the atlas text flows with the page with the box docked, instead of scrolling inside a clipped column.

## 0.2.0-alpha.410

### Patch Changes

- [#361](https://github.com/rizom-ai/brains/pull/361) [`7ac481d`](https://github.com/rizom-ai/brains/commit/7ac481d869b35bd914a49c82da88124d70ed89a0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The atlas homepage docks the guest chat box on deployments that run a separate worker. Web Chat now records in shared runtime state whether it serves the shared Ask box boot (and on preview), and site builds read that record instead of Web Chat's routes, which a worker does not have. Without the record, or with guest chat off, the homepage keeps only the contact door.

- [#360](https://github.com/rizom-ai/brains/pull/360) [`fde11f4`](https://github.com/rizom-ai/brains/commit/fde11f4b9c2bc169e9738dcef5c05acdbe0a3666) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On phones the atlas text now starts where the map's content ends: the build records how far down marks and names reach, and the legend and the opening move up over the fading outer rings instead of leaving an empty strip. Long territory names wrap to two short lines on phones, so more of them fit, and names stay above that line.

## 0.2.0-alpha.409

### Patch Changes

- [#358](https://github.com/rizom-ai/brains/pull/358) [`a83fa6f`](https://github.com/rizom-ai/brains/commit/a83fa6f699695f7011db996b98d93c661e429c41) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Atlas territory names no longer collide on real maps. The build keeps each name inside the map's edges, and the atlas script re-places names by their rendered size, largest territory first: each takes the nearest free spot off marks and apart from other names, or is hidden when none is free. On phones the first screen now holds the map and the headline together, with a compact legend on the map's lower fade and a quieter byline.

## 0.2.0-alpha.408

### Patch Changes

- [#357](https://github.com/rizom-ai/brains/pull/357) [`e44477c`](https://github.com/rizom-ai/brains/commit/e44477c763351b94692a98c1d13c554cc02325d9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Contact intake and the homepage opening work when a brain runs a separate worker process. The worker now builds contact's intake and declares its routes, so site builds there see the form, and it can run contact's daily maintenance, whose freshness is shared through runtime state; before, the check failed as unknown in the worker and intake closed as overdue after 26 hours. The worker never serves or gates the form. The homepage opening no longer requires an advertised contact endpoint, which only the web process registers, so preview and production builds in the worker render it.

## 0.2.0-alpha.407

### Patch Changes

- [#356](https://github.com/rizom-ai/brains/pull/356) [`249fcec`](https://github.com/rizom-ai/brains/commit/249fcec187ca4c3a837c49bba554e0d8f7311c23) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Contact intake works behind a TLS-terminating proxy and on the preview host. With `http.trustForwardedProto: true`, a request forwarded as plain HTTP by a loopback or private-network proxy (such as Kamal's) counts as HTTPS when the proxy reports `X-Forwarded-Proto: https`; the header is ignored from public peers, and visitor identity stays the socket peer. With `preview: true`, the form also serves the deployment's preview origin, and a preview build's homepage opening links its contact door there.

## 0.2.0-alpha.406

### Minor Changes

- [#355](https://github.com/rizom-ai/brains/pull/355) [`9204df2`](https://github.com/rizom-ai/brains/commit/9204df219fee7f726a38ba60281f780373110403) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The professional homepage atlas docks the public chat when guest chat is enabled: the composer sits in the opening, topics fill its draft instead of opening the contact form, and a finished answer lights the sources it drew on and turns the map towards them, zooming only as far as keeps each in view. On desktop, dotted leads run from each source the answer lists to its mark. Without guest chat, the topics stay links to the contact form.

  Web Chat now serves the shared Ask box boot at `/ask/assets/box.js`, only while guest assets are enabled. It enhances every host that renders the `@brains/contracts` ask-box markup, never sends on load or focus, and keeps the draft with an unavailable notice when the box cannot load. The mounted box reports each answer's sources to its host as an `ask:sources` event, and each source it lists carries `data-ask-source` with the same `entityType:entityId` key. Hosts that set `data-ask-styled` get Web Chat's shared box presentation, themed with `--ask-*` tokens that default to the site theme; the dashboard's Ask panel now uses it.

- [#355](https://github.com/rizom-ai/brains/pull/355) [`40c3e77`](https://github.com/rizom-ai/brains/commit/40c3e77ce66a3dadabb342ca6e2bf8ce1e3f7777) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Professional sites that opt into the authored homepage opening now render it as an atlas: everything published — essays, talks and projects — placed by topic on server-rendered topographic terrain from the knowledge map, with the authored opening and the contact door over it. Every word on the page is authored: Ask content gains optional `topicsHeading`, `contactLabel`, `contactNote`, `attribution` and `mapCaption`, and copy nobody wrote is left out. Drafts and private entities never appear; without embeddings the opening and door render on their own. The page works without JavaScript; a small script ships only with the atlas to let the terrain drift slowly (still under reduced motion and off screen) and to open a mark's title on the first tap on touch screens.

### Patch Changes

- [#355](https://github.com/rizom-ai/brains/pull/355) [`56d0c9e`](https://github.com/rizom-ai/brains/commit/56d0c9e48bcb8226bd88709a0da2041862275cbc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the no-JavaScript contact form rejecting legitimate submissions: its pages sent `Referrer-Policy: no-referrer`, so browsers posted the form with `Origin: null` and the strict origin check refused it. The pages now use `same-origin`, which keeps referrers from leaving the site while identifying same-origin posts. The retention notice also reads "1 day" instead of "1 days".

- [#355](https://github.com/rizom-ai/brains/pull/355) [`262ae00`](https://github.com/rizom-ai/brains/commit/262ae00e458c936d25ef941d5a7bdbf2f5295188) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stop warning on every site build that static pages have "no formatter but saved content was requested". Site builds offer saved content to every section; templates without a formatter now skip it quietly.

## 0.2.0-alpha.405

### Patch Changes

- [#353](https://github.com/rizom-ai/brains/pull/353) [`eef433e`](https://github.com/rizom-ai/brains/commit/eef433e436770aca170136cb5b2e79b304ae2c55) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Apply bounded asynchronous SQLite lock retries to queue claims, progress, heartbeats and terminal writes, including contention with enqueue transactions through the same client. Preserve attempt/session fencing and existing job retry policy; retry rejected database statements rather than handlers, and propagate non-lock errors or an exhausted write budget.

## 0.2.0-alpha.404

### Patch Changes

- [#302](https://github.com/rizom-ai/brains/pull/302) [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Build the browser-safe Chat export separately from server library chunks. Server subpaths still share their runtime, while browser consumers no longer inherit Node-only imports through shared chunks. Keep frontmatter-only contract parsing independent of Markdown AST initialization, so the export also loads in headless runtimes without a DOM. Verify the exact packed export with the existing browser-build and headless canary.

- [#302](https://github.com/rizom-ai/brains/pull/302) [`18f2586`](https://github.com/rizom-ai/brains/commit/18f2586ba20a15400402d34d4289d6035c6f9e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A registered entity type can now carry its own `actionPolicy` floor, so an admin-only type stays admin-only in a brain assembled without the bundle carrying its rule. Each action preserves the stricter of the type's minimum and the wildcard policy, including `never`; an explicit per-type entry still overrides the result. Primary buttons keep a visible hover cue when motion is reduced. System forms omit empty field sections, including the Groupings reader's empty Access section.

  Add admin-managed grouping vocabularies in Studio's System → Structure area. Admins can close a grouping to an exact list of values and choose single or multiple membership without restarting. Trusted editors choose from dropdowns or checkboxes; open groupings keep literal input. The vocabulary is always shared so the editors it constrains can read it. Create/update persistence enforces closed lists across Studio, tools, MCP and imports.

  **Derived projection upserts are now validated.** They previously wrote without owner validation or persist validators; they now reconstruct the adapter's fields, project membership from the full source, and run both inside the admitted rule transaction. A rule can no longer write an entity its own type would reject, and supplied metadata cannot invent membership the source does not carry. A refusal rolls back the entire rule result, including export intents and ownership claims, and completed rule reports stay idempotent. Queued directory imports and cleanup retain their durable batch identity through the active-service facade rather than attempting to open unrelated nested batches. Policy-refused imports fail without quarantining valid source. Existing out-of-list values stay visible and marked, never rewritten. Persist validators compose with owner constraints instead of replacing them. Validation field issues survive separate runtime/plugin module copies. Primary buttons retain their contrast-tested colors on hover, and membership warnings stay visible on phones.

  Add configurable, visibility-scoped virtual collections across entity types, with source-authoritative frontmatter membership, startup reprojection, and Studio browsing and editor return navigation. Multiple grouping fields and multiple values per field are supported without copying entities or changing file placement.

  Notes use the normal frontmatter/Properties editor while their type participates in any registered grouping, including Notes with no membership. Notes without a grouping retain whole-document Markdown editing. Removing configuration preserves authored fields. Grouping inputs preserve literal commas and whitespace with explicit Enter/Add submission, mark spaces a reader could not otherwise see, and offer the values that already exist so exact matching does not fragment one group into several. Ordinary tag inputs and stored memberships are unchanged.

  **Behaviour change for every frontmatter entity type:** ordinary frontmatter-form saves and entity exports now preserve existing unclaimed, non-policy frontmatter keys instead of dropping them, including inactive grouping fields. Preservation does not authorize arbitrary new form fields, and explicit full-source replacement remains authoritative. Field-update tools author registered extension fields in Markdown and show their actual previous source values in confirmation previews.

  Each registered field is validated against its own schema entry, so frontmatter the entity owner rejects elsewhere in the document no longer removes an entity from its collections. The bounded startup pass runs on each serving start, including after register-only writes with grouping disabled or changed field constraints. It commits metadata updates in bounded 200-row pages instead of one transaction per entity, retaining per-row source/revision checks, bounded conflict retries, and no-resurrection guarantees. Reusable owner fields are compared conservatively without dropping runtime checks. Failed suggestion refetches discard previously readable values, and the empty-value display marker cannot collide with a literal authored name.

## 0.2.0-alpha.403

### Patch Changes

- [#352](https://github.com/rizom-ai/brains/pull/352) [`d991409`](https://github.com/rizom-ai/brains/commit/d9914097d9c7a915e310b1d02062fc14472a4318) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix directory imports and orphan cleanup failing with “Projection batch cannot join active batch” when executed as children of a queued sync. Carry the durable root batch identity through the inner DirectorySync operations instead of generating a conflicting callback batch ID. Keep coordinator identity fencing and standalone callback batches unchanged.

## 0.2.0-alpha.402

### Minor Changes

- [#349](https://github.com/rizom-ai/brains/pull/349) [`f601b75`](https://github.com/rizom-ai/brains/commit/f601b7596f788dc23f6dc761893a0faa925d97f9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add Resend Contacts, Segments, and Broadcasts as a selectable newsletter delivery provider, move Buttondown onto the same provider-neutral publishing and subscriber seam, and render one shared HTML email body through both providers.

  Newsletter configuration now uses a discriminated `provider` block. Provider-less configurations retain newsletter entities and generation without registering external publishing, subscriber tools, routes, or signup UI. Public signup routes now target a subscribe-only route tool instead of exposing the administrative subscriber action surface.

## 0.2.0-alpha.401

### Minor Changes

- [#351](https://github.com/rizom-ai/brains/pull/351) [`8458106`](https://github.com/rizom-ai/brains/commit/845810658c7a7424f366e2553cd5289c100b2b82) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a default-off contact capability for explicitly configured brains. Contact requests are stored as restricted, non-indexed Markdown records behind bounded public form admission, recovered through durable notification delivery, exposed only in the authenticated Inbox, and removed by bounded retention maintenance. Professional sites can opt into an authored contact-first homepage opening when the matching public form is available.

### Patch Changes

- [#350](https://github.com/rizom-ai/brains/pull/350) [`4692154`](https://github.com/rizom-ai/brains/commit/46921546f52da55ec039ea222ccb7ff1ebb0057f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fail closed when a guest request crosses its elapsed-time deadline even if the event-loop timer has not run yet or the host resumes after sleep. Invalid or regressing clock readings now cancel guest execution without exposing backend details.

## 0.2.0-alpha.400

## 0.2.0-alpha.399

## 0.2.0-alpha.398

## 0.2.0-alpha.397

## 0.2.0-alpha.396

### Patch Changes

- [#285](https://github.com/rizom-ai/brains/pull/285) [`6fa0d8e`](https://github.com/rizom-ai/brains/commit/6fa0d8edbfc3f3e3363e7ed7ba5c101eba57587c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Compose operator-generated brain configuration as an object and serialize once. Carry per-user canonical plugin configuration through reconciliation, using the runtime's shared merge implementation with explicit preservation of null deletion markers until runtime resolution. Plugin schemas remain authoritative; no dashboard-specific operator switch is introduced.

## 0.2.0-alpha.395

### Patch Changes

- [#304](https://github.com/rizom-ai/brains/pull/304) [`18aec18`](https://github.com/rizom-ai/brains/commit/18aec1819582a18a5e4c7b5bb19393186e5a0d11) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Use manifest-selected, content-hashed Studio JavaScript and CSS entry URLs so browser caching cannot mask new releases. Keep authenticated shells uncached, serve immutable public assets only from the validated manifest, and offer explicit draft-loss confirmation rather than automatically reloading when an Account or Chat chunk cannot load.

## 0.2.0-alpha.394

### Patch Changes

- [#274](https://github.com/rizom-ai/brains/pull/274) [`46d8477`](https://github.com/rizom-ai/brains/commit/46d847799d564a8b71302b0cb4faaa70b95632fc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate Account into accessible Profile, Sign-in & sessions, Linked identities, and capability-driven Personal settings sections. Preserve unsaved values while switching sections, clarify that settings belong to the current account on this brain, and link administrators to separate access management.

  Preserve the account client binding when starting Add passkey so the existing authenticated WebAuthn registration ceremony can run.

  Use consistent linked-identity terminology in Administration and label its existing audit tab Access activity. Preserve access checks, account-recovery controls, passkey protection, System navigation, and existing mutation contracts; do not expose proposed app-grant or shared-integration management features.

## 0.2.0-alpha.393

## 0.2.0-alpha.392

## 0.2.0-alpha.391

### Patch Changes

- [#270](https://github.com/rizom-ai/brains/pull/270) [`1a0278b`](https://github.com/rizom-ai/brains/commit/1a0278b4f49143968abb0e2b3c61fc701bb6265d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the public Chat browser contract free of server-only markdown parsing dependencies by separating the authored Ask schema from its markdown loader.

## 0.2.0-alpha.390

### Patch Changes

- [#269](https://github.com/rizom-ai/brains/pull/269) [`54d112a`](https://github.com/rizom-ai/brains/commit/54d112a5335806940e1a8fba23c85e6f929fc3fa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an optional public dashboard Ask tab using the existing guest runtime and a dedicated authored Ask content entity. Share safe welcome content and topics across guest presentations without changing permissions, budgets or activation.

## 0.2.0-alpha.389

### Patch Changes

- [#268](https://github.com/rizom-ai/brains/pull/268) [`5b10272`](https://github.com/rizom-ai/brains/commit/5b10272c4f9108b1d2c8404190724c79427d70df) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Start each claimed job under worker supervision before requesting the next claim. A later dequeue error or stall can no longer strand an earlier durable processing attempt without its handler or lease heartbeat. Preserve attempt fencing, concurrency limits, retry policy, and stop/drain behavior.

## 0.2.0-alpha.388

## 0.2.0-alpha.387

### Patch Changes

- [#266](https://github.com/rizom-ai/brains/pull/266) [`ceebad4`](https://github.com/rizom-ai/brains/commit/ceebad44bc43dc5672453681a70d40bb0e22149d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Cap first-line note title fallbacks at 80 characters including an ellipsis, preferring word boundaries and avoiding split Unicode surrogate pairs. Preserve authored titles, H1 headings, meaningful stored metadata titles, and exact note content. Stored Untitled placeholders use the same capped adapter projection without read-side writes.

## 0.2.0-alpha.386

### Patch Changes

- [#265](https://github.com/rizom-ai/brains/pull/265) [`217ad1b`](https://github.com/rizom-ai/brains/commit/217ad1b24c96f6eee715281ec9455da1ba50a065) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the console climate toggle when Studio mounts or remounts its React chrome after document readiness. Keep theme tokens, accessible labels, and the shared preference synchronized.

  Restore note title fallbacks to the first nonblank body line when no frontmatter title or body H1 exists. Studio requests adapter metadata projections for list and detail labels, so stored Untitled placeholders also display useful titles without a database backfill or read-side writes. Preserve authored titles and source content.

## 0.2.0-alpha.385

### Patch Changes

- [#264](https://github.com/rizom-ai/brains/pull/264) [`b290b28`](https://github.com/rizom-ai/brains/commit/b290b2832c5246e7294bc326c4b08f416e28a28b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Complete Studio's presentation follow-through: widen Properties without clipping native date/time values or upload guidance; neutralize disabled primary buttons; add distinct collapsed navigation marks; give grouped site links shared outlined controls; place published totals in the page head; use clear protection language and consistent connected-channel counts in People; share collection search, filters, ranges, and pagination while preserving separate query contracts; and retain exact timestamps with truthful relative/absolute presentation. Filter panels fit their containers and dismiss safely with the keyboard. Chat detail guidance uses accessible text colors. Permissions, source content, draft safety, and configured typography remain unchanged.

  Preserve agent-reported failures through Web Chat's stream protocol so their error messages cannot disappear during Studio's history handoff. Explicit failure metadata produces sanitized stream errors instead of successful completion, while retry review and approval handling preserve no-replay guarantees.

## 0.2.0-alpha.384

### Patch Changes

- [#263](https://github.com/rizom-ai/brains/pull/263) [`3ec2b73`](https://github.com/rizom-ai/brains/commit/3ec2b73902389be86ff5e1fe358841ce05504a90) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Put every single destination above the toggles in phone Browse. Overview, Chat and Admin share one block at the top, separated by a rule from the Library, Work and System groups below. A lone destination placed between two group headers reads as the tail of the group above it whichever slot it holds, so position alone cannot carry that distinction.

## 0.2.0-alpha.383

### Patch Changes

- [#262](https://github.com/rizom-ai/brains/pull/262) [`6376bb3`](https://github.com/rizom-ai/brains/commit/6376bb31e305c9591e0f499035013088231823fe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Apply the public Ask design with editable suggestions, a scrollable transcript and a compact conversation menu. Let admitted public-page handlers use the installed site's generated presentation, retaining a headerless fallback when no site page exists. Keep provider and retention information in the existing Privacy and limits disclosure, and preserve guest admission, ownership controls and the embedded Brain-page box.

## 0.2.0-alpha.382

### Patch Changes

- [#260](https://github.com/rizom-ai/brains/pull/260) [`3fde4a0`](https://github.com/rizom-ai/brains/commit/3fde4a0421c787fe7c58fc7902bfc81ab7f85a04) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the rail's Overview/Chat/Library/Work/Admin/System order in phone Browse. Admin is area 04 and now stays between Work and System instead of being hoisted into the top block, so the phone and the desktop rail agree on where a destination lives. A direct destination is marked by its treatment rather than its position: group children indent under their header while a direct destination sits flush and rule-separated, so Admin cannot read as the last row of the group above it.

- [#260](https://github.com/rizom-ai/brains/pull/260) [`28793f1`](https://github.com/rizom-ai/brains/commit/28793f1407de682c65503b149d04bdd0c0a09a86) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Brain whose instance directory is too deep for a unix socket address can start again. The Git broker socket normally lives in the instance's `.brain-runtime`; when that path exceeds the kernel's limit, the socket now lives in the OS temp dir under a name derived from the instance, so it stays one socket per instance and never inside a checkout. Before, such a Brain refused to boot with "Git broker socket path is too long for a unix socket".

## 0.2.0-alpha.381

### Patch Changes

- [#259](https://github.com/rizom-ai/brains/pull/259) [`d3ca552`](https://github.com/rizom-ai/brains/commit/d3ca552547af0c87f9ce6ad80997395b9dafc868) Thanks [@yeehaa123](https://github.com/yeehaa123)! - A Brain whose instance directory is too deep for a unix socket address can start again. The Git broker socket normally lives in the instance's `.brain-runtime`; when that path exceeds the kernel's limit, the socket now lives in the OS temp dir under a name derived from the instance, so it stays one socket per instance and never inside a checkout. Before, such a Brain refused to boot with "Git broker socket path is too long for a unix socket".

- [#256](https://github.com/rizom-ai/brains/pull/256) [`fbc1b6e`](https://github.com/rizom-ai/brains/commit/fbc1b6e54607e72c91bd31b7fb385e6a627293b9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align System editors with the reviewed form and document presentation: schema-derived field groups, responsive grids, explicit Story and Guidance sections, contextual collections, and readable permission-aware profiles. Preserve nested draft values and supported Markdown bodies through validation and Save. Existing read-only complex lists display structured content rather than disabled JSON. Keep empty documents' Properties visible, distinguish relationship states from publication, and make Markdown source headings and URLs readable in both climates.

## 0.2.0-alpha.380

### Patch Changes

- [#257](https://github.com/rizom-ai/brains/pull/257) [`13ed6d3`](https://github.com/rizom-ai/brains/commit/13ed6d32d46175250464243036d7615cb3f4df9e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `brain tool` and `brain <command>` in the monorepo runner now boot register-only, as the bundled runtime already did. A full boot started a job worker on the queue's stable slot, which superseded a running app's worker session; that app then stopped claiming jobs until it was restarted. A one-shot CLI process owns no runtime work: it registers plugins, invokes the tool, and exits, leaving queued jobs to the running app.

- [#254](https://github.com/rizom-ai/brains/pull/254) [`9fbd8ad`](https://github.com/rizom-ai/brains/commit/9fbd8ad73d1d2f5fca58a4dcc73b92ad6daa97ee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rebuild the phone Browse sheet around its hierarchy. Overview, Chat and Admin gather into one block above the groups instead of sitting between them, group headers become section-heading rows with the chevron leading rather than muted captions with a `+` at the far edge, and groups rest open so the sheet fills with destinations. A filter over every destination replaces the display line that named the sheet, the way out becomes a quiet round control, and a count that needs the operator is set in the accent while an item tally stays quiet. A folded group still names the destination you are in.

## 0.2.0-alpha.379

### Patch Changes

- [#252](https://github.com/rizom-ai/brains/pull/252) [`6ff0d0b`](https://github.com/rizom-ai/brains/commit/6ff0d0b18388509dc907519d46dd26ca06e0256e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move multi-target content generation out of the site plugin and into the shell, so sites, books, courses, and other sectioned compositions share one schema-first pipeline. `shell/content-service` now validates structured destinations, checks template capability and existing output, applies force and dry-run semantics, and enqueues admitted work. Generated entities receive domain-owned metadata instead of mandatory route and section fields, and a generation-only template with no React layout can generate and persist non-web content.

  Destinations use structured `idPath` segments with a shared entity-path codec that serializes to the stored entity ID only at the persistence boundary, so callers never concatenate separators. `plugins/site-content` becomes a site adapter that keeps route discovery and filtering while delegating planning, admission, and persistence.

  Entity-service gains atomic absent/revision preconditions, so a stale or retried job conflicts instead of overwriting a later edit; no table or migration is added. Durable jobs carry the trusted caller, resolved account, and an admission-time permission ceiling; authority is resolved when the job starts and again at the entity write boundary, where revocation blocks persistence. Scoped retrieval fixes knowledge and identity reads to the authorized output visibility, so public output uses public retrieval even for an admin caller.

  Admitted children share one root job ID, which is the returned batch ID, so the queue's existing durable root index recovers them after a restart. Generation jobs run at most once: they are enqueued without retries and never fail after their commit, so an interrupted worker leaves a failed job to re-run rather than regenerating or resurrecting output. The job queue itself is unchanged.

  External authors reach the capability declaratively through `@rizom/brain/services`: generation definitions on service templates, `content.target()` handles bound to public entity definitions with inferred metadata, `content.generate()` for heterogeneous targets, and `contentGenerationResultSchema` for tool output. Completion is observed by reading the destination entity through existing typed readers.

  The brain's own command line now has one identity, `service:brain-cli`, shared by the bundled runtime and the monorepo runner, and every brain grants it admin by permission rule at the app layer. Admission takes the lower of that rule and the level the CLI asserts, so `--permission` still lowers a call, and a job admitted from the CLI re-resolves the same authority at its write. Before this the monorepo runner asserted no level at all, and no brain granted the CLI anything, so any tool that enforces entity-action policy refused it.

## 0.2.0-alpha.378

### Patch Changes

- [#251](https://github.com/rizom-ai/brains/pull/251) [`053304f`](https://github.com/rizom-ai/brains/commit/053304fba16abb9ab7db2e6d76dcd9889d2d157b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add default-off, admin-authorized guest access on the deployment's preview origin, using shared execution bounds and durable lifetime accounting. Repeated activation, cleanup and restarts cannot replenish the two-message/$4 total allowance.

  Serve explicitly declared guest routes and their presentation assets on preview without granting admission or exposing other APIs. Keep management on the authenticated primary origin and deny primary-host guest execution. Preserve owned history and deletion after allowance exhaustion.

## 0.2.0-alpha.377

## 0.2.0-alpha.376

## 0.2.0-alpha.375

## 0.2.0-alpha.374

### Patch Changes

- [#245](https://github.com/rizom-ai/brains/pull/245) [`1469e09`](https://github.com/rizom-ai/brains/commit/1469e09de8c3f63fe91b5c534bd3b86e19e427fe) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Empty the Chat composer when the message enters the transcript rather than when the server answers, and restore the draft if the send is refused. Give the library collection and the Chat session index one search field: live, debounced, with its own glyph and clear control instead of a label line and a submit button. Filters move into a panel that does not push the collection down, a filtered collection says how many entries matched, and the session index drops its duplicate labels and its always-present pager.

## 0.2.0-alpha.373

## 0.2.0-alpha.372

## 0.2.0-alpha.371

### Patch Changes

- [#242](https://github.com/rizom-ai/brains/pull/242) [`b00ff46`](https://github.com/rizom-ai/brains/commit/b00ff46c99f42f5bafbec870db28cd1d4624cfc1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Clarify stopped, disconnected, and failed Studio Chat responses while retaining partial output and staging retries for review instead of automatically resending. Restore collection page position through URLs and editor navigation, derive readable document labels from Markdown headings without changing stored content, support content-first mobile entry and Save keyboard shortcuts, and retain successful Chat uploads when other files fail with per-file retry and supported-file guidance. Add server-backed conversation search across titles and messages, paginated active/archived session access, and explicit session rename with recoverable failures while preserving conversation ownership boundaries. Add server-side collection search, visibility/status filters, stable created/updated sorting, and filtered counts; preserve the complete query across refresh, paging, and editor return, with distinct feedback for empty filtered results. Associate save validation errors with their fields and reveal/focus invalid Properties on phones without changing drafts. Add explicit image-upload retry/dismiss, filename and completion feedback, and guards against late saves or uploads affecting another record. Improve Markdown with local syntax highlighting, clearer tables, and keyboard-scrollable overflow regions while preserving copied code. Distinguish empty collections, unavailable destinations, expired sessions, and permission/read failures with explicit, draft-preserving recovery guidance. Improve keyboard navigation with a skip-to-content control, correctly linked main/tab landmarks, focusable conversation and preview regions, and clearer focus treatments. Improve muted-text contrast across Studio and its portaled controls, and avoid referencing missing navigation panels or dialog descriptions. Unify primary page-action emphasis while keeping clean Save available with a quieter outline; retain confirmation styling and subordinate row actions. Remove the redundant Sessions trigger beside the desktop rail without losing access when the rail is absent, and size tag inputs to fit their placeholder at desktop and phone font sizes. Move narrow-screen Working set content into a shared dialog without shrinking the conversation, preserving composer drafts and restoring focus after dismissal or resizing. Unify page-heading insets, level-one title scale, divider, and action placement across Studio while retaining pinned Save and independent editor scrolling. Remove conflicting shared-input padding so tag placeholders remain fully visible. Unify Studio secondary titles, section headings, and uppercase labels through shared compiled type roles, including navigation, editor/publication labels, and hosted card/table headings while retaining other renderer hosts' defaults. Remove Overview's duplicate navigation leaf so its content uses the direct-destination layout.

## 0.2.0-alpha.370

### Patch Changes

- [`cd1def4`](https://github.com/rizom-ai/brains/commit/cd1def4434c2fb9d56fbb7dcfad39eeffd8b0c3a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Report guest execution reservations that are still active past their deadline. `GuestAdmission.cleanup()` returns the removed and uncertain counts, and guest maintenance raises the same operator alert for uncertain execution work that it already raises for uncertain credential writes, after committing its pruning pass. The reservation itself is never released: only the verified recovery procedure may do that, so abandoned turns no longer wedge concurrency or budget silently.

## 0.2.0-alpha.369

### Patch Changes

- [`71104c6`](https://github.com/rizom-ai/brains/commit/71104c6a81203861b0d684c62b1e40980bed8777) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add default-off anonymous Ask using the shared Chat runtime, with visitor-owned conversations, atomic admission, bounded public retrieval, source cards and receipt-based history recovery. Reuse the existing hero chat box with retained drafts and explicit recovery controls.

  Account guest query embeddings inside the turn cap without disabling semantic indexing. Enforce trusted loopback transport and ready-index checks for the local-test preset. Production guest admission remains closed; this release does not authorize live spending or include the paused clock changes.

## 0.2.0-alpha.368

### Patch Changes

- Increase Studio collection pages to 25 entries and keep pagination controls above the records. Add reader-aware Chat scrolling with Jump to latest, retryable read errors that preserve drafts, clearer save status with expandable sync diagnostics, and conflict comparison with rescue copying and explicit draft replacement confirmation.

## 0.2.0-alpha.367

### Patch Changes

- [#241](https://github.com/rizom-ai/brains/pull/241) [`5e04477`](https://github.com/rizom-ai/brains/commit/5e04477d22f5d63d0f0e05c935e1ad3cfcf2cfcb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Release Studio entity pagination and refined editor rendering, including independently scrolling editor panes and improved Markdown presentation. Align the affected visual baselines with the reviewed CI captures and updated pagination fixtures.

## 0.2.0-alpha.366

### Patch Changes

- [#240](https://github.com/rizom-ai/brains/pull/240) [`c1662af`](https://github.com/rizom-ai/brains/commit/c1662af0aface6d4f3b976f7eae90ea706da410a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Issue a packaging-only runtime version for a shared immutable image containing the existing Smoke, Docs, and Rizom site/theme package pins. This preserves the Studio implementation from alpha.365 and enables a smoke-first rollout of the same image to Docs and Rizom. No runtime implementation changes are included.

## 0.2.0-alpha.365

### Patch Changes

- [#239](https://github.com/rizom-ai/brains/pull/239) [`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reduce Studio chrome noise: remove repeated access pills, page eyebrows, area explanations, singleton markers, and duplicated workspace totals. Simplify Chat and Account introductory copy. Library rows keep publication state as plain text rather than pills, show sync backlog once instead of repeating routine commit status, and leave internal identifiers in hover details. Preserve permissions, warnings, actions, and explicit navigation collapse behavior.

- [#239](https://github.com/rizom-ai/brains/pull/239) [`4dba750`](https://github.com/rizom-ai/brains/commit/4dba750e83322faa22aa608c32504c115ea15907) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refine Studio workspaces using existing theme fonts and public block contracts. Use provider-owned compositions with shared StyleX cards, columns, record typography, facts, and notices. Add validated record presentation roles and collapsible supporting sections instead of workspace-specific rendering branches. Place Overview activity alongside attention, prioritize publishing failures and sync issues, remove redundant pipeline diagrams, and separate Site preview and production into explicit tabs while retaining permission checks and production confirmation.

  Compose Overview as an attention list and compact activity feed, with technical and system details available on demand. Separate the publishing queue from failures, give Account independent profile and security columns, and place Chat's session list and conversation beneath a consistent workspace heading. Preserve passkey protections, session actions, and browser navigation preferences. On phones, open Chat sessions in a shared dialog with focus restoration rather than a second navigation dock. Match the mockup's authored-message typography, wrapped session titles, bounded workspace measure, and human-readable activity timestamps without introducing typefaces.

  Remove Account's two handwritten stylesheets and its local style injection in favor of compiled StyleX. Group Content sync diagnostics by operation, preserving every recorded message, path, and timestamp; app hosts disclose long warnings on demand. Flatten repository facts without repeated totals or meters, retain commit debounce and exact commit identifiers, and show readable working-tree statuses with their original codes. Explicitly disclose partial changed-file lists and disable Sync now during active runs. Use the production provider for Content sync visual fixtures.

  Begin the shared renderer and Dashboard StyleX migration with reusable fact rows, notices, cards, columns, record copy, and text links. Keep host density independent of schema-declared editorial, attention, activity, and standard roles. Compile the shared runtime entry and static stylesheet before consumption, deliver its CSS through Studio assets and Dashboard's stylesheet, and remove the migrated fact and notice selectors. SSR uses precompiled classes without a DOM or runtime compiler.

  Replace native Chat's handwritten layout sheet with compiled StyleX. Preserve per-session drafts and attachments in mounted Studio memory, guard departures, and retain received text when stopping a stream. Adopt new conversation routes only after acceptance so rejected first messages remain reachable. Keep the composer inside its working room when the Working set disclosure opens. Align Account profile and security records with the shared typography, timestamps, and supporting disclosures.

  Give Site publication a shared featured card, separate current build failures from the published generation, and fold render history and bounded route references beneath it. Pair the current environment's open link with its build control in a shared card footer. Keep preview and production actions distinct, disable duplicate UI requests during active builds, and retain production confirmation and permissions. Disclose Publishing failure diagnostics and retries behind an attention summary; show destinations as descriptions and queue position/schedule as metadata. Use production Site and Publishing providers over seeded source records in visual fixtures, rather than handwritten view payloads.

  Replace Administration's People, Invitations, and Audit tables with shared record lists and query-backed inspection. Keep Account, person management, protection, and review links in the trailing record controls; fold external brains, access reference, and delivery capabilities. Preserve filtered/deep-linked records, pagination, invitation lifecycle controls, protected Anchor actions, and exact audit identifiers. Resolve audit subjects from recorded user references without exposing arbitrary event metadata. Use actual providers over disposable auth data in browser fixtures instead of hand-composed Administration payloads. Give comfortable supporting disclosures separated, touch-sized triggers while retaining compact Dashboard density.

  Refine Overview and Inbox against the separate screen studies. Group attention metadata and source links beneath the copy, keep supporting disclosures contiguous, and avoid repeating current failure diagnostics in the activity feed. Give Inbox a concise totals line with source availability, inline priority/time metadata, and source-owned text actions beside flexible record copy. Move its pagination below the collection, omit redundant single-page controls, and retain navigation out of emptied later pages. Compile shared filters and pagination with StyleX, remove their old renderer/Studio responsive CSS, and use production providers over seeded source inputs for visual fixtures.

  Migrate Dashboard's public header, masthead, and section navigation to shared compiled StyleX components and delete their handwritten CSS. Preserve guest/sign-in destinations, climate control, no-JavaScript anchors, keyboard/hash navigation, and count badges. Style selected tabs from ARIA state and provide 44px phone entry-link targets. Keep long identities bounded and verify production SSR without a DOM or StyleX loader. Move page framing, section panels/headings, and the colophon into shared compiled components, deleting their old CSS. Preserve no-JavaScript section headings and host-owned documentation/operator destinations; give footer links 44px phone targets. Compile StyleX only once, then embed its collected stylesheet into the compiled JavaScript instead of recompiling source in the embedding pass.

  Move Dashboard's public summary, map, system, and widget card frames and headings to shared compiled panels. Preserve standard, tight-phone, and edge-aligned insets, direct status accessories, source copy, and native content/navigation. Compile the responsive public card grid, delete replaced global card/header/grid CSS and map/system padding overrides, and remove the unused class-based `CardHeader` export from the private UI library. Preserve the registered proximity visualization's responsive query using the shared `operator-panel` container. Require the CSS embedding pass to emit the public `dist/index.js` entry so builds cannot silently leave stale executable code behind.

  Compile Dashboard overview paragraphs, status copy, empty states, and linked/unlinked summaries through shared panel-body components. Reuse shared totals with a responsive ledger presentation and remove the entire legacy overview stylesheet. Preserve source ordering, positive-count filtering, URL safety, cross-source deduplication, limits, and native destinations. Give public contact links 44px phone targets and visible keyboard/hover feedback; bound long labels and badges without dropping their text.

  Move System's primary/supporting panel layout, reference facts, and public availability rows to shared compiled columns, facts, and status components. Delete their replaced layout/row/status selectors. Retain native exact timestamps, zero counts, public-only metadata, availability tones, ordering, deduplication, and the five-row bound; health and totals still consider all advertised surfaces. Keep reference presentation independent of density and bound long metadata values.

  Finish System's StyleX migration with shared snapshot summaries, binary readiness indicators, ordered stages, semantic checks, and status pills; reuse shared totals for the edge-aligned band and panel paragraphs for supporting notes. Delete the entire System stylesheet. Keep update metadata visible on phones, retain full operation identifiers/diagnostics and host-owned health interpretation, and verify degraded/waiting states through the production Dashboard renderer. Isolate the pinned Bun 1.4.0 media-tokenizer JIT workaround to the compiler subprocess so larger style collections compile reliably without changing application runtime settings.

  Move Dashboard map frames, atlas summaries, canvases, responsive SVG roots, decorative coordinates, and empty states into shared compiled components. Delete their replaced map selectors. Preserve source totals, independent territory/index/label limits, exact SVG descriptions and geometry, source-owned focus behavior, both Network rendering paths, and separate phone crops. Keep registered provider visualizations authoritative and verify full-width empty maps without fabricating readiness or data.

  Compile map legends and territory indexes through shared components with explicit marker/tone props and native ARIA selection. Keep legend category interpretation and precedence in Dashboard, preserve full source labels, ranking and counts, and remove replaced legend/index CSS plus the mirrored active button class. Give phone territory controls 44px targets and keep dense-list guidance in flow beneath remainder copy. Validate the dense fixture through the public runtime schema while retaining its point/zone/relationship references.

  Move the remaining Dashboard SVG paint, typography, and animations into shared native SVG components and remove the entire map stylesheet. Keep category/status interpretation, sighting precedence, archived dimming, geometry, and full source values in Dashboard. Contours follow explicit group state rather than a styling class; reduced-motion marks stay visible and drawn. Bound and separate crowded territory labels using grapheme-safe visible abbreviation, retaining exact source titles, accessibility names, counts, IDs, and index records without moving nodes or contours.

  Move line-tab strips, triggers, and counts into shared compiled components, composed by both static operator tabs and UI-library widget tabs. Preserve native IDs, panels, source labels/counts, and host keyboard routing; selection paint follows ARIA even on hover. Bound overflow in narrow desktop panels, provide 44px phone targets and unclipped focus rings, respect reduced motion, and delete the 59 replaced Dashboard tab CSS lines. UI-library consumes the compiled shared runtime rather than adding another StyleX build pipeline.

  Compile pill tabs and filter controls through shared native choice components, removing another 108 Dashboard CSS lines. Keep filtering, search text, the twelve-option initial limit, selected overflow options, and empty-state interpretation in UI-library. Style selection from native ARIA rather than active classes and supply attention counts explicitly. Preserve native hiding, bound long labels, provide 44px phone controls and visible focus, and check both tab variants plus search/overflow/row restoration in Chromium.

  Compose widget action links through shared compiled navigation/link components. Preserve exact destinations, external target/rel behavior, full labels, and decorative indicators; provide bounded wrapping, 44px phone targets, visible focus, and reduced-motion-aware hover. Delete the replaced widget action rules and exercise native keyboard focus, external-link attributes, long labels, and actual ancestor hover in Chromium.

  Finish widget list and status-label migration through shared compiled components and delete the remaining 126-line widget stylesheet. Align record titles/descriptions/metadata with the standard 16/12/11 hierarchy, preserve exact source segments and full tags, keep zero description/trailing values in semantic slots, and bound long trailing statuses. Retain native list/filter attributes and hiding; UI-library keeps ordering, serialization, and status-tone interpretation. Add explicit label presentation to the existing shared status pill rather than another status renderer.

  Compile Dashboard body typography and climate-aware decorative layers through a shared native document-body component. Preserve the Paper/Instrument grain, vignette, layering, and pointer behavior. Remove the unused compatibility tab stylesheet, obsolete column entrance animation, and old theme-button overrides. Keep only the document reset; browser-check computed pseudo-element treatment in both climates. Move registered-widget invalid-data, empty, and pending messages to shared compiled paragraph presentation without changing wording or source conditions. Supply the immutable stylesheet to the standalone proximity site section and remove the final `.muted` rule. Give the shared renderer CSS an asset-specific declaration so downstream consumers do not need ambient CSS shims.

  Migrate CSS-renderer segmented tabs to shared compiled controls. Preserve native selection, count text (including zero), callbacks, and active-panel rendering; bound long labels and provide 44px phone targets and inset keyboard focus. Remove the replaced tab selectors. Migrate list filters to the same shared controls, preserving custom all-values, unclassified rows, counts, and empty states. Correct the leftover filter-container selector from tab migration and remove all replaced filter CSS. Explicitly map the contract’s `gap` emphasis to attention presentation; the former stylesheet incorrectly expected an `attention` source value.

  Compile action-form input, select, and checkbox-label presentation through shared StyleX, removing their legacy selectors. Use the configured console UI font rather than the undefined console-sans token. Preserve host control adapters, query-select styling, native validation, typed defaults, conditional labels, secret-field handling, and submission behavior; provide bounded fields, visible keyboard focus, and 44px phone targets without stretching native checkboxes.

  Compile action disclosure presentation through a shared native details/summary component, replacing the legacy disclosure stylesheet rules. Preserve native state and form edits, use immediate-parent open-state selectors to isolate nested disclosures, and provide bounded labels, visible keyboard focus, and 44px phone targets. App hosts retain their dialog adapter; presentation is explicit rather than inferred from class names.

  Compile action-result frames and definition-list facts through shared StyleX. Preserve declared-field projection, zero/false/null values, sensitive markers, polite announcements, and exact copy behavior. Bound long titles and values, expose complete values in native titles, and keep copy controls available at phone widths. Replace the old result selectors and browser-test the real mounted renderer rather than parallel result markup.

  Compile action-form grids and submit alignment through shared StyleX. Preserve two-column primary forms and single-column phone/sidebar forms, with bounded tracks for narrow regions. A named operator-aside container replaces legacy-class coupling while preserving physical portal boundaries and existing column markup; remove the replaced form layout CSS.

  Replace CSS-host action and confirmation button class generation with the existing shared compiled button vocabulary. Preserve native callbacks, disabled states, consequential-action confirmation, and row text actions. Bound long labels and honor reduced motion in shared buttons, including primary hover translation; verify real disabled and confirmation paths in the browser fixture.

  Compile table framing, cell hierarchy, alignment, native current-row paint, and compact-row visibility through shared StyleX. Preserve source-owned rows, values, links, actions, and compact eligibility. Keep unannotated rows in bounded scrolling tables at phone widths and align row controls explicitly. Remove replaced shared and Dashboard table rules; browser-test real mixed, fully annotated, and ordinary tables with exact row-action inputs.

  Remove audited obsolete Dashboard stats, filter-summary, alignment-class, group, and notice-modifier rules. Keep still-active renderer presentation instead of deleting by class-name resemblance. Move the remaining grouped-action alignment into its compiled style definition and remove the legacy action-group selector; guard retired selectors and production markup with regression assertions.

  Compile meter/progress layouts, typography, tone text, and native progress tracks/fills through shared StyleX. Preserve exact values, maximums, units, states, diagnostics, timestamps, zero, and absent-bar behavior; name native bars from authored labels. Retain bounded two-column card meters through a shared structural attribute. Remove replaced shared/Dashboard rules and Dashboard-only meter overrides. Test native data and all tones, plus production browser fixtures across widths and climates.

  Compile flow stations, connecting lines, captions, and details through shared StyleX. Preserve source order, statuses, direction metadata, full text, host caption slots, and card caption suppression. Bound station widths and keep active halos inside the scrolling desktop track; preserve vertical phone tracks. Remove replaced shared/Dashboard flow selectors; verify relational state paint and mutation, final-station line suppression, card scope, and overflow in Chromium.

  Finish shared notice framing: remove Dashboard-only box/paragraph overrides and the legacy notice class, explicitly own the left rule and zero other borders/radius in StyleX, and make compact gutters consistently override the base frame. Export the shared notice primitive. Preserve full text, line breaks, tones, links, and diagnostic disclosures; test both densities, untitled notices, all tones, and production browser composition.

  Compile spatial framing, canvas/overlay layout, SVG boundaries and relationship presentation, and radial center labels through shared StyleX. Preserve source geometry, viewBox/scaling, radii, relationship admission/tone precedence, and full labels. Remove replaced shared/Dashboard framing selectors while retaining point controls and caption/detail rules for their own migration. Verify both coordinate layouts and unchanged selection, related highlighting, focus, and Escape behavior in real browser fixtures.

  Finish the renderer/Dashboard presentation consolidation: compile spatial controls/captions/details, heads and standing status, action feedback, link placement, matrix cells, and empty states. Replace spatial state classes with native/explicit state attributes without changing relationship interpretation. Remove both legacy operator stylesheets and the old renderer stylesheet export; hosts consume the compiled asset only. Preserve source matrix column counts with working responsive stacking. Reuse the app UI confirmation modal with viewport portals and explicit caller-owned outside dismissal, retaining pending protections and custom confirmation classes.

  Complete Studio-owned StyleX presentation: library/records, editor fields and uploads/tags, source/preview/assist controls, Streamdown prose slots, publication controls, save/conflict/pipeline feedback, document/page-head placement, and responsive editor layout. Remove the remaining legacy Studio sheets and React style tags; retain only host document viewport rules and a scoped static CodeMirror vendor boundary. Keep safe-link and code-block controls, editing/selection behavior, permissions, full values, and the single phone header Save action. Compose control overrides explicitly through shared `xstyle` props, preserving native classes and dynamic variables without atomic-class order conflicts. Check desktop/tablet/phone presentation, disabled structured values, tag targets, and real upload/delete/invalid/conflict workflows; keep PNG approval separate.

  Add validated provider-authored `actionsLabel` for grouped list/matrix actions and `disclosureLabel` for disclosure cards. Publishing supplies “Queue options” and “Review failure”; failure headings/metadata remain visible independently of the trigger. Preserve full diagnostics and retry/removal/reorder controls through host disclosure adapters. Remove menu labels when permissions remove all actions, reject invalid/misplaced labels, and retain existing generic presentation when labels are omitted.

  Use explicit lightweight link triggers for subordinate grouped row actions in both app sheets and native disclosures. Preserve available/disabled choices, source labels, action execution, native open state, and dialog behavior; keep phone targets at least 44px high. No workspace-specific styling or inferred provider labels are introduced.

  The joint workspace review also removes inherited responsive padding and scrolling from embedded renderer frames, with desktop/tablet/phone regression coverage, and presents Site publication status as a flat section rather than a feature card without changing its facts or actions.

  Include React UI sources in the lint task's cache inputs so UI-only edits cannot reuse stale lint results.

  Keep the Overview activity section visible with an honest empty state when attention exists but the in-memory activity feed is empty after restart. Retain the combined quiet state when both are empty. Cover this mixed state separately instead of relying only on populated synthetic activity.

  Check empty, streaming, outage, build-failure, and dense source states through disposable production-provider fixtures. Combine Overview's empty attention/activity explanation; show Chat's retained-draft guidance despite its disabled history query, without an empty Working set. Avoid claiming an Inbox all-clear when sources are unavailable. Admit complete diagnostic records using the existing 100,000-character source-text bound rather than the 4,000-character prose bound, preserving long build failures and their final identifiers. Give shared phone dialog close controls 44px targets and matching heading clearance. Remove empty Chat session rails and Publishing queue tabs, and give an empty Inbox actionable guidance without a redundant pager while retaining selected source content across filters. Place Site failures and active builds above the supporting columns, with shared spacing between successive tab blocks in both hosts. Preserve default visual cases and keep scenario captures separate from unapproved PNG baselines.

  Apply the reviewed Overview / Chat / Library / Work / Admin / System navigation. Keep Account profile-only, preserve admitted attention counts and collapse preferences, and remove empty leaves on direct destinations. Route Account through the existing draft guard; same-page profile and primary navigation retain edits and session/tab queries. Keep mobile Browse groups independently collapsible without a duplicate dock. Compile the complete shell header and profile menu styling with StyleX, delete its handwritten sheet, and let workspace headings use the available canvas instead of retaining the old two-rail width cap.

## 0.2.0-alpha.364

## 0.2.0-alpha.363

## 0.2.0-alpha.362

## 0.2.0-alpha.361

## 0.2.0-alpha.360

### Patch Changes

- [#234](https://github.com/rizom-ai/brains/pull/234) [`38386e9`](https://github.com/rizom-ai/brains/commit/38386e9cb20ba080f599f4e920ccb8044f727cff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Issue a packaging-only runtime version for a fresh immutable image containing the Rizom homepage rail restoration. No runtime implementation changes are included.

## 0.2.0-alpha.359

### Patch Changes

- [#233](https://github.com/rizom-ai/brains/pull/233) [`b0d505a`](https://github.com/rizom-ai/brains/commit/b0d505ae95a878826f2f17fa61196e2b7b4541f9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Issue a packaging-only runtime version for a fresh immutable fleet image containing the Rizom homepage promotion. No runtime implementation changes are included.

## 0.2.0-alpha.358

### Patch Changes

- [#232](https://github.com/rizom-ai/brains/pull/232) [`89ae051`](https://github.com/rizom-ai/brains/commit/89ae05168ccc679a179051f177f29dd24d6b5bcd) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Issue a packaging-only runtime version for a fresh immutable fleet image containing the Rizom topbar background correction. No runtime implementation changes are included.

## 0.2.0-alpha.357

### Patch Changes

- [#230](https://github.com/rizom-ai/brains/pull/230) [`08746a1`](https://github.com/rizom-ai/brains/commit/08746a13a5544edb308013aaa52e1a5cb25c7c64) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Issue a packaging-only runtime version so the immutable, runtime-version-keyed fleet image can include the updated Rizom site background fix. No runtime implementation changes are included.

## 0.2.0-alpha.356

### Patch Changes

- [#228](https://github.com/rizom-ai/brains/pull/228) [`2942793`](https://github.com/rizom-ai/brains/commit/294279346c136b884af281392e4743b91464517f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Support a content-authored h1 or h2 in proximity-map headings so the living-memory hero can provide the page heading. Existing section maps retain their default h2 heading.

## 0.2.0-alpha.355

### Patch Changes

- [`06ff050`](https://github.com/rizom-ai/brains/commit/06ff050e26b0db643d59323096ac81b82a02367e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep Studio's system navigation coherent by grouping the Style Guide with other brain machinery, preserving the desktop rail while editing, and resetting the document offset when selecting rail destinations.

## 0.2.0-alpha.354

## 0.2.0-alpha.353

### Minor Changes

- [`3ba5b39`](https://github.com/rizom-ai/brains/commit/3ba5b398215a0b6e69bfdab755a1777b2fac85a8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace the cross-product console strip with authentication-state chrome: anonymous Dashboard pages receive a public identity masthead, authenticated operators enter Studio directly, and Studio owns one responsive context, command, and identity header across its workspaces.

## 0.2.0-alpha.352

## 0.2.0-alpha.351

### Minor Changes

- [`bd3a718`](https://github.com/rizom-ai/brains/commit/bd3a718f80ae2d51fb1afc157a139a5b1d422b6a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make `/chat` the canonical authenticated native Studio Chat route without an encoded-workspace redirect, and move the standalone guest-facing Web Chat surface and its static assets to `/ask`.

### Patch Changes

- [#216](https://github.com/rizom-ai/brains/pull/216) [`58abb61`](https://github.com/rizom-ai/brains/commit/58abb61a25e9aa2d5b8cc45defebfb61cd4da086) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an explicit shared fleet image contract so Build emits one immutable image per effective Brain version, installs the version-wide union of exact site and theme package pins, rejects conflicting pins, and keeps Build and Deploy on the same tag contract.

  Ship React declarations with the public Brain package so packed consumers can typecheck the React-backed service view contract.

## 0.2.0-alpha.350

### Minor Changes

- [`401ad40`](https://github.com/rizom-ai/brains/commit/401ad4006eb0fb1054a86e618d0473842648fd4e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Unify authenticated app controls around statically compiled StyleX and Radix primitives, make Studio, Web Chat, and Dashboard consume the active Brain theme through shared semantic tokens, and package the generated application styles with the browser bundles. Preserve Dashboard's server-rendered CSS boundary and integrate the native Studio Chat workspace with the shared control and asset contracts.

### Patch Changes

- [#213](https://github.com/rizom-ai/brains/pull/213) [`03ee6c8`](https://github.com/rizom-ai/brains/commit/03ee6c80afaac5ea72e415beb0eb7a4a48dccfc9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Avoid falsely failing a projection-rule job when a concurrent coordination sweep has already completed its wave.

## 0.2.0-alpha.349

### Minor Changes

- [`62f8fda`](https://github.com/rizom-ai/brains/commit/62f8fda906f869e456d4d879266d8eb62e9d37de) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restore `@rizom/brain/chat` as the headless Chat domain and transport contract after its temporary alpha rollback. The restored surface uses neutral `Chat*` names and provides versioned schemas, bounded API paths, bounded session context locators, a stateless stream decoder, and a fetch-injected client without exporting presentation logic. Keep that decoder aligned with emitted redacted tool-result events while leaving transient presentation status host-owned. Add the capability-gated native Studio Chat working room, durable Inbox context handoff, and conditional `/chat` redirect while retaining standalone Web Chat for Chat-only composition.

## 0.2.0-alpha.348

### Patch Changes

- [#212](https://github.com/rizom-ai/brains/pull/212) [`a83bc11`](https://github.com/rizom-ai/brains/commit/a83bc11cb9af7e1f499d58dd8cb4cf3538807823) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Detect active durable jobs whose types are absent from the finalized execution inventory and report operational health as degraded. Add an exact, confirmation-gated operator recovery command that can terminally retire only known pre-scheduler projection jobs after atomically proving they have no attempt ownership or partial progress.

## 0.2.0-alpha.347

### Patch Changes

- [`7acc0c9`](https://github.com/rizom-ai/brains/commit/7acc0c935b0cee5881e746bbb71d2cafaef2dd78) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Redesign the public Dashboard knowledge map as a calmer semantic atlas with collision-relaxed territory contours, restrained source marks, compact projection metrics, and a keyboard-focusable ranked territory index.

## 0.2.0-alpha.346

### Minor Changes

- [#210](https://github.com/rizom-ai/brains/pull/210) [`03ab79e`](https://github.com/rizom-ai/brains/commit/03ab79e0adbd6bfcef6b486ba67eaef8389007da) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove the prematurely published `@rizom/brain/chat` entry and restore standalone Web Chat to its prior internal transport contract.

## 0.2.0-alpha.345

### Minor Changes

- [#209](https://github.com/rizom-ai/brains/pull/209) [`2dd75e8`](https://github.com/rizom-ai/brains/commit/2dd75e873689ca6d425d42aa8f2598bc8d8e2245) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish `@rizom/brain/chat` as the browser-safe, framework-neutral Chat domain and transport contract. The new subpath provides versioned schemas, bounded API paths, and a fetch-injected client for conversations, messages, streaming, uploads, approvals, actions, progress, and durable job status without exporting React, routing, cache, storage, or other presentation logic.

## 0.2.0-alpha.344

### Patch Changes

- [`f574291`](https://github.com/rizom-ai/brains/commit/f574291f157b5488ffd97ee408f07b60528a3268) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restore System as the final public Dashboard tab with responsive public-health, runtime, surface, semantic projection, and render-check summaries while keeping private diagnostics and operator activity out of the card.

## 0.2.0-alpha.343

### Patch Changes

- [#205](https://github.com/rizom-ai/brains/pull/205) [`5c2a8e3`](https://github.com/rizom-ai/brains/commit/5c2a8e35478c5d3d6fe26873d48bd2ff0a53e8f6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Publish a new immutable Brain artifact for fleet images built on the required Bun 1.4 runtime.

- [#206](https://github.com/rizom-ai/brains/pull/206) [`5e7d4d9`](https://github.com/rizom-ai/brains/commit/5e7d4d9880451d1c18ddbf4878315e638e01fae1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Gate stateful deployments on a canonical verified rollback snapshot covering online SQLite captures, exact Git checkout state, deployed configuration, and sanitized container metadata.

## 0.2.0-alpha.342

### Minor Changes

- [#203](https://github.com/rizom-ai/brains/pull/203) [`edd7b41`](https://github.com/rizom-ai/brains/commit/edd7b41e1f47d25d99b3758d3f370d04e8911dfa) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Extend Studio's declarative operator contract with collection-owned query controls, source-declared compact table rows, and one explicit top-level primary action. Expose each admitted workspace's host-enforced permission floor, render one Studio-owned page head across declarative and fixed surfaces, co-locate Audit and Invitations controls with their tables, reflow annotated collections behind a two-bar phone chrome, and place each explicit primary action in the desktop head or phone action bar without provider-authored security text or heuristic action hoisting.

## 0.2.0-alpha.341

### Patch Changes

- [#199](https://github.com/rizom-ai/brains/pull/199) [`a2f6ce1`](https://github.com/rizom-ai/brains/commit/a2f6ce12f60c67068b38d4ed32a523267b2a435f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Include an explicit template render version in static-site input fingerprints so output-affecting template changes invalidate retained generations.

## 0.2.0-alpha.340

### Patch Changes

- [#198](https://github.com/rizom-ai/brains/pull/198) [`00aaaf7`](https://github.com/rizom-ai/brains/commit/00aaaf7723322c8000e07e964bb81de64941a2e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Derive the docs homepage freshness label from the latest documentation entity update instead of displaying a hardcoded month.

## 0.2.0-alpha.339

### Patch Changes

- [#196](https://github.com/rizom-ai/brains/pull/196) [`997d4ac`](https://github.com/rizom-ai/brains/commit/997d4acba2b44a59a9f135f8cc1a01769aa26c1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden site build status against lost writes: reconcile from the queue's recent jobs even when no lifecycle write ever landed, restore in-flight builds to the projection, clear active entries for jobs the queue no longer knows, report the published generation from one shared schema, and derive dashboard state, detail, and tone from a single precedence walk so retained failures can never masquerade as the current attempt.

## 0.2.0-alpha.338

### Patch Changes

- [#195](https://github.com/rizom-ai/brains/pull/195) [`41bbca4`](https://github.com/rizom-ai/brains/commit/41bbca479421b3319ab7d3a8c3485b27db83a5b1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make Site build status truthful: reconcile active attempts from the durable job queue whenever Studio or Dashboard loads, record unchanged-input jobs as skipped instead of successful renders, keep previous failures attached to their own attempts, and report the generation selected by each active output manifest.

## 0.2.0-alpha.337

## 0.2.0-alpha.336

### Minor Changes

- [#191](https://github.com/rizom-ai/brains/pull/191) [`e526178`](https://github.com/rizom-ai/brains/commit/e526178dea6d429a7e7725cfbda68e81eeda43c8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Retire the unused Commerce initializer and product entity capability. The remaining recipes are headless, personal, professional, and team.

## 0.2.0-alpha.335

### Patch Changes

- [#189](https://github.com/rizom-ai/brains/pull/189) [`bffda4d`](https://github.com/rizom-ai/brains/commit/bffda4dd53ddcb1907a5c5deaa7e3e944a835098) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace Croner with Bun's in-process cron scheduler and rename `CronerBackend` to `BunSchedulerBackend`. Content pipeline schedules now use standard five-field cron expressions; six-field expressions with seconds are rejected with a migration error.

- [#189](https://github.com/rizom-ai/brains/pull/189) [`b6840d1`](https://github.com/rizom-ai/brains/commit/b6840d1ca54abffde71984818756c31b9e71a9f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Contain generated deployment, canonical development, and one-shot runner process trees with Bun's `--no-orphans` flag. Existing graceful signal forwarding, runtime drain order, and Git process-group ownership remain authoritative; the flag only handles abrupt parent loss and descendants left after normal shutdown.

## 0.2.0-alpha.334

### Patch Changes

- [#186](https://github.com/rizom-ai/brains/pull/186) [`8e08960`](https://github.com/rizom-ai/brains/commit/8e089602356c04c2547eb33d4c0f684c94f84813) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Build packaged Brain entrypoints with the production React JSX transform so production runtimes never call the development-only `jsxDEV` export.

## 0.2.0-alpha.333

### Minor Changes

- [#182](https://github.com/rizom-ai/brains/pull/182) [`df72bcf`](https://github.com/rizom-ai/brains/commit/df72bcf07a0d196ecb1a41297a88fa2b67c2b0d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rename the browser authoring surface from CMS to Studio. Replace the plugin id, package, routes, workspace runtime, and public operator authoring exports with Studio-named contracts; migrate canonical brain configuration with `brain config migrate`; and retain permanent deep-path redirects from `/cms` to `/studio`.

### Patch Changes

- [#182](https://github.com/rizom-ai/brains/pull/182) [`0290b90`](https://github.com/rizom-ai/brains/commit/0290b90b4cd7a0925696530b05c6ec54c152d926) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make Admin the source owner for its Audit, People, Invitations, and Peers Studio workspaces without introducing an Admin/Studio package dependency. Add roster detail, Anchor posture, role/status/credential/session/channel administration, peer-first invitations, person-peer linking, prepared confirmations, actor attribution, and ephemeral setup links while retiring the duplicate Admin React views.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`35f7f8c`](https://github.com/rizom-ai/brains/commit/35f7f8c7ba2c59d8dbe52406866add5813b8a7b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden the tabbed Administration composition with fail-loud named sections, child-declared action routing, stable workspace status, and query-resetting tab changes. Redesign Invitations around the pending/history list with head totals, collapsed creation disclosures, peer-specific provenance, and channel-selected destination labels.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`548f35e`](https://github.com/rizom-ai/brains/commit/548f35ea48ea5c23d0e31bc8fbf0f1533aaa4e16) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Consolidate access administration into one query-backed Studio workspace with People, Invitations, and Audit tabs, one aggregate rail badge, legacy deep-link aliases, peer provenance and unlink controls, and per-tab provider loading. Pin Overview in the rail and rename Directory Sync's entry to Content sync.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`1fc7982`](https://github.com/rizom-ai/brains/commit/1fc798229c946dad335b7489d440fb16a66ce960) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rebuild Dashboard as the anonymous public brain card with fixed Overview, Knowledge, and Network tabs. Scope holdings and declarative providers to Public visibility, keep authenticated sessions from changing card content, preserve the mockup's four-card identity, contact, holdings, and skills Overview, and host source-fed knowledge and agent-proximity maps in Dashboard. Mount the agent domain's registered first-party visualization in the fixed Network slot while retaining the declarative spatial view as a closed fallback.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`8b10704`](https://github.com/rizom-ai/brains/commit/8b107040ea95cb3e87d8ae1bebd8dc3876f84c75) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Consolidate server-rendered JSX on React 19 and React DOM's static renderer, preserving semantic HTML output while removing the parallel Preact runtime.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`005f3c0`](https://github.com/rizom-ai/brains/commit/005f3c04b7c3cc3b255178ff9f507bda7508b344) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move self-service Account into Studio as an active-session Public-floor workspace with a fixed lazy host renderer while preserving the auth-service `/auth/account/*` contracts and WebAuthn ceremonies. Replace `/account` and `/admin` with permanent Studio redirects, remove the independent browser bundles and console doors, reject retired Admin route configuration, retain Admin as a headless workspace provider, and package every manifest-listed Studio split chunk.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`06808e9`](https://github.com/rizom-ai/brains/commit/06808e9b0e4e0f117b8dd0f22bb298a008e19ec6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move Audit presentation into an Admin-only built-in Studio workspace with URL-backed filters and event detail. Keep `/auth/admin/audit` and audit authority in auth-service, and remove only the retired Admin app view and client query wrapper.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`1cf0261`](https://github.com/rizom-ai/brains/commit/1cf0261201397a48daec93a497ea55cb03ba6045) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Admit every active session to the Studio shell while keeping entity authoring Trusted, repository diagnostics Admin-only, and workspace providers behind host-enforced permission floors that default to Trusted. Add active-session admission facets to console, endpoint, and interaction descriptors so anonymous Dashboard visitors do not see Studio while active Public-rank people do.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`c433540`](https://github.com/rizom-ai/brains/commit/c4335408c46179ac33ef79912207de250c0da59b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add schema-driven declarative workspace action forms and bounded ephemeral result presentation. Move invitation creation, delivery, retry, cancellation, manual confirmation, setup-link presentation, and peer-invite handoffs into the Admin-only Studio Invitations workspace while keeping auth-service authoritative. Query Audit pages and action counts in the auth store and share canonical workspace query/date helpers.

- [#182](https://github.com/rizom-ai/brains/pull/182) [`c28974c`](https://github.com/rizom-ai/brains/commit/c28974c7fe745d57b00f3c1d1ec5c49973d8e135) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the Trusted-floor Studio Overview workspace as the operator home. Re-home non-public declarative Dashboard widgets into Overview without changing provider definitions, aggregate their attention badges and launch links, surface failed jobs and expiring invitation setup links, show recent entity/job activity plus system and network state, and keep the public Dashboard from invoking restricted widget providers.

## 0.2.0-alpha.332

## 0.2.0-alpha.331

## 0.2.0-alpha.330

### Patch Changes

- [#178](https://github.com/rizom-ai/brains/pull/178) [`64f112e`](https://github.com/rizom-ai/brains/commit/64f112e170ca39f36764eadfba69421d6fc50bdb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Adopt Bun 1.4 across the runtime and published brain package. Replace Sharp image optimization with `Bun.Image`, replace Playwright media rendering with `Bun.WebView`, enable measured test parallelism, make time-based tests deterministic, and apply SQLite busy timeouts before contended WAL initialization.

## 0.2.0-alpha.329

## 0.2.0-alpha.328

## 0.2.0-alpha.327

## 0.2.0-alpha.326

### Patch Changes

- [`d229280`](https://github.com/rizom-ai/brains/commit/d229280a2016bb721559c1ecc2efe74533e1f9d2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Accept Claude Code and Claude Desktop as OAuth clients. Loopback redirect URIs declared without a port in a client ID metadata document now match any port, per RFC 8252 section 7.3, and grant types the server does not support are dropped from a metadata document instead of rejecting the whole document.

## 0.2.0-alpha.325

## 0.2.0-alpha.324

## 0.2.0-alpha.323

## 0.2.0-alpha.322

## 0.2.0-alpha.321

## 0.2.0-alpha.320

### Patch Changes

- [`657bec2`](https://github.com/rizom-ai/brains/commit/657bec2e521e5feb72b30d817a88939e3eb80372) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Advertise and support OAuth Client ID Metadata Documents for MCP clients, with exact redirect validation, cache-aware and SSRF-hardened document fetching, issuer-bound Dynamic Client Registration credentials, and `application_type` redirect constraints. Keep the deprecated Dynamic Client Registration endpoint available as a compatibility fallback.

- [`0d67c84`](https://github.com/rizom-ai/brains/commit/0d67c840b9cf8276f9f460d825f8a8b6dded93f3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Externalize the MCP server SDK from the bundled Brain runtime so stateless protocol negotiation and permission-scoped server factories share one SDK class identity.

- [`81e8f76`](https://github.com/rizom-ai/brains/commit/81e8f767a67e1efcdb585b3929635b35c6519214) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Adopt the MCP TypeScript SDK v2 packages, serve stateless 2026-07-28 and legacy HTTP requests from one permission-scoped factory, and remove HTTP session state and eviction machinery. Remote Brain CLI calls now negotiate the modern protocol with legacy fallback.

## 0.2.0-alpha.319

### Minor Changes

- [#157](https://github.com/rizom-ai/brains/pull/157) [`54eb85b`](https://github.com/rizom-ai/brains/commit/54eb85b05e0d58c1cd02b83456015d8abf7f0c26) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Require `bundleContract: capability-bundles-v1` before resolving the canonical capability taxonomy so overlapping legacy bundle IDs cannot silently change meaning. Standalone migration now requires an explicitly reviewed recipe, while fleet crossover staging binds each expected pilot/cohort source selection to an exact target and preserves separately reviewed site/theme pins.

### Patch Changes

- [#157](https://github.com/rizom-ai/brains/pull/157) [`df1af02`](https://github.com/rizom-ai/brains/commit/df1af02e2e0f0e1c3c7fe0580bde1aa65edbccc7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace the four-bundle canonical composition contract with eight capability bundles plus the policy-only `team` bundle. Activate the headless, personal, professional, team, and commerce recipe ladder; migrate checked-in apps, eval suites, and legacy migration output to the new selections.

- [#157](https://github.com/rizom-ai/brains/pull/157) [`df1af02`](https://github.com/rizom-ai/brains/commit/df1af02e2e0f0e1c3c7fe0580bde1aa65edbccc7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prepare the canonical brain for a headless core. The resolver now derives MCP stdio or HTTP transport from webserver selection while preserving explicit instance overrides, and posture-independent CLI/MCP permission rules live on the brain definition rather than member-scoped bundle contributions.

- [#157](https://github.com/rizom-ai/brains/pull/157) [`df1af02`](https://github.com/rizom-ai/brains/commit/df1af02e2e0f0e1c3c7fe0580bde1aa65edbccc7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stage the target headless, personal, professional, team, and commerce eval ladder with member-compatible seed content and deterministic startup coverage. Every retained case is categorized for one compatible recipe or an explicit runtime requirement, inherited suite config no longer implies inherited cases, and eval shutdown settles case-triggered jobs before closing the runtime. Curated eval seeds can opt into strict entity-type validation so unsupported fixture content fails startup instead of being skipped.

- [#157](https://github.com/rizom-ai/brains/pull/157) [`df1af02`](https://github.com/rizom-ai/brains/commit/df1af02e2e0f0e1c3c7fe0580bde1aa65edbccc7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow policy-only bundles to contribute configuration, permissions, and eval exclusions to any active member of the brain catalog. Unknown and inactive targets remain rejected or omitted, and cross-bundle conflicts still require explicit overrides.

- [#157](https://github.com/rizom-ai/brains/pull/157) [`cedf87d`](https://github.com/rizom-ai/brains/commit/cedf87d16c76292695b86ea38eb1e52dfeffd70d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align the repository release toolchain and generated standalone/fleet Docker runtime on Bun 1.4.0 so reviewed instance configurations, operator scaffolding, and published Brain artifacts are validated against one runtime version.

## 0.2.0-alpha.318

### Patch Changes

- [#162](https://github.com/rizom-ai/brains/pull/162) [`5ae10a8`](https://github.com/rizom-ai/brains/commit/5ae10a882c77ee3a9a9603df07ad1769d8a1326d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep Git authoritative for durable entities by deleting database rows that have no valid or quarantined source file, exporting scheduler projection writes through normal entity lifecycle events, preserving projection provenance across unchanged imports, and preventing skill derivation from deleting or overwriting authored skills.

## 0.2.0-alpha.317

## 0.2.0-alpha.316

### Patch Changes

- [#161](https://github.com/rizom-ai/brains/pull/161) [`2af139c`](https://github.com/rizom-ai/brains/commit/2af139c90e5a85cbe0577947581d32f67471a886) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist per-entity projection-output ownership so directory startup cleanup preserves scheduler-derived entities that intentionally have no source files. Transfer authority to ordinary and file-backed writes, including matching no-op imports, and backfill safe ownership from completed projection history during migration.

## 0.2.0-alpha.315

### Patch Changes

- [`efa711c`](https://github.com/rizom-ai/brains/commit/efa711cfa7a63fc9fac9da586f9e7f749fe53b76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make public package-load, configuration, and composition-conflict diagnostics identify the failing owner and field or capability with a corrective action. Inventory and typecheck every stable authoring TypeScript example, and add an exact-version, credential-gated live authoring harness for semantic retrieval, agent conversation and confirmation, lazy attachments, durable progress, bounded shutdown, and secret-safe diagnostics.

## 0.2.0-alpha.314

### Patch Changes

- [#158](https://github.com/rizom-ai/brains/pull/158) [`6b81a2c`](https://github.com/rizom-ai/brains/commit/6b81a2c6549d36dc4d0eda96c6128113cec79fd3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bound projection coordination during durable import roots by using a read-only active-barrier check for ordinary mutation wakeups, reserving full batch recovery for startup and periodic recovery sweeps, and scheduling one projection wave after the final child closes the root.

  Prevent recovery-triggered wakeups from recursively entering their own coordination sweep. Retry idempotent durable-batch enqueue state writes across transient SQLite contention without masking the original enqueue failure. Add explicit skill and SWOT derivation controls so directory-sync acceptance runs can enforce a genuinely external-AI-free posture.

## 0.2.0-alpha.313

### Patch Changes

- [`c6f8f9e`](https://github.com/rizom-ai/brains/commit/c6f8f9e5e16a1fc136b065d6092e57ec11bf9c73) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reject content-owned anchor profile kinds now that profile kind selection and live content have completed the composition-owned fleet cutover.

## 0.2.0-alpha.312

### Minor Changes

- [`9cdd447`](https://github.com/rizom-ai/brains/commit/9cdd447bf6a253153cb804542b397a04c2dd68db) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Give operator workspaces the composition their surfaces need. The view head gains a kicker, description and standing status; stat items gain a caption; and two container blocks arrive alongside `tabs` and `detail`: `columns`, which pairs a column of work with a rail of standing facts, and `card`, which groups related panels under one caption. Directory Sync, Site, Publishing and Unified Inbox are converted onto them.

  The Inbox collection is reworked for triage: rows carry what is scanned plus the verbs that clear an item, while follow-ups and the reading pane's actions live beside the content they belong to. Paging replaces a "Load more" control that replaced the page rather than appending to it, and an open row surviving a page turn no longer invalidates the view.

## 0.2.0-alpha.311

### Patch Changes

- [#151](https://github.com/rizom-ai/brains/pull/151) [`0b4d2bc`](https://github.com/rizom-ai/brains/commit/0b4d2bca39b83d60183c0040f63f4bb9c2f9d029) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Resolve directory-sync environment references inside the dedicated Git broker process before broker host startup.

  Packaged deployments can continue to keep the remote credential in `GIT_SYNC_TOKEN`: the broker resolves the configured reference from its inherited environment, retains the credential only in broker memory, and injects it into each Git network child without persisting it or sending it over the broker protocol.

- [#152](https://github.com/rizom-ai/brains/pull/152) [`a0d20c0`](https://github.com/rizom-ai/brains/commit/a0d20c0df955db7c76404889cf1ab8731cf4eee0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serialize projection coordination sweeps and keep live durable-root recovery read-only so periodic reconciliation does not contend with active import mutations under sustained load.

  Delay lost-callback repair until terminal jobs have had a bounded settlement grace, distinguish legitimately long-lived durable roots from expired callback leases in operational health, and make the packaged soak prove complete process-tree cleanup without waiting forever on an affected Bun completion.

## 0.2.0-alpha.310

### Minor Changes

- [`360d66e`](https://github.com/rizom-ai/brains/commit/360d66e1981bbc0789424213b91083bc4f46cf99) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add master/detail composition to the operator view contract. A `detail` container pairs one collection with the panels of whichever row is open, selection is derived from the open row rather than flagged per item, and a `detail` link target opens a row through canonical query state instead of a workspace navigation. The host renders two panes on wide viewports and a single-pane drill-down on narrow ones. Unified Inbox is converted onto the contract, retiring the `inbox-open-detail` launch intent and the built-in workspace path helper it depended on.

### Patch Changes

- [`756f45b`](https://github.com/rizom-ai/brains/commit/756f45b8ccf9a4d39983d077dd8113752c8929d4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Coalesce explicit Directory Sync mutation batches into one durable projection wave, fence overlapping whole-corpus derives before atomic apply, recover abandoned callback and worker-owned boundaries, and expose bounded projection-batch diagnostics. Narrow service-plugin entity access so scheduler and durable-owner internals remain shell-owned.

## 0.2.0-alpha.309

### Patch Changes

- [#149](https://github.com/rizom-ai/brains/pull/149) [`152859c`](https://github.com/rizom-ai/brains/commit/152859c1b3c0cd1537d22ba96aa6e337501c750f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Close semantic Git broker recovery gaps found during affected-runtime acceptance.

  Replacement generations now keep mutation admission closed until repository and durable
  queue/checkpoint state are reconciled. Request IDs are bound to the exact checkout and
  operation arguments, journal failures return correlated terminal errors, and app roles
  proactively reconcile a lost owner without replaying ambiguous mutation intent.

  Development, chat, startup-check, and supervised runtime paths all use a separate broker
  process with complete process-group cleanup. The packaged broker now runs from a lightweight
  entrypoint instead of loading a duplicate full Brain bundle, preserving the established RSS
  envelope while retaining safe replacement and full-runtime fallback behavior.

## 0.2.0-alpha.308

### Patch Changes

- [`4611fe7`](https://github.com/rizom-ai/brains/commit/4611fe754f59a945ef20f6de9836ff8767947404) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restyle host-rendered CMS operator workspaces in the console's editorial idiom: a display-face head that carries the workspace's leading totals, layout width derived from each semantic block's meaning, and hairline separation in place of uniform cards. Workspace confirmations now use the in-app CMS dialog instead of a browser prompt, and action controls take their weight from consequence rather than rendering identically. The public authoring contract is unchanged.

## 0.2.0-alpha.307

### Patch Changes

- [`947bd44`](https://github.com/rizom-ai/brains/commit/947bd44edf379b9dfa70732dfd0b98c2655dae38) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Hand the Git broker's absolute checkout path to every app role alongside its socket.

  Directory Sync now uses the broker-owned path instead of resolving a relative shell data directory again in another process. This prevents development and supervised runtimes from failing plugin initialization with `This broker owns no checkout` when their process working directories differ.

## 0.2.0-alpha.306

## 0.2.0-alpha.305

## 0.2.0-alpha.304

### Minor Changes

- [`62aa30f`](https://github.com/rizom-ai/brains/commit/62aa30f84be1f9e1cfdbab98d1071d56fe443891) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add universal host-rendered Dashboard and CMS authoring semantics, typed workspace query state and catalogs, prepared confirmations, and built-in conformance through the public operator runtime. Remove the retired private widget/workspace renderers and browser assets so first-party and external surfaces share one validated host path.

## 0.2.0-alpha.303

### Patch Changes

- [`5ff2420`](https://github.com/rizom-ai/brains/commit/5ff2420e2173df8b9add5bfc05a91033ddd1d976) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Own every managed Git operation in a supervised broker process.

  Web and worker no longer execute Git. A broker owns each checkout, serializes
  complete operations rather than individual commands, and is started before any
  Git-capable role — so two processes can no longer interleave inside one commit.
  A lost Git completion fails closed: the operation stays owned and is never
  retried or unlocked in place. The supervisor detects a wedged owner by
  heartbeat silence or stale operation progress, terminates its process group,
  and starts one replacement only after an OS probe proves that group absent;
  when absence cannot be proven it exits the runtime for external cleanup rather
  than risking a second writer.

  Credentials are supplied per process and never persisted: a token configured in
  a remote URL is separated from the address before anything logs, clones,
  fingerprints, or configures `origin`, and inherited credential helpers are
  refused. Managed operations run with repository hooks and automatic maintenance
  disabled.

## 0.2.0-alpha.302

## 0.2.0-alpha.301

## 0.2.0-alpha.300

## 0.2.0-alpha.299

## 0.2.0-alpha.298

### Patch Changes

- [#145](https://github.com/rizom-ai/brains/pull/145) [`9666d4a`](https://github.com/rizom-ai/brains/commit/9666d4af711d4a65ea2f071e757178f2639c6325) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add bounded email threading metadata and ship explicit confirmation-gated sending for saved reply-draft revisions. Recipients, subjects, and reply headers are resolved from fresh mailbox source reads; stable per-revision idempotency and persisted provider acceptance keep retries safe without storing original messages.

## 0.2.0-alpha.297

### Patch Changes

- [#144](https://github.com/rizom-ai/brains/pull/144) [`f6d93c7`](https://github.com/rizom-ai/brains/commit/f6d93c7aa49acccd691b049b090a7fdbbe7b6a1a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Rename the email workflow package, add destination-resolved source-specific Inbox follow-ups, and ship private locator-backed IMAP detail reads plus an Admin-only reply drafting workspace. Original messages remain mailbox-owned and non-persistent; only operator-authored reply drafts are stored.

## 0.2.0-alpha.296

## 0.2.0-alpha.295

## 0.2.0-alpha.294

### Patch Changes

- [#139](https://github.com/rizom-ai/brains/pull/139) [`995d491`](https://github.com/rizom-ai/brains/commit/995d4910a2d6b10e3524664dd557ce2100d48173) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fold new-mail triage into the shared Inbox, retire the parallel Email Triage CMS workspace, advertise the mounted Inbox as an Admin interaction, and link new-only email Dashboard counts to canonical source-scoped Inbox filters while retaining history in Mail Items.

## 0.2.0-alpha.293

### Patch Changes

- [`f25b201`](https://github.com/rizom-ai/brains/commit/f25b2017de7be3a7eb117166ca3458237055137b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run public declarative Dashboard widgets through a host-owned runtime and semantic renderer. Providers receive canonical caller facts, secret-redacted current-account settings, visibility-scoped entity reads, typed jobs, and request/lifecycle cancellation; the runtime validates data and views, owns finalization, rollback, and shutdown, remains inert without Dashboard, and excludes execution-only workers.

## 0.2.0-alpha.292

### Patch Changes

- [#137](https://github.com/rizom-ai/brains/pull/137) [`7fc21a2`](https://github.com/rizom-ai/brains/commit/7fc21a277c3e81779c65d9a95809c0d53682406f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add bounded source-scoped Inbox facets with source-owned vocabularies, validated item values, shared workspace and headless filtering, canonical facet URLs, selected-source CMS controls, and category, priority, and reply facets for new mail.

## 0.2.0-alpha.291

### Patch Changes

- [#136](https://github.com/rizom-ai/brains/pull/136) [`3ed9cfe`](https://github.com/rizom-ai/brains/commit/3ed9cfe0636ee55dac9bf74506d743a6a84eb6f8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run background jobs with schema-configured bounded parallelism and honor the existing topic source-change batch delay before projection-wave admission, preventing parallel imports from causing repeated full-corpus topic extraction.

## 0.2.0-alpha.290

## 0.2.0-alpha.289

### Patch Changes

- [#132](https://github.com/rizom-ai/brains/pull/132) [`ddc0d0c`](https://github.com/rizom-ai/brains/commit/ddc0d0cd2cf4990ae8e917d390e551da92982b60) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add encrypted per-account plugin settings, schema-derived Account forms, and runtime-owned `forAccounts` daemon supervision for declarative service and interface packages.

## 0.2.0-alpha.288

### Patch Changes

- [#128](https://github.com/rizom-ai/brains/pull/128) [`b06bc78`](https://github.com/rizom-ai/brains/commit/b06bc78514aa163b3a86c5c6d62d4500aa7c7e3b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add destination-owned Inbox follow-up kinds with finalized app-scoped registration, permission- and capability-gated universal launches, bounded same-origin history-state handoffs, CMS note capture and source-entity navigation, and web-chat composer prefill without automatic send or save.

## 0.2.0-alpha.287

## 0.2.0-alpha.286

### Patch Changes

- [#129](https://github.com/rizom-ai/brains/pull/129) [`b7cda6c`](https://github.com/rizom-ai/brains/commit/b7cda6cd64c1a7400b16bf4faacb36d0244c58f9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Hold the account-settings secret boundary in the type system and refuse operator declarations until their runtime exists. Settings reaching a widget, workspace, or action now omit every field declared `secret`, since operator data is serialized to the browser, and each settings schema field must carry a field declaration so `secret` is a decision rather than an omission. A service declaring account settings, dashboard widgets, or CMS workspaces now fails to install with a message naming the missing runtime instead of registering nothing, matching how an account-bound daemon already refuses.

## 0.2.0-alpha.285

## 0.2.0-alpha.284

### Patch Changes

- [`a840b5c`](https://github.com/rizom-ai/brains/commit/a840b5c05389e727c8e5acae3f6c0bcbdb85e78c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make stalled background work visible and recoverable: expose durable worker and due-queue status, persist configured worker-session expiry, fail the runtime after worker restart-budget exhaustion, persist bounded generation-linked projection incidents, and require operational health in post-deploy verification and fleet status.

## 0.2.0-alpha.283

### Patch Changes

- [#122](https://github.com/rizom-ai/brains/pull/122) [`017e9fb`](https://github.com/rizom-ai/brains/commit/017e9fb8ae86aab887a0cefd3501d145caa203a0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist throttled directory Git progress, preserve interrupted pull handoffs for startup replay, and expose request-driven stale-pull degradation through operational health without coupling routing readiness to repository reachability.

## 0.2.0-alpha.282

### Patch Changes

- [#117](https://github.com/rizom-ai/brains/pull/117) [`5abe56d`](https://github.com/rizom-ai/brains/commit/5abe56d8b361d23d85c22aa2fdb61a49c97ae6ff) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist a repository- and branch-scoped directory-sync Git reconciliation checkpoint, replay checkout changes that merged before their import batch was queued, preserve remote-only deletion authority, and advance DB-origin export commits only after push.

## 0.2.0-alpha.281

## 0.2.0-alpha.280

## 0.2.0-alpha.279

### Patch Changes

- [#111](https://github.com/rizom-ai/brains/pull/111) [`bd1eb47`](https://github.com/rizom-ai/brains/commit/bd1eb4768ee154570f5ba144f59a145c7f00aa51) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Connect recognizable Inbox senders to verified People identities. Normalize privacy-safe inbound email identity resolution, derive bounded sender labels without retaining mailbox addresses, carry a structured optional contact through the Inbox contract, and link resolved contacts to the exact person through the registered Admin surface while keeping Dashboard and digest projections redacted. Consume shared Dashboard widget primitives from the UI library rather than importing across plugin boundaries.

- [#111](https://github.com/rizom-ai/brains/pull/111) [`d0211d9`](https://github.com/rizom-ai/brains/commit/d0211d97253360ead7cfdeb957650e7ff8369afc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the dedicated Admin CMS Inbox workspace with bounded server filters and paging, list/detail triage, source-entity navigation, access-checked rail badges, and server-gated action confirmation. Reduce Dashboard to a redacted five-entry read-only summary, route Dashboard and daily digest navigation to the custom CMS workspace mount, retain `inbox_list` as the conversational read surface, and remove the superseded Dashboard mutation route and script.

## 0.2.0-alpha.278

### Patch Changes

- [`f2d2775`](https://github.com/rizom-ai/brains/commit/f2d2775d61177d5af16e3a839aed6d18de10a511) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep HTTP route snapshot bindings available across the separately bundled runtime entrypoints so canonical brains can start their webserver reliably.

## 0.2.0-alpha.277

## 0.2.0-alpha.276

## 0.2.0-alpha.275

### Patch Changes

- [#101](https://github.com/rizom-ai/brains/pull/101) [`145761b`](https://github.com/rizom-ai/brains/commit/145761bf398e67161b4a4bcbad09aa60fea8e345) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prevent Git pull and push subprocesses from leaving unmanaged automatic-maintenance descendants while retaining normal maintenance for local Git commands.

## 0.2.0-alpha.274

### Patch Changes

- [#99](https://github.com/rizom-ai/brains/pull/99) [`ea55df8`](https://github.com/rizom-ai/brains/commit/ea55df836408c0d4111e69198d71a5775c1835ce) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep large remote-deletion pulls convergent by returning when the Git command exits even if a detached descendant retains its output pipe, batching targeted delete jobs in groups of 50 while accepting existing single-delete jobs, and isolating the packaged import soak from external AI work.

## 0.2.0-alpha.273

## 0.2.0-alpha.272

### Patch Changes

- [#92](https://github.com/rizom-ai/brains/pull/92) [`2c9cc6f`](https://github.com/rizom-ai/brains/commit/2c9cc6f38bfbd054baaf11b0d147ce7ae5c06bc9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Introduce schema-backed package definitions, typed `use()` composition, object-referenced bundles, and declarative entity packages for the stable `0.2` authoring API. Entity definitions now compose runtime fields, generated markdown adapters, optional typed codecs, and scheduler-owned projections. Installed package metadata and peer compatibility are resolved by the loader, including external brain definitions booted from packed artifacts.

  Bundled instances can explicitly disable provider-backed semantic indexing while retaining lexical full-text search. Exact bundled tool invocation supports structured input, generated confirmation replay, and explicit permission scopes.

  Declarative service packages now infer setup state and config, expose schema-first tools with plain typed output, and register durable typed jobs with queue-owned retries, deadlines, progress, cancellation, status, and restart recovery. Resources, prompts, templates, views, and cleanup remain lifecycle-owned.

  `@rizom/site` is now the sole site-authoring SDK, with canonical `defineSite()`, schema-first sections, a blessed schema vocabulary, initial content validation, and runtime-derived structural validation. App-managed builds preserve package CSS, global head scripts, and static assets. The removed alpha `@rizom/brain/site` subpath and `@rizom/site-sections` workspace package have no compatibility facade. Brand-specific `Rizom*` layout and chrome types are owned by `@rizom/site-rizom`, not the base SDK.

  Generic and message interfaces now use declarative definitions for schema-validated routes, protocol authentication, canonical caller permissions, typed cross-package job enqueue, supervised daemon health and shutdown, channel registration, outbound delivery, normalized send/edit behavior, lazy attachments, and runtime-owned conversational progress. Declarative brains receive the shared HTTP host when they compose a generic interface, while interface plugins remain excluded from worker processes.

  This intentionally removes alpha-only root and plugin authoring exports including `PLUGIN_API_VERSION`, class-first plugin APIs, tuple/factory contracts, factory package loading, and the root Zod convenience export. Family authoring entries own their blessed schema helpers.

## 0.2.0-alpha.271

### Patch Changes

- [#93](https://github.com/rizom-ai/brains/pull/93) [`05e5df4`](https://github.com/rizom-ai/brains/commit/05e5df4583e7da138b927611557b50b6b23798f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep remote Git deletions authoritative by suppressing late entity exports until targeted delete jobs complete, reconciling files that survive a remote delete/modify merge, and covering concurrent cleanup in the packaged import-burst soak.

## 0.2.0-alpha.270

### Patch Changes

- [#91](https://github.com/rizom-ai/brains/pull/91) [`38ca87e`](https://github.com/rizom-ai/brains/commit/38ca87e4ebe34f30abfe34f22cda42c27debae08) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bound text and legacy binary directory imports with a configurable `maxImportFileBytes` limit (5 MiB by default), skip oversized files before reading or parsing them, and expose those skips as operational import issues without moving the source files.

## 0.2.0-alpha.269

### Patch Changes

- [#90](https://github.com/rizom-ai/brains/pull/90) [`bbc7f08`](https://github.com/rizom-ai/brains/commit/bbc7f0834c241fde76d996224d7ef4392f94ab77) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Skip deserialization and schema validation when imported file content already matches the stored canonical hash, while still importing document sidecar metadata changes and reusing the prefetched entity lookup.

## 0.2.0-alpha.268

### Patch Changes

- [#89](https://github.com/rizom-ai/brains/pull/89) [`eb42c08`](https://github.com/rizom-ai/brains/commit/eb42c089f3af3432375cd1ec45b943a862c5ddeb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Suppress directory watcher echoes before auto-export creates, updates, or deletes entity files, including document sidecars, to avoid redundant re-import work.

## 0.2.0-alpha.267

### Patch Changes

- [`1f94bde`](https://github.com/rizom-ai/brains/commit/1f94bdee59ea9e5a3b352657b1c74c36ca2af3ea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bump @modelcontextprotocol/sdk to 1.30.0, the v1 maintenance release with SSE keep-alive lifecycle fixes, stricter Content-Type validation, and security-advisory dependency updates.

## 0.2.0-alpha.266

### Patch Changes

- [`e70ab12`](https://github.com/rizom-ai/brains/commit/e70ab12745c6cf757f685389f4cd6de8991de95f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Behavior-preserving quality refactors: shared SerialQueue/KeyedSerialQueue primitive in @brains/utils replacing five hand-rolled promise-tail mutexes; directory-sync stress system split into command runner, git checkout, and health monitor modules; job-queue worker heartbeat/deadline/error-callback dedup and table-generic schema column helpers; consolidated pilot starter staleness detection; single-pass HTTP route registry views; projection wave planning simplification with indexed graph edges.

- [`f3987de`](https://github.com/rizom-ai/brains/commit/f3987de9284e09c8e6b693cc68a537f67467c884) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add first-class `public`, `shared`, and `restricted` visibility to `system_create` so agent-backed interfaces can save non-public notes and uploads without rewriting exact source material. Preserve the requested scope through confirmation, permission checks, direct persistence, and asynchronous upload promotion, and add personal/team routing eval coverage.

  Let Trusted collaborators capture notes and links on every posture, not only on a team brain. The platform baseline is `"*": admin`, and only the team bundle granted those types, so `system_create` was offered to a Trusted caller and then refused with "Creating `note` requires Admin permission". The core bundle now grants `note` and `link` at Trusted for create and update, leaving delete, extract, and publish with Admin. Public callers remain unable to create either type.

## 0.2.0-alpha.265

### Patch Changes

- [`db855c1`](https://github.com/rizom-ai/brains/commit/db855c121ac191ef1dbb3713ba321a43e9fcee50) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Run all network Git operations (pull, push, ls-remote, clone) through Bun-owned, process-group-scoped children with stall timeouts, guaranteed reaping, and credential-redacted errors — so large directory imports cannot leave unreaped Git processes or deadlock the web runtime.

## 0.2.0-alpha.264

## 0.2.0-alpha.263

### Patch Changes

- [`cfbec3b`](https://github.com/rizom-ai/brains/commit/cfbec3b4dcafc5d67f7f905d2c4fd3bf082df600) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Serialize durable job deduplication in explicit database write transactions across queue clients and processes. Validate duplicate requests before selection, reserve projection budget only for committed inserts, and preserve in-flight enqueue transactions during service shutdown.

## 0.2.0-alpha.262

### Patch Changes

- [`e45aba7`](https://github.com/rizom-ai/brains/commit/e45aba721f635b79e79c25a439a4598e17c19852) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reconcile prior generated deploy scripts on init rerun, so existing standalone and fleet repositories pick up the scoped health watchdog installer (and future script updates) instead of keeping the vintage they were scaffolded with. Content that no longer carries the generated-script fingerprint is treated as owner-customized and left untouched.

## 0.2.0-alpha.261

### Patch Changes

- [#88](https://github.com/rizom-ai/brains/pull/88) [`d2ee712`](https://github.com/rizom-ai/brains/commit/d2ee71207bf8f60d66136bcc1e86b21fa787f28c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Finalize plugin HTTP routes into one immutable, collision-checked shell registry before the shared webserver starts. Preserve existing handler and tool precedence while rejecting malformed or reserved routes, avoiding per-request getter traversal, and failing closed before non-public tool routes execute. Remove the unused standalone API server so all routes continue through the shared host. Remove the aggregate `/health` endpoint after migrating probes to `/health/ready`; operational app metadata is now reported by `/health/operate`.

## 0.2.0-alpha.260

### Patch Changes

- [#87](https://github.com/rizom-ai/brains/pull/87) [`46f31a0`](https://github.com/rizom-ai/brains/commit/46f31a0b72c4c8a4efe35d63eb31caaae3515027) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Scope the host health watchdog to unhealthy containers carrying the explicit Brain ownership label, and label generated standalone and fleet runtime images accordingly.

## 0.2.0-alpha.259

## 0.2.0-alpha.258

## 0.2.0-alpha.257

### Patch Changes

- [#85](https://github.com/rizom-ai/brains/pull/85) [`d273d5e`](https://github.com/rizom-ai/brains/commit/d273d5e902005fc509f2d57ce9000d5b16f7a538) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep durable jobs pending until a capable worker can execute them, recover projection waves whose queued jobs are terminal, and report stranded projection waves through operational health.

## 0.2.0-alpha.256

### Minor Changes

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace event-owned derivations with durable scheduler-owned projection waves, atomically journal entity mutations, memoize immutable effective inputs, reconcile derived embeddings, trigger automatic site builds only at successful wave boundaries, remove the obsolete manual extraction tool, normalize optional undefined site data at the JSON boundary, and begin same-bundle runtime supervision with a lightweight parent that owns migrations, the web child lifecycle, bounded IPC readiness, and signal escalation.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Validate scheduler-owned projection composition before runtime startup, propagate causal operation provenance across jobs and entity mutations, persist bounded projection circuit diagnostics into readiness, and add schema-validated projection-rule and entity-database wave coordination contracts.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate dependency-free liveness from runtime readiness, expose bounded process and queue health signals, terminate unrecoverable job workers, and add Docker plus restart-budgeted host supervision to generated deployments.

### Patch Changes

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist fenced job progress and terminal updates for bounded, indexed cross-process publication, and mark internal subscriptions required by durable execution separately from ordinary ingress subscriptions.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bound background job execution with per-handler deadlines and required cancellation signals. Persist worker sessions and renewable attempt leases, fence completion, failure, progress, and heartbeat writes by unique attempt token, and immediately recover attempts when a stable worker slot starts a replacement session.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden deployed process ownership by draining aborted Git subprocesses, cancelling and awaiting active Git work during directory-sync shutdown, bounding initialization network probes, and running the packaged Brain entry point under `tini`.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate web routing readiness from full operational health, expose durable worker-session degradation, and add `/health/operate` for operator alerting.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`1e45eca`](https://github.com/rizom-ai/brains/commit/1e45ecaaed5351964cbf8a0754a301507b15c298) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prevent derived entity feedback loops by excluding projection outputs from generic projection inputs by default and making SWOT a terminal projection output.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep SWOT projection inputs JSON-compatible when optional evidence is absent, and start each durable projection wave with a fresh causal root so successor waves cannot falsely trip repeated-lineage circuits.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Split the bundled runtime into supervised web and durable execution children, with immutable handler inventory, execution-only plugin registration, web-owned enqueue validation, and budgeted worker restart isolation.

- [#84](https://github.com/rizom-ai/brains/pull/84) [`b155d93`](https://github.com/rizom-ai/brains/commit/b155d938c240bcc9500c2395f11763ab49a017c9) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Detect stuck durable workers with a five-second IPC heartbeat and replace them after three missed beats under the existing restart budget.

## 0.2.0-alpha.255

## 0.2.0-alpha.254

### Minor Changes

- [`757c902`](https://github.com/rizom-ai/brains/commit/757c90211ca9f263f879b458fdea7647789181e4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Retire the private `@brains/rizom-ecosystem` package and remove its `rizom-ecosystem` capability from the canonical catalog. Rizom sites now own their ecosystem or faces content through their site section packages, and existing instances must remove `rizom-ecosystem` from `add` and any `rizom-ecosystem:ecosystem` template references.

## 0.2.0-alpha.253

## 0.2.0-alpha.252

### Patch Changes

- [#82](https://github.com/rizom-ai/brains/pull/82) [`2f8a48e`](https://github.com/rizom-ai/brains/commit/2f8a48eac1b316c44cd765ca35e9393ae856c78a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Register restricted derived mail items as the first unified-inbox source. New items are projected live with high-priority urgency and Admin-enforced reviewed, handled, and archive actions that reuse email triage's typed status workflow without persisting raw mailbox content or duplicate inbox state.

## 0.2.0-alpha.251

### Patch Changes

- [#81](https://github.com/rizom-ai/brains/pull/81) [`ca41276`](https://github.com/rizom-ai/brains/commit/ca412762e73ca8391d8a77a6c08b20c63b30848e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the schema-first unified-inbox source contract, finalized app-scoped registry, and opt-in failure-isolating live aggregation DataSource. Sources retain ownership of attention state; the inbox stores no duplicate items.

## 0.2.0-alpha.250

### Patch Changes

- [#79](https://github.com/rizom-ai/brains/pull/79) [`246dcb8`](https://github.com/rizom-ai/brains/commit/246dcb8fe1f8abede1acf7fd00e5c946f9d22e3c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move editable email-classification guidance from plugin configuration to the standard `email-triage:classification` prompt entity while keeping privacy and schema invariants code-owned.

## 0.2.0-alpha.249

### Patch Changes

- [#77](https://github.com/rizom-ai/brains/pull/77) [`84dca8c`](https://github.com/rizom-ai/brains/commit/84dca8c9ddf83fcf01784f54da479e2229eba09c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the shared inbound-email source reference contract and the opt-in email-triage capability. Meaningful inbound mail is conservatively filtered, classified into a restricted derived mail item, persisted before acknowledgement, and retried with a safe unclassified fallback without copying mailbox content into Brain storage or logs. Admins can review the derived queue through a typed CMS workspace, a combined-filter tool, status actions, and a compact dashboard contribution.

## 0.2.0-alpha.248

### Patch Changes

- [#78](https://github.com/rizom-ai/brains/pull/78) [`bf899db`](https://github.com/rizom-ai/brains/commit/bf899db444e357cdb00a82245107a0aa71b5f3f3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Compose standalone `src/site.ts` overrides over an explicit `site.package` base so canonical rebuilds retain the base site's plugin, templates, and datasources.

## 0.2.0-alpha.247

## 0.2.0-alpha.246

## 0.2.0-alpha.245

### Patch Changes

- [#76](https://github.com/rizom-ai/brains/pull/76) [`e2fa886`](https://github.com/rizom-ai/brains/commit/e2fa886134594d834582c5b55704e893fcb0988a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add optional IMAP intake to the Email interface. Configured interfaces now connect to a read-only mailbox, parse MIME messages, publish the exported `EMAIL_INBOUND` contract, and persist an acknowledgement-gated, UIDVALIDITY-scoped cursor for at-least-once delivery. Poison messages no longer block later mail. Intake stays live through per-connection IDLE fallback and capped reconnect backoff, including failed initial connections, and enriches known senders through the auth principal registry. Outbound-only setups remain unchanged, and mailbox content, addresses, and credentials stay out of logs.

## 0.2.0-alpha.244

### Minor Changes

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add public `defineBundle`, transitional `bundles:` authoring, and deterministic bundle resolution behind the existing brain resolver. Bundle-aware definitions now compose capability selection, member config, instructions, eval exclusions, and validated permission contributions while preserving legacy presets, external plugins, local site conventions, and instance overrides.

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Activate the single canonical brain contract: require explicit fixed bundles, scaffold recipes into visible instance configuration with composition-owned profile kinds, consolidate eval and runtime assets with suite-specific fixture directories, compose every registered agent-context provider, remove built-in model/preset selection, and replace versioned fleet formats with one strict canonical desired-state contract. Require exact hosted site and external-theme package pins, add temporary secret-free offline crossover staging, and move onboarding to its model-neutral package. Harden canonical model validation by preserving judge evidence, recording failed tool results, aligning migrated fixtures with canonical tools, and clarifying unmet-request, generation, and playbook-status routing. Eval runs without a locally built database drain seed-content ingestion before running turns; `--build-db` remains the fast path and its databases stay out of version control.

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the package-owned canonical capability catalog, the model-neutral `core` bundle definition, and a consolidated canonical environment schema while leaving existing model selection unchanged until the coordinated crossover.

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the canonical `site` and `publishing` bundle definitions, including deterministic dashboard routing, publishing defaults and instructions, bundle-owned eval exclusions, and a parallel explicit personal-posture fixture. Existing model selection remains unchanged until the coordinated crossover.

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the canonical `team` bundle with shared-memory and topic posture, model-neutral team instructions, member-scoped trusted write policies, and explicit Admin-only delete, extract, and publish defaults. Add a parallel instance-owned team fixture and structural Relay migration characterization without changing legacy model registration.

- [#73](https://github.com/rizom-ai/brains/pull/73) [`e1b4422`](https://github.com/rizom-ai/brains/commit/e1b442233e18215f096ea4d758947761ffb4b89c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prepare the clean brain-model crossover without activating it: add deterministic model/preset migration previews, explicit recipe expansion, a typed canonical model subpath, dormant runner/registry/packed-consumer support, and an opt-in next-schema migration preview for hosted desired state. Legacy runtime and ops loaders remain the only active paths until the coordinated crossover.

### Patch Changes

- [#73](https://github.com/rizom-ai/brains/pull/73) [`9c4150b`](https://github.com/rizom-ai/brains/commit/9c4150bedd802edb402ccac361a7348fc19f061c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden canonical sync routing, projection-owned summary safety, and argument-scoped negative evaluation assertions.

## 0.2.0-alpha.243

### Patch Changes

- [`84d70d7`](https://github.com/rizom-ai/brains/commit/84d70d7dfb222a3fd9223a45d13335da0d25ccf5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Unwrap `ZodDefault` when deriving section template field mappings. Fields authored as `z.string().nullable().default(null)` (as in `@rizom/site-rizom-ai`) threw at plugin-init time, which took down the whole site-package plugin and dropped every custom section from the build with missing-template warnings.

## 0.2.0-alpha.242

### Patch Changes

- [`97cb22d`](https://github.com/rizom-ai/brains/commit/97cb22d1702edeee99aa8a08356dc1a97f9bba2e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix site sections rendering empty when a query omits an optional value. Section content must be a JSON document, but the requirement was enforced only at the end of the build pipeline, so a schema declaring `.optional()` produced an explicitly-`undefined` property that the gate rejected by dropping the section with a warning. The blog and agent-discovery datasources returned `baseUrl: query.baseUrl`, and no first-party site sets `baseUrl`, so `writing/essays` and `network/directory` rendered empty on every build.

  Section and template schemas now model absence as `null`, template and datasource output is bound to JSON-object types so a non-JSON schema fails to typecheck, and the frontmatter writer drops `null` alongside `undefined` so authored markdown still round-trips as written.

## 0.2.0-alpha.241

### Minor Changes

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Retire the standalone Discord interface. `chat` is now the single chat transport for Rover, Ranger, and Relay, covering both Discord and Slack through the Chat SDK, and the Discord adapter wires itself up from `DISCORD_BOT_TOKEN`, `DISCORD_PUBLIC_KEY`, and `DISCORD_APPLICATION_ID`.

  **Breaking for instances that configured `plugins.discord`.** The interface id `discord` no longer exists; move its settings under `plugins.chat.adapters.discord` and supply the two additional credentials, which the Chat SDK adapter requires:

  ```yaml
  plugins:
    chat:
      adapters:
        discord:
          botToken: ${DISCORD_BOT_TOKEN}
          publicKey: ${DISCORD_PUBLIC_KEY}
          applicationId: ${DISCORD_APPLICATION_ID}
  ```

  Permission rules and space selectors are unaffected — messages still arrive under the `discord:` namespace. Relay also declares the chat env vars for the first time, so its generated `env.schema.template` and `secrets push` candidates now include the Discord and Slack credentials it was already using.

### Patch Changes

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Let a brain definition select its profile kind. `profileKind` could previously only be set through an instance's `kind:` override, so no shipped brain selected one and the anchor profile always fell back to the base field schema. Rover's onboarding playbook writes `role` and `expertise`, and its starter content ships `expertise`, `currentFocus`, and `availability` — all kind-owned fields — so the persist validator rejected them and directory sync quarantined the profile. Rover now selects `professional`, Relay `team`, and Ranger `organization`; an instance `kind:` still wins. Also drops the `starterIdentity.anchorKind` config the three brains passed, which the profile plugin's schema silently discarded.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bring the chat interface to parity with the standalone Discord interface: a Discord speaker linked to a brain account now gets that account's permission level and anchor flag (with revoked bindings denied outright rather than falling back to permission rules), and unmentioned traffic in a configured space is captured into the space conversation without spending an agent turn.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a `dashboard` namespace to the plugin context so widgets register with `context.dashboard.registerWidget({ ... })` instead of addressing the message channel by hand. The namespace supplies `pluginId`, so a widget can no longer register under another plugin's id.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove the `@rizom/brain/themes` subpath export. It existed so a standalone site repo could call `composeTheme` itself; that consumer (`apps/mylittlephoney`) is deprecated and no theme needs it — a theme is a CSS string, and the shell prepends the shared base when the brain resolves. The function is now internal to `@brains/theme-base` and named `withThemeBase`, which says which base it adds.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Converge the entity media attachment providers on shared factories. `@brains/media-page-composer` gains a `renderPrintablePdf` primitive alongside `renderOgImagePng` plus `createOgImageProvider`/`createPrintableProvider`, and the blog OG image provider moves off its hand-rolled temp-dir/server/screenshot path onto the shared pipeline it had drifted away from.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove the singleton accessors from every shell-owned service. Services are constructed by the shell's layer graph and handed to their consumers, so `getInstance`, `resetInstance`, and `static instance` carried process-global state that outlived shutdown for no benefit. `EntityService` now requires the `entityRegistry` option instead of silently reaching for a global registry, and `brain operate` reports a boot that returns no brain rather than falling back to a global shell.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Extract the runtime-state status engine that directory-sync and site-builder each hand-rolled into `SerializedStatusStore` in `@brains/plugins`, on top of a shared `SerialQueue`. Fixes a latent race in site-builder's startup reconciliation, which read and wrote its status document outside the write queue and so could clobber a concurrent build mutation.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Share the shell's plugin AI namespace between entity and service contexts, and give the scoped service layers (entity-service, job-queue, conversation-service, runtime-state) one `scopedServiceLayer` helper instead of four hand-built acquire/release nestings.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix status badges rendering dark in light mode on rizom-themed sites. Both rizom brand themes declared the dark status palette at `:root`, which matches in both modes, so `.bg-status-*` / `.text-status-*` resolved to dark colours even with `data-theme="light"`. The palette now lives once in `@brains/theme-base`, keyed by `[data-theme]`, and the themes keep only genuine deltas.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `buildThemePackage` to `@brains/build-tools` so theme packages share one publish-artifact builder, and drop the `@theme inline` declarations the rizom brand themes restated verbatim from `@brains/theme-base`. The composed CSS is unchanged — verified by compiling both themes through the real Tailwind pipeline before and after.

- [`7f5c45f`](https://github.com/rizom-ai/brains/commit/7f5c45f4cac4556fdd2abcb939b48f1a76adbe62) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a shared `WidgetCard` shell to `@brains/ui-library` so dashboard widgets stop repeating their panel, title row, and empty state, and make `@rizom/ui` depend on `@brains/ui-library` instead of carrying byte-copies of `cn` and `renderHighlightedText`.

## 0.2.0-alpha.240

### Patch Changes

- [`b2e45ab`](https://github.com/rizom-ai/brains/commit/b2e45ab653f68fb995821e84143d3be39e9a8dd5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **LICENSE CHANGE.** The repository has moved from Apache-2.0 to a split licensing model. From this release on, `@rizom/brain` and `@rizom/ops` are licensed **AGPL-3.0-only**, while `@rizom/ui` remains **Apache-2.0** as part of the SDK/interface surface. Plugins, themes, and site packages built against the Apache-licensed interfaces (including type imports from `@rizom/brain`) are not considered derivative works of the runtime and may be licensed however their authors choose. Versions published before this release remain available under Apache-2.0.

## 0.2.0-alpha.239

## 0.2.0-alpha.238

## 0.2.0-alpha.237

## 0.2.0-alpha.236

### Patch Changes

- [`4d9a36b`](https://github.com/rizom-ai/brains/commit/4d9a36b618782071c8fe3c685907fbd4767c34da) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make `brain auth reset-passkeys --yes` atomically clear passkeys, WebAuthn challenges, sessions, authorization codes, refresh tokens, and global setup links from `auth.db` while preserving users, OAuth clients, signing keys, and untouched legacy backup files.

- [`9655faf`](https://github.com/rizom-ai/brains/commit/9655faf210917e322ce2bdce0a95adaabd816a8d) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Replace the standalone Email Resend service with an outbound-first Email message interface. Email now owns its channel descriptor and configured Resend provider, Notifications remains channel-agnostic, channel registration is restricted to message-interface plugins, and brain configuration uses `plugins.email`; existing `plugins.email-resend` configuration must be renamed.

## 0.2.0-alpha.235

## 0.2.0-alpha.234

## 0.2.0-alpha.233

## 0.2.0-alpha.232

## 0.2.0-alpha.231

## 0.2.0-alpha.230

## 0.2.0-alpha.229

## 0.2.0-alpha.228

## 0.2.0-alpha.227

### Minor Changes

- [`fa8e4eb`](https://github.com/rizom-ai/brains/commit/fa8e4eb3a237aaec54eeeb815f68e792d3a1715b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist exact interface grants and Anchor bindings in private auth runtime storage, seed declarations only on first initialization, make connected accounts authoritative, keep the no-login channel allowlist out of the person-centered Admin console, and provide explicit access-only CLI recovery.

### Patch Changes

- [`219e273`](https://github.com/rizom-ai/brains/commit/219e27392f7322ba3349c8d234e42f537d02aa6e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move the authenticated `/account` UI out of auth-service into a dedicated account console plugin. Keep session-derived account APIs in auth-service while giving self-service the shared console shell, climate, route-derived navigation, responsive React UI, and bundled runtime asset.

- [`f7b3500`](https://github.com/rizom-ai/brains/commit/f7b350042c5bbcd6c5a43016d25e95e35ea3bfed) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Separate Admin authorization from Anchor ownership. Permission roles now use only `admin`, `trusted`, and `public`; a generated auth migration converts historical role rows and persists one person-or-collective brain Anchor. Principals expose `isAnchor` independently, personal Anchors must remain active Admins, collective brains can be run by any active Admin, and last-active-Admin protection stays atomic. Propagate both facets through authenticated and configured A2A, evaluation, chat, Discord, MCP, CLI, web-chat, action, tool, confirmation, and model-instruction contexts.

  Finish the standalone Admin console target model with an Anchor ownership card, Admin/Anchor member facets, profile and optional peer-brain sections, responsive roster/detail layouts, typed Anchor mutations, and a console-local TanStack Query cache with targeted mutation invalidation.

- [`500a6dc`](https://github.com/rizom-ai/brains/commit/500a6dc284a590e1e9bb6af9fa0995332eeb8c58) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the Admin-only People section in the standalone Admin console and migrate browser authentication from legacy operator terminology to role-aware auth sessions. Existing session rows and legacy browser cookies remain compatible through an explicit, release-gated migration window. Legacy dashboard `needsOperator` registration inputs remain accepted and normalize to `needsAttention`.

- [`7d18545`](https://github.com/rizom-ai/brains/commit/7d18545696fc5dd3908107cbeecc9bfdc2f17655) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Declare Anchor profile flavor in brain configuration, project person/team/organization into auth runtime ownership, remove runtime Anchor mutations, and resolve Admin-console names and CMS links from profile entities.

- [`ac0a860`](https://github.com/rizom-ai/brains/commit/ac0a86019965195895ac801f5d89599722062b7a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fold the account console into the admin package as a second plugin and browser bundle. Admin and account are two surfaces over the same people domain, so they now share one package, the detail-layout primitives, and one stylesheet, while keeping separate plugin registrations, admission levels, routes, and JS bundles — a non-admin browser still never downloads the admin SPA.

- [`5c1bed1`](https://github.com/rizom-ai/brains/commit/5c1bed1134f92701f4ead9b25a6f432cd208ac29) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Introduce stable person subjects for auth users and normalized canonical identity claims with independent assertion and verification evidence. Align auth persistence with generated Drizzle Kit migrations and a release-gated, row-preserving bridge for pre-Drizzle databases. Add access-neutral links between local people and independent external peer brains, including atomic peer-first invitations and existing-account linking, without inherited roles, identity claims, or attribution. Because the former representation model never shipped outside the feature branch, replace it through a clean generated schema correction rather than a historical data-copy transform or permanent dual-read path.

  Replace the unreleased My agents and representation-consent flow with the permanent Overview, Members/People, Invitations, and Audit Admin sections. Show passkeys under Sign-in, verified human-facing email and Discord under Connected channels, and optional external peers as a separate account facet. Keep hosted members without peers profileless, retain CMS ownership of the Anchor profile, omit internal IDs and generic Advanced identity tooling, expose actor-attributed audit events through an Admin-only endpoint and plain-language viewer, and bridge approved directory peers into the Admin invitation flow. Keep the monitoring dashboard free of management UI and expose Admin through route-derived console navigation and the Admin-gated command palette.

  Harden the internet-facing OAuth flow by rejecting suspended-user sessions at both authorization endpoints, returning MCP bearer claims plus the active principal from one JWT verification, requiring client-bound revocation, applying per-caller and runtime-wide bounds to open dynamic registration, and pruning stale unconsented clients at startup and on supervised maintenance. Deprecate ambiguous identity-resolution projection in favor of explicit resolved, denied, or unbound access results; bulk-load the Admin roster without per-user query fan-out; avoid duplicate browser-session resolution in web chat; preserve hash-only setup-delivery dedupe per recipient; centralize legacy imports, private mutation guards, safe error projection, mutation feedback, and persisted SHA-256 encodings; and retain exact private identity reconciliation without exposing canonical provider subjects.

## 0.2.0-alpha.226

## 0.2.0-alpha.225

### Patch Changes

- [`0e83b5c`](https://github.com/rizom-ai/brains/commit/0e83b5c85b2f60d3659b06333ad8ae8bc68178cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Canonicalize anchor kinds as `person | team | organization`, move kind-aware profile fields into the shared profile capability, add deterministic safe agent aliases with bounded context-generated characters and strict legacy-default backfill, add the singleton style-guide entity for data-driven voice and visual generation, and let site metadata select whether a site represents the brain or its anchor.

- [`b0001fb`](https://github.com/rizom-ai/brains/commit/b0001fb102c030855586d92c4abef67004ae7987) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Move optional semantic profile kind selection into `brain.yaml`, derive a closed structural category through an app-scoped finalized registry, validate profile persistence with the selected kind schema, and publish the new `{ kind, category }` A2A and ATProto card contract.

## 0.2.0-alpha.224

## 0.2.0-alpha.223

## 0.2.0-alpha.222

### Patch Changes

- [#70](https://github.com/rizom-ai/brains/pull/70) [`4943d79`](https://github.com/rizom-ai/brains/commit/4943d79ecf4abefd4cf79a38a526e203ea32064a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refresh known ATProto agent cards from a daily recurring check, preserving local relationship metadata while updating remote-owned snapshots and centralizing domain message-channel constants.

## 0.2.0-alpha.221

### Patch Changes

- [#68](https://github.com/rizom-ai/brains/pull/68) [`5b7f0b5`](https://github.com/rizom-ai/brains/commit/5b7f0b5b0ea7586647d2c3bd98f69b78a4ad0bd6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align preview URL topology across runtime metadata and fleet deployment. Dedicated domains use `preview.<domain>`, while direct sites under the shared `rizom.ai` parent use `<site>-preview.rizom.ai` so both hosts remain covered by one-level wildcard TLS.

## 0.2.0-alpha.220

### Patch Changes

- [`470e240`](https://github.com/rizom-ai/brains/commit/470e2401c8cb87f27c464b840e26532098fedb9c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make topic source selection default-open with an excludeEntityTypes blacklist, add a secondary source role for discounted minting, remove model-level source allow-lists, and allow public notes to mint topics by default.

## 0.2.0-alpha.219

## 0.2.0-alpha.218

### Patch Changes

- [#66](https://github.com/rizom-ai/brains/pull/66) [`b840046`](https://github.com/rizom-ai/brains/commit/b8400466c02fa2c4b8b671a0467bea7a9577eab1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add a public Rover site/theme pair for the hosted external-package canary. The site uses only the documented `@rizom/brain/site` contract and ships a deterministic well-known marker; the signal theme composes the default theme with a high-contrast, light/dark instrument-panel visual system.

  Preserve the real personal/professional site plugin instances returned by `@rizom/brain/site` so externally authored packages retain required runtime lifecycle methods. Align the Chat SDK and all adapters on 4.34 to keep their private nominal types compatible during the release checks.

## 0.2.0-alpha.217

## 0.2.0-alpha.216

## 0.2.0-alpha.215

### Patch Changes

- [`36bbb02`](https://github.com/rizom-ai/brains/commit/36bbb026b64734c099ea39853b1922208b73a6fb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Avoid exposing internal ground/source-kind class names in the knowledge map DOM; render quiet background marks as source context.

## 0.2.0-alpha.214

### Patch Changes

- [`7c26353`](https://github.com/rizom-ai/brains/commit/7c263531813efa805b40010b5c3e106cf312d681) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Simplify the knowledge map legend to topics, sources, and published work so the widget no longer exposes internal source-type jargon.

## 0.2.0-alpha.213

### Patch Changes

- [`0da54ac`](https://github.com/rizom-ai/brains/commit/0da54ace0708e3f5236ac76a598f8201504fbf9b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Remove the confusing unfiled knowledge map highlight and keep unassigned evidence styled by its normal entity kind.

## 0.2.0-alpha.212

## 0.2.0-alpha.211

### Patch Changes

- [`320061d`](https://github.com/rizom-ai/brains/commit/320061d6b494a66d57f3b1fa41b8c7dd68b1b50c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Finish aligning the knowledge map renderer with the latest cartographic mock labels, semantic links, unfiled callouts, and legend treatment.

## 0.2.0-alpha.210

### Patch Changes

- [`a067fc5`](https://github.com/rizom-ai/brains/commit/a067fc55548595d8f057774c97278c583cc5cf01) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align the knowledge map dashboard widget with the proximity-field visual treatment and remove hardcoded color fallbacks from its map styles.

## 0.2.0-alpha.209

### Patch Changes

- [`9e3fe42`](https://github.com/rizom-ai/brains/commit/9e3fe420c252e1aecb929fc94872bd50f39b9adf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add generic projection source roles to entity type configuration and make topic extraction use role-based source authority policies instead of package-specific entity type defaults.

## 0.2.0-alpha.208

### Patch Changes

- [`6b03c83`](https://github.com/rizom-ai/brains/commit/6b03c836ff153b56b52a37bf7198f4a22d032052) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Enforce the topic soft ceiling when semantic merge synthesis says an incoming topic is distinct, preventing corpus rebuilds from minting topics past the calibrated ceiling.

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

### Patch Changes

- [#59](https://github.com/rizom-ai/brains/pull/59) [`e52ca13`](https://github.com/rizom-ai/brains/commit/e52ca13cf888013687734af3bb39469859d4e23c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add shell-owned recurring checks with deterministic UTC staggering, a shared Effect test clock, cooperative cancellation, startup catch-up, bounded retries, condition-based alert deduplication, and notification delivery. Agent discovery now scans peer directories daily, while generated Rover and fleet configuration reuse the onboarding recipient for recurring alerts.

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

### Patch Changes

- [`457e95f`](https://github.com/rizom-ai/brains/commit/457e95f38476ef5fdc2b676ae83153de6be66599) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Themes become independently published npm packages, completing the
  published-package model for brain.yaml: `@rizom/theme-default` (the editorial
  base) and `@rizom/theme-rizom-ai` (the consolidated rizom.ai theme, depending
  on the base so fixes flow via npm resolution) publish dist-only artifacts with
  their CSS inlined. The brain entrypoint registers `@rizom/theme-default` and
  keeps a `@brains/theme-default` alias for pre-rename brain.yaml files; hosted
  deployments install `@rizom/*` theme refs next to the brain instead of
  requiring themes to be bundled into a brain release.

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

### Patch Changes

- [`643847f`](https://github.com/rizom-ai/brains/commit/643847fb9ae8298fdc501da9381129c528064c03) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Isolate MCP chat conversations by verified caller and return an opaque conversation handle for explicit follow-ups and confirmations. Authenticated HTTP transports now forward their verified subject into MCP tool context instead of allowing client metadata or a shared fallback identity to collapse unrelated sessions together.

## 0.2.0-alpha.154

### Patch Changes

- [`a7f257b`](https://github.com/rizom-ai/brains/commit/a7f257bfbfd8947d63a0b6d9aefef698c799cdcc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix A2A request signing across local and deployed instances. Local callers no longer send signatures with unreachable loopback key URLs, while deployed receivers verify signatures against the public forwarded URL instead of their internal reverse-proxy URL.

## 0.2.0-alpha.153

### Patch Changes

- [`c3c816d`](https://github.com/rizom-ai/brains/commit/c3c816d4cfa909aab95e4c520695d3a37fdac563) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Use an OpenAI-compatible email regex in Buttondown tool input schemas so configured newsletter tools no longer invalidate every tool-bearing agent request under Zod 4.

## 0.2.0-alpha.152

## 0.2.0-alpha.151

### Patch Changes

- [#55](https://github.com/rizom-ai/brains/pull/55) [`07f7f45`](https://github.com/rizom-ai/brains/commit/07f7f45f2671cfca411f1b2210bf895b47f9cf42) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix conventional `src/site.ts` overrides that structurally match a plugin-less site package so they merge with the brain model's base site and preserve its runtime plugin and templates.

## 0.2.0-alpha.150

## 0.2.0-alpha.149

## 0.2.0-alpha.148

## 0.2.0-alpha.147

## 0.2.0-alpha.146

## 0.2.0-alpha.145

### Patch Changes

- [`34bf814`](https://github.com/rizom-ai/brains/commit/34bf814558ae017cc5d9f70aba9f3bbcbc6093e6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow Rover instances to opt into site-content for hosted Rizom site packages.

## 0.2.0-alpha.144

### Patch Changes

- [`4b939fc`](https://github.com/rizom-ai/brains/commit/4b939fcf6fe66e2a2daf2721ab765ae4dae878ee) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restructure the dashboard into a tabbed operator console. Widgets now declare required dashboard groups that derive visible tabs, the Overview renders vitals and group digest cards, the System tab owns runtime/endpoints/status cards, and first-party widgets provide group/digest metadata for the new layout.

## 0.2.0-alpha.143

## 0.2.0-alpha.142

### Minor Changes

- [`42c4bbf`](https://github.com/rizom-ai/brains/commit/42c4bbf5bed121c3c7b5d8c118c1b324b010e447) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Expose the AT Protocol registry as an opt-in Rover capability so rizom.ai can migrate from Ranger while preserving canonical protocol registry routes.

- [`442a843`](https://github.com/rizom-ai/brains/commit/442a843b07b0ee90a7332df86fc56bc8fb15db37) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Allow docs.rizom.ai to run on Rover by making the docs capability opt-in on Rover, letting hosted user config render additional `add:` capabilities, and installing selected `siteOverride.package@version` refs into hash-tagged rover-pilot fleet images.

### Patch Changes

- [`08fca47`](https://github.com/rizom-ai/brains/commit/08fca474be4f558b6de89b4ee53dcf690db914b2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Use the shell returned by the in-process booted app when invoking built-in CLI tools so installed-package site builds run against the initialized brain instead of a fresh singleton shell.

## 0.2.0-alpha.141

## 0.2.0-alpha.140

### Patch Changes

- [`f30d603`](https://github.com/rizom-ai/brains/commit/f30d603ef2384df63381227754f8178ef6b88a06) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Tech-debt sweep: dashboard CSS extracted to a real stylesheet; deploy scaffolding forks (push-target, run-subprocess, push-secrets, ssh-key-bootstrap) consolidated into @brains/deploy-support with drift-guard tests; atproto-contracts split into modules with the @brains/plugins dependency removed; hackmd, notion, plugin-examples, and mcp-bridge plugins deleted (zero consumers).

## 0.2.0-alpha.139

## 0.2.0-alpha.138

## 0.2.0-alpha.137

## 0.2.0-alpha.136

## 0.2.0-alpha.135

### Patch Changes

- [`37db2bc`](https://github.com/rizom-ai/brains/commit/37db2bc759e606f42efacedd70056e9c2f440a4e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix Discord approval interactions so approve/decline buttons are removed after a response, and deliver generated image artifacts as native Discord files after approved generation actions.

## 0.2.0-alpha.134

### Patch Changes

- [`0738da5`](https://github.com/rizom-ai/brains/commit/0738da59cef4005980bc896a9d6453979fa53348) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stabilize system_generate flows by normalizing model-authored generation operation arguments, preserving publish state during generated updates, and tightening related Rover tool invocation coverage.

## 0.2.0-alpha.133

## 0.2.0-alpha.132

### Patch Changes

- [`d70659e`](https://github.com/rizom-ai/brains/commit/d70659ede3ab9247dd8f777a52494073d76c04af) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make confirmed `agent_connect` save verified A2A contacts as approved immediately so users do not need a separate approval step before future calls.

- [`9988510`](https://github.com/rizom-ai/brains/commit/998851097b1606786e0b14a0ef3d2c606fbf08ea) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Split durable content generation into explicit generation tool flows so create/update/save paths can distinguish persisted user content from generated document and image artifacts.

## 0.2.0-alpha.131

### Patch Changes

- [`863421c`](https://github.com/rizom-ai/brains/commit/863421ca34a0e9699133d655ffedd5c1f81ea107) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make Rover's A2A agent tools available to trusted users: trusted users can connect/verify agent directory contacts and call exact-domain agents, while public users still cannot access these external agent tools. Also tighten failed remote-agent call guidance so failures do not imply the agent was saved or connected.

- [`2f0854e`](https://github.com/rizom-ai/brains/commit/2f0854ee0e76e2dcef0f8f356d26d034821b8b76) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix web-chat upload follow-ups so singular references such as “the uploaded image” and “the uploaded PDF” resolve to the newest matching live upload, and hydrate prior PDF uploads for read-only summaries even when a prior assistant response is also saveable.

## 0.2.0-alpha.130

### Minor Changes

- [`6102438`](https://github.com/rizom-ai/brains/commit/6102438752ec2419d14dfa0893230be9de44d41c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - **Breaking (plugin API):** `EntityAdapter` now requires a `purpose: string` — one declarative sentence describing what the entity type is. Any plugin that defines an adapter (via `BaseEntityAdapter`'s config or an `EntityAdapter` object literal) must add `purpose` or it will not compile.

  System instructions now render the available entity types from each adapter's `purpose` instead of hardcoded "phrase → entityType" example mappings, so the model selects `entityType` from what each type is for. Migration: add `purpose: "<one sentence>"` next to `entityType` in your adapter config.

## 0.2.0-alpha.129

## 0.2.0-alpha.128

### Patch Changes

- [`4f3d7c6`](https://github.com/rizom-ai/brains/commit/4f3d7c6661630b5a346a8402cba2de81e4e1aff7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Release the canonical `system_create.source` flow so Rover routes direct creates, uploads, and prior-response saves through the preferred source union while preserving legacy compatibility.

## 0.2.0-alpha.127

### Patch Changes

- [`1cf5d7c`](https://github.com/rizom-ai/brains/commit/1cf5d7c57579db6d9dd4a4a58f4efb78624c3e4c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fail closed for public delete requests through the system delete tool before entity lookup, and report git-backed directory sync requests as queued background work.

## 0.2.0-alpha.126

## 0.2.0-alpha.125

## 0.2.0-alpha.124

## 0.2.0-alpha.123

## 0.2.0-alpha.122

### Patch Changes

- [`b7a7514`](https://github.com/rizom-ai/brains/commit/b7a7514888373df93c9a2f12fb2bcadaad7aa924) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add core-preset Rover eval runner, tool coverage reporting, and permission matrix eval coverage.

## 0.2.0-alpha.121

### Patch Changes

- [`5180476`](https://github.com/rizom-ai/brains/commit/51804769182a88a9f7091c0504bf49dbc097a57a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix saved-agent routing for documentation brains and follow-up requests. Exact saved agent ids such as `docs.rizom.ai` now route through A2A instead of local-memory or save-first fallbacks, A2A failures are surfaced directly rather than answered from local docs, and bare affirmative follow-ups after a save-first refusal correctly save the referenced agent.

- [`ee61e5a`](https://github.com/rizom-ai/brains/commit/ee61e5a660e688f4df04abe075dc02140ce13c69) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Increase first-passkey setup link validity to 24 hours by default and add `auth-service.setupTokenTtlSeconds` for deployments that need a custom setup-token lifetime.

- [`5180476`](https://github.com/rizom-ai/brains/commit/51804769182a88a9f7091c0504bf49dbc097a57a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix uploaded-file action routing. Summarizing uploaded PDFs is now read-only and no longer creates notes or asks for confirmation, suggested Save document/Save image actions preserve the raw upload as document/image entities, and direct creates use deduplicated ids so duplicate titles do not fail with raw database errors.

## 0.2.0-alpha.120

## 0.2.0-alpha.119

## 0.2.0-alpha.118

### Patch Changes

- [`78171a4`](https://github.com/rizom-ai/brains/commit/78171a49698a9248fe12ceae6d8f45a5e5cc8b97) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix web-chat upload follow-ups so prior image uploads are rehydrated as native vision inputs, avoid generated-image copy for uploaded image saves, and clean completed confirmation text.

## 0.2.0-alpha.117

### Patch Changes

- [`fc3b669`](https://github.com/rizom-ai/brains/commit/fc3b669daa7d38097adf79b334451d69888ba1d5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Release current mainline fixes and UI updates: explicit durable-write confirmation coverage, richer web-chat stream parts, improved Rover agent/publish routing, and associated eval/test/doc cleanup.

## 0.2.0-alpha.116

## 0.2.0-alpha.115

## 0.2.0-alpha.114

## 0.2.0-alpha.113

### Patch Changes

- [`7f9c3b1`](https://github.com/rizom-ai/brains/commit/7f9c3b191ee9d3979ec1bd922ef20664050bb783) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align PDF carousel inline emphasis with HTML deck styling by rendering italic markdown emphasis in the deck accent color.

## 0.2.0-alpha.112

### Patch Changes

- [`c6c7df5`](https://github.com/rizom-ai/brains/commit/c6c7df529c7fe7b23680934ce3dc1b1c1f4ae4f5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Prevent generated document artifacts from creating oversized MCP tool names. Document IDs derived from dedup keys are now bounded with a short deterministic hash suffix instead of embedding full content hashes, and the entity-detail MCP resource template no longer enumerates every entity instance as a discoverable resource.

## 0.2.0-alpha.111

### Patch Changes

- [`61d6fb4`](https://github.com/rizom-ai/brains/commit/61d6fb44d3b3efaef89c8c4de9736e13f0486d2f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Consolidate content-pipeline publishing through provider-mode execution and add publish asset reconciliation for generated assets such as blog OG images. Published posts now enqueue missing publish assets after publish or published entity updates, and the content pipeline exposes an ensure-assets tool for backfills.

## 0.2.0-alpha.110

## 0.2.0-alpha.109

### Patch Changes

- [`b2c3550`](https://github.com/rizom-ai/brains/commit/b2c355029c06de6368e70d1832be39c084a276a7) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Release ATProto smoke credential wiring after the previous alpha version bump: Rover reads the app password from `ATPROTO_APP_PASSWORD`, rover-pilot user config owns the public ATProto identifier, and ops encrypts/deploys only the per-user ATProto app password.

## 0.2.0-alpha.108

### Patch Changes

- [`92ce0bd`](https://github.com/rizom-ai/brains/commit/92ce0bd672d2d2e6fabb206b78a884dbc23e3663) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add ATProto brain-card discovery event contracts, revise `ai.rizom.brain.card` to the nested brain identity plus minimal anchor snapshot shape, serve conventional/configured brain and anchor `did:web` documents, default omitted brain/anchor DIDs from the site host, include ATProto in Rover core, add a bounded `atproto_discover_brain_cards` candidate-read tool, and handle discovered cards by creating reviewable agents or enriching existing approved agents with signed card metadata.

## 0.2.0-alpha.107

### Patch Changes

- [`037da1a`](https://github.com/rizom-ai/brains/commit/037da1a1c75376a0eedc1f7c6cfebfc4fd73303b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden OG image rendering: omit the social-preview meta tag when an image would only resolve to an unusable data: URL, render OG images only via the explicit source-attachment path (a plain prompt is always a normal cover-image request), and replace the source-image render's delete-then-create with an in-place update so a failure can't leave an entity with no image. Also consolidate the per-entity OG image providers onto one shared render helper.

## 0.2.0-alpha.106

### Patch Changes

- [`0aede59`](https://github.com/rizom-ai/brains/commit/0aede594c9dcf6a9f67f3292085cecac86396a9c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Wire Rover CMS passkey login from `CMS_CONTENT_REPO_PAT`, include the variable in Rover env schemas, and avoid emitting a CMS auth base URL when no CMS login route is configured.

## 0.2.0-alpha.105

### Patch Changes

- [`dc9548c`](https://github.com/rizom-ai/brains/commit/dc9548cd2c015d3b751f791078ce5a1fb8213e39) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reuse recent web-chat upload refs for explicit follow-up requests, so asking to describe an already-uploaded image attaches the stored file to that model turn instead of requiring a reupload.

## 0.2.0-alpha.104

### Patch Changes

- [`67b8411`](https://github.com/rizom-ai/brains/commit/67b84110c7739898d14e11beb6a0b8e6de0a583f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add native file attachment support to the agent chat context so interfaces can pass binary attachments to model turns without embedding file bytes in stored conversation text.

- [`fb03560`](https://github.com/rizom-ai/brains/commit/fb03560cac461921cd823793e30cf1b1d0b47013) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Expand web-chat uploads to accept supported native file attachments and forward binary uploads to model turns as AI SDK file parts.

## 0.2.0-alpha.103

## 0.2.0-alpha.102

### Patch Changes

- [`94a25cc`](https://github.com/rizom-ai/brains/commit/94a25cc84c01805b6f9ac4d6cb50d403d8325fbc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Store internal entity-memory notes in assistant message metadata and inject them only into model history, keeping persisted assistant text clean for web-chat hydration.

## 0.2.0-alpha.101

### Patch Changes

- [`2b75d18`](https://github.com/rizom-ai/brains/commit/2b75d182d8b11e0b56b37451e1d605c8d071258a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Hide internal entity-memory notes from hydrated web-chat messages while preserving them in stored conversation history for agent follow-ups.

- [`c400d03`](https://github.com/rizom-ai/brains/commit/c400d0340edc5f04fa0d859013585d28607cbc09) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Persist generated artifact cards in conversation metadata and rehydrate them when web chat sessions are reopened, so generated image/document cards survive refreshes.

- [`2034f7e`](https://github.com/rizom-ai/brains/commit/2034f7ee15e7ba243be9e1eea283755f7b7cf9be) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Preserve generated image aspect ratios in web-chat attachment cards instead of cropping previews to a fixed card shape.

## 0.2.0-alpha.100

### Patch Changes

- [`83037ba`](https://github.com/rizom-ai/brains/commit/83037ba788c9b242a65d190f9ebcbdba480a22f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Treat image-targeted image generation requests as standalone image generation so plain prompts do not fail when a model supplies image target fields, and rebuild the local brain runtime before dev starts so web-chat card changes are not hidden by stale bundles.

## 0.2.0-alpha.99

### Patch Changes

- [`9947471`](https://github.com/rizom-ai/brains/commit/99474713f696828748311b64bd6c71cfac3f17ac) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Show generated images in web chat as structured attachment cards with operator-only image view/download routes, clarify standalone image generation so plain image requests do not incorrectly require a target entity, and avoid prompt-distilling generated image data URLs when regenerating image entities.

## 0.2.0-alpha.98

### Patch Changes

- Add AT Protocol semantic publishing, canonical Rizom lexicon contracts, and the opt-in ATProto registry capability for Ranger.

## 0.2.0-alpha.97

### Patch Changes

- [`a669988`](https://github.com/rizom-ai/brains/commit/a669988d7351efb1371412e55366c329dc848489) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix web chat live tool activity status in the published brain runtime. Tool invocation events now broadcast to all interface subscribers and are delivered before tool execution continues, so `/chat` can reliably show transient `Using <tool>…` status while tools run.

## 0.2.0-alpha.96

## 0.2.0-alpha.95

### Patch Changes

- [`13cbae4`](https://github.com/rizom-ai/brains/commit/13cbae42d91f6dac9f32db1d61b90f9091645d7f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refresh Rover eval A2A directory fixtures so saved brain contacts are keyed by anchor/contact name while preserving the remote brain name separately.

## 0.2.0-alpha.94

## 0.2.0-alpha.93

## 0.2.0-alpha.92

## 0.2.0-alpha.91

## 0.2.0-alpha.90

## 0.2.0-alpha.89

### Patch Changes

- [`101637d`](https://github.com/rizom-ai/brains/commit/101637d1ea3c0f1256ce37f671e3d37feb1d1769) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render bundled web chat Markdown with Streamdown, matching AI Elements behavior while preserving the Rizom chat styling.

## 0.2.0-alpha.88

## 0.2.0-alpha.87

## 0.2.0-alpha.86

### Minor Changes

- [`c9c6591`](https://github.com/rizom-ai/brains/commit/c9c65910be5accf101314a170f7ede8cd269ab0e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bundle the Brain web chat interface with Rover, including the `/chat` UI, AI SDK-compatible chat routes, confirmations, session switching, derived session titles, and package-owned web chat assets for published brain instances.

## 0.2.0-alpha.85

### Patch Changes

- [`0dab8eb`](https://github.com/rizom-ai/brains/commit/0dab8ebca6c0dd9cf8cd3d23e77071060bff369c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Include notifications and Resend email delivery in Relay presets so configured first-passkey setup emails are actually delivered.

## 0.2.0-alpha.84

### Patch Changes

- [`0421fcf`](https://github.com/rizom-ai/brains/commit/0421fcfce5bc85335022ecadd0d8b7682533f92c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Have Relay report its package version from package.json, matching Rover, so model status tracks the released runtime bundle instead of a stale hardcoded version.

## 0.2.0-alpha.83

### Patch Changes

- [`fe66c5b`](https://github.com/rizom-ai/brains/commit/fe66c5b16442b3467d829b7e4d92bc595344bec8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Return small media preview artifacts inline as base64 so remote MCP callers can inspect generated previews without server filesystem access.

## 0.2.0-alpha.82

### Patch Changes

- [`c498c4d`](https://github.com/rizom-ai/brains/commit/c498c4dd294d10c87ce594dbb1f52c66b6ea1665) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix LinkedIn PDF carousel publishing to use LinkedIn's native Documents API and versioned Posts API instead of the obsolete digital media document upload path.

## 0.2.0-alpha.81

### Patch Changes

- [`72643ca`](https://github.com/rizom-ai/brains/commit/72643ca93f112be2534e9aa8583b6e904f13600f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix Rover standalone scaffolding for first-passkey setup email delivery.

  `brain init` now wires Rover's `auth-service.setupEmail` and `email-resend` config to `SETUP_EMAIL_TO`, `SETUP_EMAIL_API_KEY`, and `SETUP_EMAIL_FROM`, includes those variables in generated env examples and env schemas, and passes all three through the shared Kamal deploy template. Varlock validation now fails before deploy when setup email delivery is configured but the required Resend/setup email variables are missing.

## 0.2.0-alpha.80

### Patch Changes

- [`89d4c32`](https://github.com/rizom-ai/brains/commit/89d4c32fbd13cddebe9ff9d5559919e604270c10) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Use the configured brain domain as the PDF carousel wordmark, falling back to the anchor profile name when no domain is configured.

## 0.2.0-alpha.79

### Patch Changes

- [`99b0c8c`](https://github.com/rizom-ai/brains/commit/99b0c8cee556c4975637c6e0d75ef1eef911f503) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ship PDF carousel media rendering in the published brain runtime: deck-owned carousel PDF attachments, Playwright/Chromium media capture, durable document support, LinkedIn document publishing, media preview tooling, and Docker/runtime bundling fixes for Playwright.

## 0.2.0-alpha.78

### Patch Changes

- [`5aa339d`](https://github.com/rizom-ai/brains/commit/5aa339d7da43876e0e641567fbf1414387ad440c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Make first-passkey setup emails configurable with product-specific onboarding copy, render Rover pilot onboarding copy in generated configs, and update the pilot user guide for the current passkey/OAuth core flow.

## 0.2.0-alpha.77

## 0.2.0-alpha.76

## 0.2.0-alpha.75

## 0.2.0-alpha.74

### Patch Changes

- [#5](https://github.com/rizom-ai/brains/pull/5) [`b104383`](https://github.com/rizom-ai/brains/commit/b104383d3a70e5f5f8852ef3116a6ab28ddff638) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Read `NODE_ENV` at container runtime instead of Bun bundle time so hosted deployments prefer public URLs when `NODE_ENV=production` is supplied by deploy configuration.

## 0.2.0-alpha.73

### Patch Changes

- [#4](https://github.com/rizom-ai/brains/pull/4) [`e900705`](https://github.com/rizom-ai/brains/commit/e90070555e140057860d5fc4a06d289f5e218640) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Send first-passkey setup email notifications after all plugins are ready so notification routing and email delivery subscribers can confirm delivery.

## 0.2.0-alpha.72

### Minor Changes

- [`e7e4205`](https://github.com/rizom-ai/brains/commit/e7e4205282726e6c092841bc4a4c9a6b9d35efdf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - `MCP_AUTH_TOKEN` is now a local-only override. Removed from the shared Kamal deploy template, the bundled brain-cli env schemas for rover/ranger/relay, and the rover pilot template. Rover deployments authenticate via OAuth/passkey through `auth-service`; existing operators using `MCP_AUTH_TOKEN` can still set it locally if needed.

## 0.2.0-alpha.71

### Patch Changes

- [`003099e`](https://github.com/rizom-ai/brains/commit/003099e298a2e75933ca60161658db024497f943) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render ContentArchive year-break headings upright so older archive years match the latest featured year treatment.

## 0.2.0-alpha.70

### Patch Changes

- [`55e5ca4`](https://github.com/rizom-ai/brains/commit/55e5ca404c10e24e4f511911fdf29ec1143f6970) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix ContentArchive year breaks so the first archived year after the featured latest item is rendered as a large year heading when it differs from the featured item's year.

## 0.2.0-alpha.69

### Patch Changes

- [`a44a686`](https://github.com/rizom-ai/brains/commit/a44a686b3ba1ce490e44b815666790c97d150f4c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Ship the current ContentArchive implementation in the bundled brain runtime.

  This includes the year-based archive rail typography refinement and the split between the visual archive label and paginated page title so generated archive pages keep stable headings while still rendering pagination metadata correctly.

## 0.2.0-alpha.68

### Patch Changes

- [`1642455`](https://github.com/rizom-ai/brains/commit/16424552b04fe04dab37654fe581c3995e54c887) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix dashboard light mode so plugin-owned surfaces consume light theme surface tokens instead of inverse/dark background tokens.

## 0.2.0-alpha.67

## 0.2.0-alpha.66

### Patch Changes

- [`c656221`](https://github.com/rizom-ai/brains/commit/c656221c4aafeee056c09b47d7fe2b2b63a27478) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align generated preview domains with origin certificate coverage by deriving them as `preview.<brain-domain>` for both apex and nested brain domains.

## 0.2.0-alpha.65

## 0.2.0-alpha.64

### Patch Changes

- [`3b10699`](https://github.com/rizom-ai/brains/commit/3b1069954e2baeb01b831cc8691e212e8bde7c3e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Expose the dashboard as a registered runtime endpoint/interaction so operator surfaces are discoverable through system status, and add Relay eval coverage for approved peer-brain A2A calls plus dashboard/CMS operator access.

## 0.2.0-alpha.63

### Patch Changes

- [`c2fc867`](https://github.com/rizom-ai/brains/commit/c2fc86767c490f7f449a3e5931f6af69822e9959) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Reconcile the public plugin entity-service contract with the runtime entity-service types. Public `IEntityService` now constrains entity generics to `BaseEntity`, `search` returns `SearchResult<T>[]`, and list/search request options use the canonical `ListOptions` and `SearchOptions` shapes.

  This is an alpha-phase breaking type tightening for external plugins that relied on unconstrained `<T = unknown>` entity-service generics.

## 0.2.0-alpha.62

### Patch Changes

- [`697394f`](https://github.com/rizom-ai/brains/commit/697394f96cf828eca5512cc06c2386b829276212) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Upgrade generated publish-image Docker actions to Node.js 24-compatible major versions.

## 0.2.0-alpha.61

### Patch Changes

- [`4a65833`](https://github.com/rizom-ai/brains/commit/4a65833f1d6380d4348bfdd547e7714c33a41621) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Upgrade generated deploy workflow checkout action to avoid Node.js 20 action runtime warnings.

## 0.2.0-alpha.60

### Patch Changes

- [`51b1535`](https://github.com/rizom-ai/brains/commit/51b153531c8f8e3afa8474be9489c39cf2addb48) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden generated deploy workflows by retrying Varlock resolution, masking resolved non-bootstrap values before exporting them to `$GITHUB_ENV`, preserving multiline values with heredoc syntax, and releasing stale Kamal deploy locks before deploy.

## 0.2.0-alpha.59

## 0.2.0-alpha.58

## 0.2.0-alpha.57

## 0.2.0-alpha.56

### Patch Changes

- [`e975b88`](https://github.com/rizom-ai/brains/commit/e975b88b5a917594b1b2cae9a762e346deb89b5a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Enable the built-in OAuth/passkey auth service in Relay presets so Relay-based deployments can use MCP OAuth instead of the deprecated static `MCP_AUTH_TOKEN` fallback.

## 0.2.0-alpha.55

### Minor Changes

- [`5f4b816`](https://github.com/rizom-ai/brains/commit/5f4b8168d39b45eeb58840a9503c42cea97ad44c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add the embedded Brain OAuth/passkey provider for MCP HTTP and operator sessions.

  Rover now includes `auth-service` by default, serves OAuth discovery/JWKS/protected-resource metadata, supports dynamic client registration and PKCE authorization-code flow, persists signing keys/clients/codes/sessions/passkeys/refresh tokens under runtime auth storage, and lets OAuth-capable MCP clients authenticate through browser/passkey login with the `mcp` scope.

  `MCP_AUTH_TOKEN` remains available as a deprecated static fallback. The CLI adds `brain auth reset-passkeys --yes` for local break-glass passkey recovery, onboarding docs now cover first-run `/setup`, and generated deploy templates persist `/app/data` so `./data/auth` survives redeploys outside `brain-data`.

## 0.2.0-alpha.54

### Patch Changes

- [`c99290b`](https://github.com/rizom-ai/brains/commit/c99290b0297672a79686568146ba918912805083) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix ecosystem section headline contrast in dark mode by explicitly using the active site heading token.

## 0.2.0-alpha.53

### Patch Changes

- [`123d311`](https://github.com/rizom-ai/brains/commit/123d311ca35caa8ec576a2ebf7db0ef8f0aec195) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix professional/default site rendering with shared Rizom ecosystem sections and deck views.
  - Align the header brand/wordmark with the same content edge used by professional homepage sections.
  - Expose default-theme compatibility tokens for shared Rizom UI fonts and accent colors so ecosystem text is color-correct in dark mode without local site shims.
  - Give presentation decks a reliable themed background fallback in dark mode.

## 0.2.0-alpha.52

## 0.2.0-alpha.51

## 0.2.0-alpha.50

### Patch Changes

- [`541d407`](https://github.com/rizom-ai/brains/commit/541d407f3141ec6b44d717def49db6c1129e9c0e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Update generated deploy workflows to run the current Varlock CLI, support Bitwarden-backed schemas with only `BWS_ACCESS_TOKEN` in GitHub Actions secrets, and keep `.env.schema` tracked by default.

## 0.2.0-alpha.49

### Patch Changes

- [`d543427`](https://github.com/rizom-ai/brains/commit/d543427d96795915a703008940350de1ef83c407) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add Bitwarden Secrets Manager support to `brain secrets:push` so operators can push local env-backed secrets to a conventionally named Bitwarden project and rewrite `.env.schema` with pinned Varlock Bitwarden references.

## 0.2.0-alpha.48

### Patch Changes

- [`14e74d9`](https://github.com/rizom-ai/brains/commit/14e74d997e92b7cdf32d55c4ab6782c328addee8) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `brain start --startup-check` for external plugin smoke tests. Startup-check mode loads configured plugins, runs `onRegister` and `onReady`, then exits without starting daemons or job workers and without requiring a real AI API key.

## 0.2.0-alpha.47

## 0.2.0-alpha.46

## 0.2.0-alpha.45

### Patch Changes

- [`823e2cb`](https://github.com/rizom-ai/brains/commit/823e2cba7631f4e10dfb00d9e6cd5d351f146907) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Redesign the personal site template with an editorial homepage/about layout, semantic theme colors, preserved post cover cards, sticky-footer CTA sections, and markdown italic tagline accents. Update the rover default test app to use the personal site template.

  Rework the default theme into a simplified Rizom-inspired editorial base and layer the full Rizom brand theme on top of it. Add shared theme-base support for font utilities, dark-surface text, sticky-footer body hygiene, and reusable hero/CTA decoration hooks.

## 0.2.0-alpha.44

## 0.2.0-alpha.43

## 0.2.0-alpha.42

## 0.2.0-alpha.41

## 0.2.0-alpha.40

## 0.2.0-alpha.39

### Patch Changes

- [`2dc037f`](https://github.com/rizom-ai/brains/commit/2dc037f9ef4925a1bb19d5d1dcc71d30f9223028) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix agent approval not sticking after directory-sync round-trip. `AgentAdapter.toMarkdown` now rebuilds the frontmatter from entity metadata on every write, so `system_update({ fields: { status: "approved" } })` produces disk markdown that matches the DB. Previously the stale `status: discovered` frontmatter stayed on disk, and the next import clobbered the DB back to discovered — causing agent calls to fail with "not approved yet" after a visibly successful approval.

## 0.2.0-alpha.38

### Patch Changes

- [`7ad4dca`](https://github.com/rizom-ai/brains/commit/7ad4dca2947e99f6fa03ad8f975db4b6e00261c0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix rover's agent-directory save and approval flow so explicit add/save requests create approved agent entries, approval follow-ups succeed more reliably, and regressions are covered by focused rover evals.

## 0.2.0-alpha.37

### Patch Changes

- [`d0970f6`](https://github.com/rizom-ai/brains/commit/d0970f692e232d12698ffef4e2aca1338205a013) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix published deploy scaffolding so both CLIs generate deploy files from the shared template source instead of stale package-local copies.

  This keeps standalone and rover-pilot scaffolds aligned with the shared deploy templates, including the persistent runtime mounts for `/data`, `/config`, and `/app/dist`.

## 0.2.0-alpha.36

### Patch Changes

- [`a2f0317`](https://github.com/rizom-ai/brains/commit/a2f03174796d3e0dfc968ef01ae23f9936ffd585) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix shared-host route registration so routes from interfaces registered after the webserver, such as A2A, are still available on production deploys.

  This restores endpoints like `/.well-known/agent-card.json` and `/a2a` in the no-Caddy shared-host deploy model.

## 0.2.0-alpha.35

### Patch Changes

- [`260df7b`](https://github.com/rizom-ai/brains/commit/260df7be333e6ff7fc7064ee48bdf2ed258c849c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Stabilize the agent-directory SWOT derivation flow by grounding it in clearer evidence cards and tighter two-pass refinement.

  This improves SWOT output quality by:
  - organizing owner skills and plausible network matches into explicit evidence cards
  - keeping strengths mostly anchored to the owner’s own skills
  - allowing external network capabilities to surface more naturally in weaknesses, opportunities, and threats
  - tightening refinement so final items stay tied to concrete draft themes
  - reducing vague capability labels in favor of clearer skill-based language

## 0.2.0-alpha.34

### Patch Changes

- [`1fd698f`](https://github.com/rizom-ai/brains/commit/1fd698f56637dd4d2e9a48bafbb89fce6d435db6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the publication pipeline dashboard widget so its status tabs work again, and move the pipeline card to the end of the dashboard widget stack.

  This follow-up update:
  - restores working pipeline tab switching in the dashboard renderer
  - keeps each tab compact with an internally scrollable list
  - preserves the calmer, denser pipeline presentation
  - renders the publication pipeline after the other secondary widgets

## 0.2.0-alpha.33

### Patch Changes

- [`584a247`](https://github.com/rizom-ai/brains/commit/584a2475b5ef1996447cd94ac8790c99ef2847ef) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Refine the publication pipeline dashboard widget so it is calmer, denser, and easier to scan.

  This updates the publication pipeline presentation in the brain dashboard with:
  - a cleaner status summary
  - better default stage selection
  - tighter, more readable item rows
  - clearer queued/failed state emphasis without over-styling

  The goal is to make the publication pipeline feel polished and operationally useful without changing pipeline behavior.

## 0.2.0-alpha.32

## 0.2.0-alpha.31

### Patch Changes

- [`bf3cfd2`](https://github.com/rizom-ai/brains/commit/bf3cfd215ca507c157d81a2fb4fa4827d841a15a) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Render list-style dashboard widgets correctly and add built-in Topics and Skills dashboard cards so topic and skill summaries show up in the brain dashboard.

## 0.2.0-alpha.30

## 0.2.0-alpha.29

## 0.2.0-alpha.28

## 0.2.0-alpha.27

### Patch Changes

- [`2523c7d`](https://github.com/rizom-ai/brains/commit/2523c7d055f81675336d135fb190a807a6ff0d30) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix CMS config delivery for `/cms`, align base-note CMS config with Sveltia's `.md` format expectations, and update rover test apps so local CMS routes boot without noisy git-sync startup failures.

## 0.2.0-alpha.26

## 0.2.0-alpha.25

## 0.2.0-alpha.24

### Patch Changes

- [`22cb36f`](https://github.com/rizom-ai/brains/commit/22cb36f8b843b09f8ff82a3ba569cd16b0865aa0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add Bun setup to the generated standalone deploy workflow and reconcile older extracted deploy workflows that already use `bun`-based deploy scripts but were missing the required GitHub Actions Bun installation step.

## 0.2.0-alpha.23

### Patch Changes

- [`9a6c51c`](https://github.com/rizom-ai/brains/commit/9a6c51ce14682de27ee8acde944106ba2d33b73c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Broaden standalone publish workflow reconciliation so `brain init --deploy` upgrades older extracted `publish-image.yml` files to target the standalone Docker stage instead of leaving stale image builds behind.

## 0.2.0-alpha.22

### Patch Changes

- [`032b7c8`](https://github.com/rizom-ai/brains/commit/032b7c841a7d82586a7259a4ab52f09f95ad46ab) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Broaden standalone deploy workflow reconciliation so `brain init --deploy` upgrades older extracted deploy workflows to the current script-based shared-host scaffold instead of leaving stale inline workflow logic behind.

## 0.2.0-alpha.21

### Patch Changes

- [`a031b3f`](https://github.com/rizom-ai/brains/commit/a031b3fa4bd5a972352777f6a4bd75516a16a422) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Broaden standalone deploy Dockerfile reconciliation so `brain init --deploy` upgrades older Caddy-based Dockerfiles even when the generated header drifted slightly, instead of leaving a stale Dockerfile behind after removing `deploy/Caddyfile`.

## 0.2.0-alpha.20

### Patch Changes

- [`628c908`](https://github.com/rizom-ai/brains/commit/628c90859ec4b6f906d1c30cedd0da33829bd477) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Converge the in-repo runtime and deploy path on the shared-host model: local app `src/site.ts` / `src/theme.css` conventions now resolve consistently in the monorepo runner, in-repo apps use the workspace `@rizom/brain`, and the legacy dedicated preview server on port `4321` is removed so preview stays on the shared HTTP host.

## 0.2.0-alpha.19

### Patch Changes

- [`39774de`](https://github.com/rizom-ai/brains/commit/39774def181d2f5d3eaaa1ee26e087c0e8a873d1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix deploy Caddy templates to match preview hosts reliably using a Host header regex that supports both `preview.<domain>` and `*-preview.*` host shapes.

  Also remove the root-to-agent-card redirect from the generic site deploy templates so deployed site homepages continue serving the site root instead of redirecting to A2A discovery.

  Add regression coverage for the generated Caddy templates in both the brain CLI and ops scaffolds.

## 0.2.0-alpha.18

### Patch Changes

- [`7a57f3f`](https://github.com/rizom-ai/brains/commit/7a57f3fb95a0666075fee8ecad65ed1f506d1d41) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Route `system_create` through plugin-owned create interceptors so core stays generic while entity plugins own create-time validation, rewriting, and specialized workflows.

  Highlights:
  - move link create/capture behavior out of `system_create` and into the link plugin
  - move image target resolution/validation into the image plugin before generic create continues
  - add framework support for registering create interceptors on entity types
  - add regression coverage for core create interception, plugin registration, and framework plumbing
  - fix eval bootstrap plugin resolution so plugin eval packages that export adapters alongside plugins load the actual plugin export

## 0.2.0-alpha.17

### Patch Changes

- [`da0e978`](https://github.com/rizom-ai/brains/commit/da0e9782945f67e41b5a08a41cf0ccb6ba2f93c2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Register the stable `link-capture` handler alias in the link plugin so URL-based link capture jobs do not fail with `No handler registered for job type: link-capture`.

  This keeps `system_create` generic while preserving the public `link-capture` workflow name used for link capture.

## 0.2.0-alpha.16

### Patch Changes

- [`db41123`](https://github.com/rizom-ai/brains/commit/db411235976b9896cb0b77bd09f218714acefa3c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Align preview domain routing across deploy paths.
  - Derive preview URLs consistently from the configured brain domain
  - Support both `preview.<domain>` and `*-preview.*` preview host shapes in deploy Caddy templates
  - Add regression coverage for preview URL derivation and preview host routing

## 0.2.0-alpha.15

### Patch Changes

- [`b271ded`](https://github.com/rizom-ai/brains/commit/b271ded85f8dbcbcdef009045bfdc9fd60ff73f0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix `system_create` for `link` entities so URL-based link requests enqueue the correct `link-capture` job, raw URL content routes through capture, and direct creation only succeeds for valid full link markdown/frontmatter.

  Also add regression coverage for link creation routing and link-related eval fixtures so future releases catch mismatches between `system_create`, link job names, and link capture behavior.

## 0.2.0-alpha.14

## 0.2.0-alpha.13

## 0.2.0-alpha.12

## 0.2.0-alpha.11

### Patch Changes

- [`cf353fd`](https://github.com/rizom-ai/brains/commit/cf353fd41279a1ab59ab5ecd07dee9b1bcfd98dc) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Restore an explicit Caddy redirect from `/` to `/.well-known/agent-card.json` so core-only deployments never return a bare 502 on the root path.

## 0.2.0-alpha.10

## 0.2.0-alpha.9

### Patch Changes

- [`676b2c1`](https://github.com/rizom-ai/brains/commit/676b2c15d4a696b400783ad5c46325c7990d9154) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix deployed smoke routing so the container healthcheck goes through Caddy, core-only root requests no longer fail when no site webserver is running, and GET `/a2a` returns a helpful non-404 response.

## 0.2.0-alpha.8

### Patch Changes

- [`ddf17de`](https://github.com/rizom-ai/brains/commit/ddf17def0015d19da2647ca42417c93b7c80fe4e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Sync the shared Kamal deploy template into both published packages so deployed scaffolds use the same package-local runtime copy after install, and align the rover-pilot scaffold with preview host routing.

## 0.2.0-alpha.7

### Patch Changes

- [`b7eb35c`](https://github.com/rizom-ai/brains/commit/b7eb35cee36e1bb1742dcf99af0510f490e5a5cb) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix published deploy scaffolds to use package-local deploy templates and sync shared Docker/Caddy sources into both published packages at build time.

## 0.2.0-alpha.6

## 0.2.0-alpha.5

### Patch Changes

- [`c968a9d`](https://github.com/rizom-ai/brains/commit/c968a9d64b5f3f858135872f6c4c1052e394c7b0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Keep the Origin CA helper on a node-only `@brains/utils/origin-ca` subpath so `@rizom/brain` browser-targeted builds can publish successfully.

## 0.2.0-alpha.4

## 0.2.0-alpha.3

### Patch Changes

- [`9871933`](https://github.com/rizom-ai/brains/commit/9871933e813940ffa9628a55ee5892e538d17f1c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix the shared local env helper so browser-targeted `@rizom/brain` builds do not depend on `node:util.parseEnv`.

## 0.2.0-alpha.2

## 0.2.0-alpha.1

## 1.0.1-alpha.17

## 0.1.1-alpha.16

### Patch Changes

- [`2461872`](https://github.com/rizom-ai/brains/commit/24618720d35f9081a6aa3279b2007396961a08e5) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix `brain init --deploy` to scaffold a checked-in `scripts/extract-brain-config.rb` helper and use it from the deploy workflow instead of shell-grepping `brain.yaml`. This also avoids broken newline escaping in the generated workflow's inline Node snippets.

## 0.1.1-alpha.15

### Patch Changes

- [`5cd6ca2`](https://github.com/rizom-ai/brains/commit/5cd6ca2cd2188f8cd71d83f2b8829fdfa197468b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix: hide `/admin/` and `/dashboard` from public navigation.

  Both routes were registered with `navigation.show: true` in the
  secondary slot, which meant every layout that surfaces secondary nav in
  the footer — including `PersonalLayout` — leaked operator tooling into
  public navigation on every Brain site.

  Admin and Dashboard are operator interfaces, not public pages. They
  still render their routes and remain reachable by direct URL; they just
  no longer appear in auto-generated navigation menus.

## 0.1.1-alpha.14

### Patch Changes

- [`fc3ce02`](https://github.com/rizom-ai/brains/commit/fc3ce02e8d5df45b759335bbf4e0745c936fde4b) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix: mobile layout correctness for the Personal site templates and
  shared Header.

  The Personal homepage and about templates shipped rigid desktop-first
  sizing that overflowed on narrow viewports, and several decorative
  classes defined in `theme-default` (`hero-bg-pattern`, `cta-bg-pattern`,
  `card-cover-gradient`) were never actually applied by the layouts.
  The shared `Header`'s mobile hamburger had no visible default state on
  dark backgrounds.
  - `sites/personal/src/templates/homepage.tsx`
    - Hero h1: `text-4xl md:text-[56px]` → `text-2xl sm:text-4xl md:text-[56px]`,
      add `text-balance` so the tagline wraps on word boundaries instead of
      clipping at ~390px.
    - Hero inner container: add `w-full` so it fills the flex-col parent
      instead of shrink-wrapping to content width under `items-center`.
    - Hero CTA row: `flex justify-center gap-3` → `flex flex-wrap justify-center gap-3`
      so the two pill buttons stack on narrow viewports.
    - Hero `<header>`: apply `hero-bg-pattern relative overflow-hidden` so
      the theme-default dot pattern and vignette actually render.
    - Recent Posts grid: `grid-cols-1 md:grid-cols-3` →
      `grid-cols-[repeat(auto-fit,minmax(min(100%,280px),360px))] justify-center`
      so a lone post centers instead of stranding in two empty columns.
    - Post card `<img>`: add `card-cover-gradient text-transparent` so a
      failing image falls through to the brand gradient instead of showing
      raw alt text.
    - CTA section: apply `cta-bg-pattern relative overflow-hidden`.
  - `sites/personal/src/templates/about.tsx`
    - Same hero h1, inner container, and `hero-bg-pattern` treatment as
      the homepage.
  - `sites/personal/src/layouts/PersonalLayout.tsx`
    - Root wrapper: add `overflow-x-clip` as a global horizontal-overflow
      safety net.
    - Footer nav: `flex gap-6` → `flex flex-wrap justify-center gap-x-6 gap-y-2`
      so the nav wraps instead of clipping "Admin" off the right edge.
  - `shared/ui-library/src/Header.tsx`
    - Mobile hamburger button: ship a visible default state
      (`text-brand border border-brand/40 bg-brand/10`) so it reads against
      dark headers without relying on each consumer's theme override.

## 0.1.1-alpha.13

### Patch Changes

- [`dbdbee7`](https://github.com/rizom-ai/brains/commit/dbdbee7816a474c1317cc92ac331fc59d434dc7f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add an explicit `brain init --deploy --regen` path for standalone deploy scaffolds.
  - regenerate derived deploy artifacts like `.github/workflows/deploy.yml`, `.github/workflows/publish-image.yml`, `.kamal/hooks/pre-deploy`, `deploy/Dockerfile`, and `deploy/Caddyfile`
  - keep canonical instance files such as `brain.yaml`, `.env`, `.env.schema`, and `config/deploy.yml` untouched during regen
  - re-derive the deploy workflow secret bridge from the current `.env.schema`, fixing drift after post-init schema changes

## 0.1.1-alpha.12

### Patch Changes

- [`37a2f97`](https://github.com/rizom-ai/brains/commit/37a2f976816e451dc2f81c28862cfa2b3dd71aaf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Harden standalone deploy workflows for fresh servers.
  - write an explicit SSH client config for Actions deploy runs so Kamal and plain `ssh` use the intended key noninteractively
  - wait for SSH access after provisioning before starting Kamal on a newly created Hetzner server

## 0.1.1-alpha.11

### Patch Changes

- [`dc252f2`](https://github.com/rizom-ai/brains/commit/dc252f204f980154b8cfc23cea17b8e50ea0ae82) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Improve deploy secret bootstrap ergonomics for standalone repos.
  - add `brain ssh-key:bootstrap` to create or reuse a local deploy key, register the matching public key in Hetzner, and optionally push `KAMAL_SSH_PRIVATE_KEY` to GitHub
  - make `brain secrets:push` read file-backed secrets from `.env.local` and `.env`, including `~/...` home-directory paths
  - document the preferred reproducible contract for `KAMAL_SSH_PRIVATE_KEY_FILE`

## 0.1.1-alpha.10

### Patch Changes

- [`177360d`](https://github.com/rizom-ai/brains/commit/177360dd90198c3b69143ab9a5c058d00c8379da) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Improve standalone deploy scaffolding for real repo usage.
  - scaffold a repo-local `publish-image.yml` workflow for standalone repos
  - make standalone deploy workflows trigger from `Publish Image` and deploy immutable SHA tags instead of relying on `latest`
  - switch standalone `config/deploy.yml` image identity from hardcoded `rizom-ai/<model>` values to repo-derived placeholders
  - scaffold repo-local deploy image assets (`deploy/Dockerfile`, `deploy/Caddyfile`)
  - bundle built-in model env schemas into the published package so `brain init --deploy` works outside the monorepo
  - reconcile known stale generated deploy files in existing standalone repos without overwriting custom edits

## 0.1.1-alpha.9

### Patch Changes

- [`f3d6b81`](https://github.com/rizom-ai/brains/commit/f3d6b81d0a693137ce4b32a4b76e5c1fca8c1907) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Pre-register the built-in site and theme package refs used by bundled brain instances so published-path apps can resolve refs like `@brains/site-rizom`, `@brains/theme-rizom`, `@brains/site-default`, and `@brains/theme-default` from the runtime package registry instead of trying to dynamically import external workspace packages at boot.

## 0.1.1-alpha.8

### Patch Changes

- [`c1ffe49`](https://github.com/rizom-ai/brains/commit/c1ffe49f27bcb59935b06b64003eba266d520197) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Bundle the `ranger` and `relay` brain models into the published `@rizom/brain` runtime so app instances that declare those models in `brain.yaml` can boot on the published path instead of requiring monorepo source resolution.

## 0.1.1-alpha.7

### Patch Changes

- [`99c536e`](https://github.com/rizom-ai/brains/commit/99c536e2f66f6fc025677b549adce0a2d433b8bf) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Improve standalone site authoring for published `@rizom/brain` consumers.
  - auto-discover local `src/site.ts` and `src/theme.css` when `brain.yaml`
    omits `site.package` / `site.theme`
  - widen `@rizom/brain/site` to expose both personal and professional site
    authoring symbols under one public subpath
  - make `brain init` scaffold `src/site.ts` and `src/theme.css` while keeping
    `brain.yaml` pinned to the model's built-in site/theme until the operator
    opts into the local convention

## 0.1.1-alpha.6

### Patch Changes

- [`edafd2e`](https://github.com/rizom-ai/brains/commit/edafd2ea52d3631a6ffd08736ec7b86e68f2a2e3) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Add `@rizom/brain/themes` subpath export with `composeTheme`.

  Standalone site repos need `composeTheme(myThemeCSS)` to prepend
  the shared base utilities (palette tokens, `@theme inline`
  declarations that expose `--color-brand` / `--color-bg` / etc. to
  tailwind, layer ordering, gradient / status utilities) to their
  own brand overrides. Without composing, tailwind can't resolve
  utilities like `bg-brand`, `text-brand`, or
  `focus-visible:ring-brand` that the layouts depend on, and the
  site build crashes with:

      Cannot apply unknown utility class `focus-visible:ring-brand`

  Consumers use it like:

      import { composeTheme } from "@rizom/brain/themes";
      import type { SitePackage } from "@rizom/brain/site";
      import themeCSS from "./theme.css" with { type: "text" };

      const site: SitePackage = {
        theme: composeTheme(themeCSS),
        // ...
      };

  Part of the public library-export surface now tracked in `docs/plans/external-plugin-api.md`, shipping early
  because `apps/mylittlephoney` hit the missing-utility crash during
  Phase 1 of the standalone extraction. The rest of Tier 2
  (`@rizom/brain/plugins`) is still deferred.

  The new entry follows the same pattern as `@rizom/brain/site`:
  runtime re-export in `src/entries/themes.ts`, hand-written type
  contract in `src/types/themes.d.ts`, bundled by `scripts/build.ts`
  into `dist/themes.js` (11KB — it's essentially a re-exported CSS
  string plus a pass-through function), and declared in the
  `exports` map of `packages/brain-cli/package.json`.

  Includes a source-level regression test at
  `packages/brain-cli/test/themes-export.test.ts` that asserts all
  four wiring points stay intact (entry file, type contract,
  package.json exports map, and `libraryEntries` in build.ts).

## 0.1.1-alpha.5

### Patch Changes

- [`310de17`](https://github.com/rizom-ai/brains/commit/310de174a1a1cb2e7947f8a93ae602256467506f) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix: declare `preact` and `preact-render-to-string` as runtime
  dependencies of `@rizom/brain`.

  Alpha.4 externalized `preact`, `preact/hooks`, `preact/jsx-runtime`,
  `preact/compat`, and `preact-render-to-string` in the bundle to
  avoid the dual-instance hook crash, but forgot to add them as
  regular `dependencies` in `package.json`. Consumers installing
  `@rizom/brain` from npm got the bundle without the runtime modules,
  and the CLI crashed at import time with:

      Cannot find package 'preact-render-to-string' from
      '/.../node_modules/@rizom/brain/dist/brain.js'

  Adds both packages as regular `dependencies`. `preact@^10.27.2` and
  `preact-render-to-string@^6.3.1`, matching the versions used by
  `@brains/site-builder-plugin` in the monorepo so runtime and
  workspace stay aligned.

  Consumers scaffolded via `brain init` also declare `preact` in
  their own `package.json`, which is fine — bun hoists the shared
  version to the top-level `node_modules/preact` and the externalized
  imports all resolve to the same instance.

## 0.1.1-alpha.4

### Patch Changes

- [`42dc036`](https://github.com/rizom-ai/brains/commit/42dc0367073fd747005f67979bbe9fea74be6c54) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix: externalize `preact` (and `preact/hooks`, `preact/jsx-runtime`,
  `preact/compat`, `preact-render-to-string`) in the `@rizom/brain`
  bundle so the CLI, library exports, and consumer site code all share
  a single preact instance at runtime.

  Before this fix, `brain.js` and `dist/site.js` each bundled their
  own copy of preact. When a standalone site repo installed its own
  `preact` dep and rendered its custom layout through the bundled
  site-builder, three different preact instances were in play:
  1. Preact inside `brain.js` (used by the site-builder's renderer)
  2. Preact inside `dist/site.js` (used by `@rizom/brain/site` imports)
  3. Preact in the consumer's `node_modules/preact` (used by the
     consumer's own JSX)

  Preact hooks rely on a module-level `options` global to bridge
  component rendering and hook state. Different instances have
  different globals, so `useContext` and friends crashed with:

      TypeError: undefined is not an object (evaluating 'D.context')
        at useContext (preact/hooks/dist/hooks.mjs:...)

  Discovered booting `apps/mylittlephoney` as the first standalone
  extraction. After fixing the `@-prefixed` package ref resolution in
  alpha.3, the site plugin loaded correctly but the first site build
  crashed deep in the renderer the moment any hook (starting with
  `Head.tsx`'s `useContext`) ran.

  Every consumer (brain init scaffold, standalone site repos) already
  has `preact` as a real dependency, so externalizing it always
  resolves at runtime. The `dist/brain.js` and `dist/site.js` sizes
  dropped by ~30KB combined as a nice side effect.

  Adds a source-level regression test in
  `packages/brain-cli/test/build-externals.test.ts` that asserts
  `preact`, `preact/hooks`, `preact/jsx-runtime`, `preact/compat`, and
  `preact-render-to-string` remain in the `sharedExternals` array of
  `scripts/build.ts`. Runtime dual-preact detection is too expensive
  for a unit test; the source check catches the exact regression
  shape (someone removes preact from externals thinking "it's small,
  bundle it").

## 0.1.1-alpha.3

### Patch Changes

- [`238269b`](https://github.com/rizom-ai/brains/commit/238269bbcf5362e9116d4644fe8953e6034de874) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix: `@rizom/brain` CLI now resolves `@-prefixed` package references
  from `brain.yaml` before resolving the brain config.

  The published CLI entrypoint (`packages/brain-cli/scripts/entrypoint.ts`)
  called `resolve(definition, env, overrides)` directly, skipping the
  dynamic-import step that populates the package registry with refs from
  `site.package` and plugin config values. Brains that override
  `site.package` in `brain.yaml` would silently fall back to the brain
  definition's default site because `resolveSitePackage()` couldn't find
  their site in an empty registry.

  The dev runner (`shell/app/src/runner.ts`) already had this wiring;
  only the published path was missing it.

  Discovered booting `apps/mylittlephoney` as the first standalone
  extraction. The
  brain booted cleanly and rendered the site successfully, but the site
  was rover's default professional layout with the blue/orange palette,
  not mylittlephoney's `personalSitePlugin` with the pink theme. The
  compiled `main.css` had `--palette-brand-blue: #3921D7` instead of
  the mylittlephoney pinks.

  Extracts the import-and-register logic into
  `packages/brain-cli/src/lib/register-override-packages.ts` with a
  dependency-injected `PackageImportFn` so it's unit-testable without
  hitting the real module resolver. Wires the helper into
  `setBootFn()` in the published entrypoint. The dev runner still uses
  its own inline copy; a follow-up could dedupe.

  Exports `getPackage`, `hasPackage`, and `collectOverridePackageRefs`
  from `@brains/app` (previously only `registerPackage` was exported).

  Added 5 regression tests in
  `packages/brain-cli/test/register-override-packages.test.ts` covering:
  - site.package registration
  - plugin config ref registration
  - combined site + plugin refs in one pass
  - no-op on overrides without refs
  - swallowing import errors and continuing with remaining refs

## 0.1.1-alpha.2

### Patch Changes

- [`c00b24f`](https://github.com/rizom-ai/brains/commit/c00b24f30d8d02e2a30321f21dce08e0feec0af4) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix: declare tailwind runtime dependencies so the site builder's CSS
  pipeline can resolve `@import "tailwindcss"` and `@plugin
"@tailwindcss/typography"` at build time.

  The bundled `@tailwindcss/postcss` runs PostCSS against
  `plugins/site-builder/src/styles/base.css` which begins with
  `@import "tailwindcss"`. PostCSS resolves that import against the
  consumer's `node_modules/`, not against the `@rizom/brain` bundle. If
  `tailwindcss` isn't in the consumer's `node_modules`, the CSS build
  throws `Can't resolve 'tailwindcss'` during the first site build.

  Adds as regular `dependencies`:
  - `tailwindcss` (^4.1.11)
  - `@tailwindcss/postcss` (^4.1.13)
  - `@tailwindcss/typography` (^0.5.19)
  - `postcss` (^8.5.6)

  `@tailwindcss/oxide` stays in `optionalDependencies` — it's the
  native part of tailwind v4 and may fail to install on unsupported
  platforms. The pure-JS packages above always install cleanly.

## 0.1.1-alpha.1

### Patch Changes

- [`8540e31`](https://github.com/rizom-ai/brains/commit/8540e313ee27875f494388f2cf6f9ffdc79b2fe6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Fix: brain boot no longer eagerly loads the `sharp` native module.

  `plugins/site-builder/src/lib/image-optimizer.ts` had a top-level
  `import sharp from "sharp"` that triggered native module resolution
  when the bundle loaded. On NixOS, Alpine, distroless containers, and
  other minimal Linux environments, `sharp`'s prebuilt binaries cannot
  find `libstdc++` at standard paths and the `dlopen` fails — crashing
  the entire brain boot even on instances that removed the image
  plugin via `remove: - image` in `brain.yaml`.

  `sharp` is now loaded lazily via `import("sharp")` on first use.
  Brain instances that never process images never touch `sharp` at all.
  The image plugin still works the same way when enabled; the only
  change is the load timing.

  Adds a source-level regression test in `plugins/site-builder/test/`
  that asserts `image-optimizer.ts` never reintroduces a top-level
  runtime import of `sharp`.

## 0.1.1-alpha.0

### Patch Changes

- [`d43dbda`](https://github.com/rizom-ai/brains/commit/d43dbda701faeab85ed96320ad2691402bc0558c) Thanks [@yeehaa123](https://github.com/yeehaa123)! - First public alpha of `@rizom/brain` — the umbrella package shipping
  the brain CLI, runtime, and all built-in brain models (rover, ranger,
  relay) as a single npm artifact.

  Highlights since project start:
  - **CLI**: `init`, `start`, `chat`, `eval`, `pin`, `tool`, plus
    `--remote` mode for talking to a running brain over MCP.
  - **`init` scaffolds the unified app shape**: `brain.yaml` +
    `package.json` (pinning `@rizom/brain` and `preact`) +
    `tsconfig.json` + `README.md` + `.gitignore` +
    optional `.env` (when `--ai-api-key` is provided). Interactive
    prompts via `@clack/prompts` with non-interactive escape hatch.
  - **Library export `@rizom/brain/site`** (Tier 1): re-exports
    `personalSitePlugin`, `PersonalLayout`, `routes`, plus the `Plugin`
    and `SitePackage` types — enough to compose a custom site package
    in a standalone brain repo. Hand-written `.d.ts` for now; see
    `docs/plans/external-plugin-api.md` for the replacement plan.
  - **Built-in brain models**: rover (general personal brain), ranger
    (collaborative — public source, no published artifact), relay
    (Rizom internal — public source, no published artifact).
  - **Runtime**: shell + entity service + job queue + ai service +
    embedding service + identity service + content pipeline +
    templates + plugin manager. SQLite-backed, separate embedding DB,
    FTS5 + vector hybrid search.
  - **Plugin types**: entity plugins, service plugins, interface
    plugins, core plugins, composite plugins (factories returning
    multiple plugins under one capability id).
  - **Interfaces**: CLI, chat REPL, MCP (stdio + HTTP), webserver,
    Discord, Matrix, A2A.
  - **Deploy**: Kamal-driven Hetzner deploys, multi-arch Docker images
    for rover via `publish-images.yml`, GitHub Actions release pipeline.

  This is an **alpha**. Expect breaking changes between alpha versions.
  Pin to a specific version, do not depend on `^0.1.0-alpha.0` resolving
  to a stable contract.

  See `docs/roadmap.md` for current release-readiness direction.
