# Plan: Public Ask — guest chat on a Brain's public pages

Last updated: 2026-12-05

## Status

**Production guest activation and production-page publication remain unapproved on every deployment. Paid guest messages run only against an owner-set monthly budget, never ledger renewal.**

Guest admission is per deployment. No deployment's authorization, allowance, spend or evidence carries to another. This plan owns the capability and every site's rollout.

Shipped baseline, verified with synthetic providers:

- a server-owned guest identity and isolated conversation scope;
- default-off guest admission and a localhost-only test preset;
- atomic issuance, request, concurrency, turn, retention, and spend accounting;
- public-only context with an explicit read/search allowlist;
- owned send, follow-up, history, retry/status, expiry, and deletion paths;
- safe Markdown plus bounded public source cards;
- the standalone `/ask` presentation, the Brain-page hero box, and an optional Dashboard tab, all on the same guest runtime;
- the shared `ask-content` singleton entity as the authored welcome and topics for all three;
- fail-closed handling for ambiguous first sends, lost credentials, unsupported browsers, and uncertain remote completion;
- the bounded usage record (Slice A), the Studio Guest chat workspace with its switch and monthly budget (Slice B), the budgeted guest policy (Slice C), and question screening (Slice E);
- the contact door on the forms engine (Slice D); and
- packaged/browser/canary checks against the published core/site pair.

Open from the Dashboard Ask rollout:

- content PR [rizom-content#2](https://github.com/rizom-ai/rizom-content/pull/2) prepares the public `ask-content/ask-content.md` and removes the obsolete `hero.chat` section, and remains draft; and
- enabling the Ask tab on Rizom is an owner choice that has not been applied.

## Next milestone

Production guest access on a first deployment: a production policy shape in the brain configuration, every launch gate below, and that deployment's explicit enablement. Today the configured preset accepts only `false`, `local-test` or a local preset. No release, deployment or enablement is authorized by plan approval alone.

The rollouts carry the rest: Rizom's content and its Ask-tab choice, and the approved introduction and page publication on yeehaa.io.

### Remaining acceptance work

1. **Validate with synthetic providers.** Use an isolated canonical running app with an app-managed preview rebuild, theme and mobile checks, and owned conversation recovery and deletion. Never spend a hosted allowance in automated checks.
2. **Keep evidence boundaries explicit.** Owner-reported activation and an owner-reported live flow are not independent billing evidence. Obtain existing evidence only through ordinary authenticated access. Additional paid messages require fresh explicit approval, not ledger renewal.
3. **Retain honest failure handling.** Check partial and disconnected delivery, known-locator retry and status, expiry, denial and deletion races, without replaying ambiguous work or promising remote cancellation.
4. **Release and enable separately, per deployment.** Review implementation evidence before release or deployment. Production policy, publication and guest enablement remain separate decisions for each site.

## Launch gates

Before unattended public access on any deployment:

- approve exact provider, spend, request, concurrency, issuance, retention, timeout, cleanup, and disclosure policy;
- validate the HTTPS/origin/proxy posture and network-level abuse controls;
- verify shared transactional accounting for every production replica;
- verify cleanup throughput and admission behavior during unhealthy storage or maintenance;
- document recovery for uncertain execution and credential work without refunding or releasing reservations based only on elapsed time;
- approve finite usage-record retention and storage limits, and verify denial-flood and storage-failure behavior;
- record and display guest requests, denials, known settled cost and outstanding or unknown reservations to the owner, with a reachable kill switch, before admitting any production visitor;
- verify the kill switch, already-running work behavior, authenticated Chat regressions, operational visibility, backup, and rollback;
- publish production output only after explicit preview approval; and
- obtain separate explicit authorization to enable guest admission.

Passing tests, deploying packages, pushing content, or building preview does not satisfy these gates.

## Product scope

Public Ask is a visitor's encounter with a Brain's own public knowledge, on that Brain's pages:

- no account is required after production guest admission is explicitly enabled;
- answers and synthesis use public Brain knowledge and may include validated public sources;
- visitors may supply question text but cannot edit Brain content, publish, administer, schedule work, approve actions, upload files, call arbitrary URLs, or access operator tools;
- visitor conversations remain isolated and do not automatically become Brain knowledge;
- visitor questions are recorded for the owner in the Slice A usage record, which the disclosure states plainly; and
- the standalone page, the Brain-page hero box and the Dashboard tab continue the same owned conversation under identical policy.

It is not a scripted sales bot, a support-only interface, public Studio access, or a second chat engine. Ask's visibility setting does not enable guest execution, renew credentials, reset limits or change public-only permissions.

## Non-negotiable boundaries

### Identity and authorization

- Guest credentials are opaque, server-owned, and held only in secure HTTP cookies in production; URLs and browser storage carry only bounded locators.
- Conversation IDs are locators, never authorization. Forged, foreign, expired, or deleted conversations reveal no content.
- Signed-in owner authority does not upgrade the guest surface, and a signed-in viewer must never silently elevate guest chat to owner Chat.
- Public visibility filtering happens before context, excerpts, metadata, attachments, or tool results reach the model.
- Installing another plugin never grants its tools to guests automatically.
- Browser input cannot supply roles, system instructions, operator context, approvals, tool permissions, or owner identity.

### Authored content

- The `ask-content` singleton is the only authored source of the welcome and suggested topics, across the standalone page, the Dashboard tab and the Brain-page chat. It is independent of any site page schema, and no hero-copy fallback is retained.
- Missing or invalid optional content means no welcome and no suggestions. No invented fallback prose, promotional defaults, implicit generation, or page-specific copy shims.
- Only public entity content may reach a public visitor.
- Privacy, availability, expiry and limits come from runtime policy, never from this entity.
- Code ships before content. An older site still requires the section a content migration removes, so a rollback to that site version must restore the old content section too.

### Accounting and lifecycle

- Capacity is reserved transactionally before generation. Cookie resets, tabs, retries, restarts, and replicas must not evade limits.
- Disconnection, timeout, expiry, or local abort is not proof that provider work stopped, so its cost is never taken as zero: an answer whose model call errors, or that is still active past its deadline, settles at the answer cap and stops holding its place.
- Retries require a known conversation locator and submission identity. Losing both credential and locator is deliberately unrecoverable; the UI must not replay the request.
- Retention cannot be extended by resume or policy loosening. Deletion/expiry prevents late writes from resurrecting a conversation.
- Credentials, replies, and raw conversation identifiers stay out of routine logs and analytics. Visitor question text is recorded only in the owner-facing usage record defined in Slice A, never in routine logs, and the visitor disclosure must say so.

### Presentation

- Render safe Markdown and reviewed source cards only; reject executable HTML, unsafe links, unsupported actions, and fabricated citations.
- Keep submitted text and received partial output visible on failure. Retry is deliberate and deduplicated.
- Distinguish waiting, stopped waiting, disconnected, complete, unavailable, expired, deleted, and limit-reached states.
- Topic suggestions fill the composer but never submit automatically.
- No generation occurs on page load, availability checks, focus, tab selection, navigation, or recovery.
- Missing content and unavailable access render honestly.

## Supported test posture

The existing localhost test convention remains:

```yaml
plugins:
  web-chat:
    guest: local-test
```

- canonical `packages/brain-cli` `start:personal` posture;
- trusted loopback socket metadata and loopback binding;
- the brain's own agent answering as a public user: its model, identity and public profile (without the owner's email), limited to the reviewed public read tools and without provider web search;
- text input only, 4,000 characters per message, and a three-minute deadline per answer; and
- a small inspected public-source corpus.

These are test conventions, not approved production defaults.

## Shipped authorization surface

Live constraints of the deployed guest-authorization code, not a rollout log:

- Guest admission is default-off. An explicit `guest: false` also blocks runtime activation.
- The owner opens managed guest chat in Studio's Guest chat workspace with a monthly budget, through a prepared confirmation that states it. Activation is also an admin-only, same-origin `GET/POST` on the chat API: `POST` accepts only `{ enabled }` and reopens with the budget set in Studio, refusing while none is set; there is no hostname, budget or reset override. `GET` grants nothing and calls no model, and activation is primary-host-only.
- Authorization, the owner's monthly budget and the month's spend share one compare-and-set ledger. Each answer adds its measured cost, or the $0.05 answer cap when unknown. Disabling and re-enabling, changing the budget, retries, cleanup and restarts never reduce what the month has spent.
- Guest handlers and their presentation assets declare their own routing. The transport preserves admission checks and excludes undeclared handlers and tool APIs.
- Owned history and deletion stay available after the month's budget is spent.

## Slices

Five slices, plus explicit site integration in each rollout. Slices A, B and E are built, as are Slice C's budgeted policy and the Slice D door. What remains is Slice C's production policy and launch, the door's deployment, and its optional conversation attachment. No slice adds a second chat engine.

### Slice A: the usage record

Built in `interfaces/web-chat` (`GuestUsageRecord`): every admitted request is recorded before generation with its outcome, its settled cost or an explicit unknown, a salted visitor digest and bounded question text. Refusals are recorded by reason, and beyond their own allowance as daily counts. Its bounds are the policy's required `usageRecord` section, and a full or unwritable record denies new generation.

### Slice B: the Studio monitor

Built: the admin-only Studio workspace **Guest chat** (`web-chat:guest-chat`) reads the usage record and the admission ledger. It shows the month's spend against the owner's budget, refusals, recent questions and recording health, holds the switch and budget beside the numbers, and turns a recorded question into a restricted note only through a prepared confirmation.

### Slice C: production guest access

Goal: a composer on a public production page actually answers.

Built: the owner-switched `budgeted` policy serves the site's own origin and its preview host under one switch, one monthly budget set in Studio and one set of limits. A question is admitted while the month's spend is under the budget, and each answer adds its measured cost, or the $0.05 answer cap when unknown. Question and session counts are not limits; flood limits, concurrency and session issuance stay as protection. The shared box boot (`/ask/assets/box.js`, host contract `ask-box` in `@brains/contracts`) serves the Rizom hero, the professional atlas and the dashboard's Ask panel.

- Add a production policy shape carrying origin and limits, authored in the brain configuration, with the same owner-set budget. Admission accepts it while staying default-off and still requiring explicit operator authorization.
- Size the flood limits from what the usage record shows.
- Every launch gate above applies. Enablement stays a separate explicit decision per deployment, and preview is where each change is verified before the production deploy.
- Tests first: a production-origin request is denied until explicitly authorized; exhaustion degrades to the unavailable state without losing the visitor's draft or the independent contact link.

### Slice D: a door to the owner

Goal: a visitor can reach the owner without an account and without the chat runtime.

Built: contact runs on the forms engine (`@brains/forms`) in `plugins/contact`, with no-JavaScript routes, restricted records kept until the owner deletes them, and an owner alert carrying the request with Reply-To the sender. The professional site shows an opt-in authored opening beside a matching live form route. Each deployment that enables intake still needs its configuration, verified private sync/backup and proxy policy, a brand-font visual review and owner acceptance.

- Once Slice C is live, the Brain may offer the door as text, never invoke it. Optional conversation attachment must be verified server-side by the existing guest ownership rules using the request's credential, locator and expiry/deletion state; expose a narrow shared verifier rather than trusting a form field or copying authorization logic. Foreign, forged, expired, deleted or unverifiable locators are stored as absent without revealing why. The contact request still succeeds independently, and no transcript is copied into the contact record.

### Slice E: question screening

Built in the guest turn (`shell/ai-service/src/guest-screening.ts`): before the agent's tool loop, the guest model judges each admitted question against the site's public topics and its `ask-content` introduction. Any category but `in-scope` streams the authored refusal without calling the agent, a failed judgment answers and is marked `unscreened`, the judgment's cost joins the settlement, and the Guest chat workspace counts refusals by category.

## Per-deployment rollout

Every site verifies its authored-content/rendering integration, writes its `ask-content`, decides on the door, and separately decides on enablement. Authored content alone does not add a renderer to a site that lacks one. Enablement is always last.

### Rizom

1. Merge and import content PR rizom-content#2, then rebuild preview through the running app.
2. Enable the Ask tab. This is an owner choice and does not authorize guest execution.

### yeehaa.io

Served by `@brains/site-professional` from the yeehaa rover deployment. The homepage is the Brain itself: a full-screen atlas of everything the owner has published, drawn as topographic terrain from the topics knowledge map, with the owner's authored opening and the visitor's next move floating over it. The page addresses organizations whose knowledge is their asset, and its single outcome is a conversation with the owner. Rizom appears as the current work, not as the subject of the page.

Design study: [`docs/design/yeehaa-landing-redesign-mockup.html`](../design/yeehaa-landing-redesign-mockup.html). Five states: landing, answer, talk to me, before chat, contact. Its state switcher, simulated answer and topic placement are design references, not production features. It supersedes `yeehaa-landing-dialog-mockup.html`, which is deleted.

Built: with the opt-in `homepageOpening` site config, the homepage renders the atlas in place of the hero and lists: terrain from the knowledge map with published pieces only, the authored opening and door from `ask-content`, the published FAQ band, living terrain and touch, and chat in the atlas on the shared box, including the full-screen phone sheet and sources lit on the map. It is verified on the running app with the local-test preset; unconfigured deployments keep their current homepage, and guest enablement remains a separate authorization.

Remaining: write the approved `ask-content`, enable contact and `homepageOpening` in the yeehaa deployment's site config, rebuild preview through the running app, capture phone and desktop in both themes, and review with the owner before publication. Do not substitute a package build or the study for preview evidence.

Open items before this deployment's page is published:

- **Introduction copy.** The headline "Building something inhabitable." is accepted. The introduction draft ("I work on how institutions hold what they know. Everything I've published is on this map. …") awaits the owner's markup.
- **Topic placement** comes from the Brain's projection; the study's six territories are illustrative. Names that do not fit a crowded phone map are hidden there.
- **Nav and entity labels** on this deployment come from its brain configuration, not from the site package. Confirm the labels the page assumes before relying on them.

## Explicitly deferred

- additional providers/models or a universal provider/proxy framework;
- automatic recovery of lost first responses or credentials;
- uploads, approvals, private context, automatic memory ingestion, or any guest write to Brain content;
- activity-based renewal and broader credential-recovery UX;
- operational dashboards beyond the Slice B guest-usage workspace, or scale work beyond a selected launch deployment; and
- the paused elapsed-time/clock patch, which requires its own necessity and privacy review.

## Completion

Delete this plan after each deployment's content, door and enablement decisions are made and verified through its running app, the production policy is explicitly approved wherever guests are admitted, and the shipped behavior is captured in Web Chat, Dashboard and site documentation and changelogs.
