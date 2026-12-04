# brains roadmap

Last updated: 2026-11-05

This is the public-facing view of where `brains` is headed. It records product direction and release readiness; implementation detail belongs in the active plans under [`docs/plans`](./plans/README.md).

## Current status

`brains` is late in the `v0.2.0` alpha cycle. The latest published core release is `@rizom/brain@0.2.0-alpha.474`. The canonical one-brain runtime, capability-bundle contract, React renderer, multi-user identity boundary, independent site/theme release lanes, native Studio Chat, and the main Studio UX consolidation have shipped. Changesets remains in prerelease mode and no final alpha has been nominated.

The remaining `v0.2.0` work is release certification rather than another product-model migration: integrate the intended public-authoring boundary, land durable binary asset storage and migrate `yeehaa.io` to it, publish one final alpha, run the complete registry/packed/live/eval evidence against that exact source, prove the candidate on approved canaries and `yeehaa.io`, and obtain explicit authorization before stable publication.

Public Ask is a separate product rollout, not a stable-release gate. Its guest runtime, shared authored content and Dashboard tab are published and deployed to the Rizom preview path with admission default-off. Guest admission is per deployment, so no site inherits another's authorization, budget or spend. Production guest enablement, a fresh paid live acceptance run, and production-page publication remain unapproved everywhere, and an owner-facing usage record and monitor are now a precondition for opening any of them.

What exists today:

- one Bun-based CLI and runtime published through `@rizom/brain`;
- one canonical brain definition with nine capability bundles plus policy-only `team`;
- markdown-backed entities with typed frontmatter and directory synchronization;
- MCP-native tools/resources, signed A2A, agent discovery, Discord/Slack, Web Chat, email, and a chat REPL;
- built-in HTTP hosting, passkey/OAuth authentication, multi-user roles, People/Admin surfaces, and connected delivery channels;
- static-site generation with independently versioned site and theme packages;
- React 19 for static SSR and client JSX, with shared StyleX application controls;
- the professional-publishing posture running as the public reference brain; and
- Kamal-based self-hosted deployment with exact package pins, verified backups, health gates, and shared-image verification.

### What stable `v0.2.0` means

`v0.2.0` is a packaging and compatibility milestone. The structural migrations that previously gated it are complete. A release candidate is ready when:

- the intended stable source, including the public authoring boundary and durable binary asset storage for images and PDFs, is merged and published as one exact final alpha;
- all eight external authoring fixtures pass declaration, package-boundary, packed-runtime, and exact-registry checks against that alpha and its compatible Site SDK;
- the credentialed live authoring harness and the personal/team eval suites complete with recorded, secret-safe evidence and zero accepted failures;
- the `public` / `shared` / `restricted` visibility contract and documented authoring exports receive final compatibility sign-off;
- the nominated alpha converges cleanly and remains healthy on approved canaries and `yeehaa.io`; and
- an explicit release decision authorizes prerelease exit, site-first stable publication, stable Brain publication, and freezing the `0.2.0` compatibility baseline.

Collective-posture field validation, Public Ask launch, opportunity prioritization, local AI, alternative databases, and other optional capabilities do **not** gate stable `v0.2.0`.

### Current execution focus

An existing worktree does not automatically outrank release work.

| Priority | Outcome                              | Current execution                                                                                                                                                                               |
| -------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0**   | Freeze the public authoring boundary | Land the public authoring API from `work/plugin-api-boundaries` on `main` first, tested by the public-authoring fixtures, then move every package onto it; no superseded alpha APIs.            |
| **P0**   | Durable binary assets                | Land the staged asset stack (#447–#476), migrate `yeehaa.io`, soak, remove the legacy bridge, then move PDFs. Gates stable `v0.2.0` so its persisted format is final.                           |
| **P0**   | Nominate and release stable `v0.2.0` | Publish one final alpha, rerun exact registry/packed/live/eval evidence, certify canaries and `yeehaa.io`, then request explicit stable-release authorization.                                  |
| **P1**   | Make Public Ask observable           | Record guest requests, denials and settled spend durably, then surface them in an admin Studio workspace with a reachable kill switch. Keep production guest admission off on every deployment. |
| **P2**   | General content generation           | Shipped in PR #252 (Brain 0.2.0-alpha.379) and verified on smoke; the default site carries a generated section. Studio hierarchy shipped separately in PR #267 (Brain 0.2.0-alpha.388).         |
| **P2**   | Opportunity-prioritization dogfood   | Finish the single-entity opportunity rework, composition, eval hardening, and focused operator surface without adding it to a default bundle.                                                   |

Everything marked parked, proposed, or exploratory below is demand-gated. New work should not preempt P0 without an explicit roadmap change.

## Strategic roadmap

> **One brain, composed from capability bundles. Posture—from private personal use to public professional publishing or shared team memory—is configuration, not a separate product.**

The roadmap is organized around the product and its shared substrate: **§1 the brain and its bundles**, **§2 the postures being validated**, and **§3–§7 shared identity, operations, interfaces, ecosystem, and framework work**.

### 1. The brain and its bundles

The product is one brain composed from fixed capability bundles:

- **`core`** — identity, markdown knowledge, Inbox, MCP stdio, A2A, and agent discovery;
- **`media`** — documents and images;
- **`automation`** — playbooks and onboarding;
- **`web`** — HTTP, auth, Account/Admin, Dashboard, Studio, and the WebDAV drive;
- **`chat`** — platform chat, Web Chat, email, notifications, and conversation memory;
- **`site`** — site-info, site-content, site-builder, and analytics;
- **`publishing`** — blog/post, series, portfolio, decks, pipeline, social, newsletter, and stock-photo workflows;
- **`federation`** — AT Protocol publication, and references to what other brains publish; and
- **`team`** — policy only: shared memory, team instructions, and trusted collaborator permissions.

`headless`, `personal`, `professional`, and `team` recipes expand to explicit `brain.yaml` configuration documented in [brain-model.md](./brain-model.md). The retired Rover/Relay/Ranger packages and runtime presets no longer participate in build, boot, evaluation, initialization, or deployment.

The personal-publishing posture remains the public reference. Product improvements should be driven by durable user friction, weighted by frequency and severity, with disproportionate attention to setup and first-run experience.

Plans:

- [web-search-tool.md](./plans/web-search-tool.md) — provider-neutral, permission-gated, audited web search.
- [books.md](./plans/books.md) — a `book` plugin whose id paths carry book structure, an importer, and three read-only book brains (Friedrich, Karl, Sigmund) holding the authors' German works from openly licensed sources.
- [seminar.md](./plans/seminar.md) — a `suspicion` brain that puts one question to Karl, Friedrich and Sigmund at once and keeps their exchange as a seminar on its own site: their openings, their answers to each other and where they meet, each cited to its author's brain, with its own notes on what the three share.
- [seminar-proposals.md](./plans/seminar-proposals.md) — while public Ask is open, a visitor proposes the question just asked as a seminar with one button; it lands in the owner's Inbox, and only the owner holds it.
- [generation-voice-and-prompt-freshness.md](./plans/generation-voice-and-prompt-freshness.md) — make the style guide govern voice and form over templates, send each template once, and keep materialized prompt copies fresh, correctly keyed, and editable without restart.
- [moving-in-guides.md](./plans/moving-in-guides.md) — a `guide` entity in the doc-brain with designed walkthroughs per kind of user (writer, researcher, consultant, team) plus one for running your own brain, synced from `docs/guides/` with the docs.
- [linkedin-import.md](./plans/linkedin-import.md) — an opt-in plugin that imports the owner's LinkedIn profile, skills and history into `anchor-profile` from Studio, through LinkedIn's DMA portability API (EEA) or an uploaded data export, merging without overwriting what the owner wrote.
- [forms-plugin.md](./plans/forms-plugin.md) — a `forms` engine for every public form on a brain's site, whose submissions become domain entities owned by their packages: `contact` rebuilt on it, a `quiz` package for scored forms, and The Fourth's brand test replacing its Tally form.
- [stage.md](./plans/stage.md) — presentations in layers: a `stage` entity in markdown whose screens keep their place, turn over and hold detail behind them, shown in presenting or reading mode; anyone can paste markdown on a brain's site and get a link to a stage, and a brain owner's stages are written from their own notes.

### 2. The collective posture

The professional-publishing posture runs in production. The `team` posture remains the active field-validation POC: one shared brain should preserve speaker attribution, pick up decisions and action items from its chat spaces, retrieve team memory in context, and become a record participants actually refer back to.

The substrate exists: scoped conversation memory, first-pass attribution, configured shared-space trust, true runtime users, Admin/Anchor separation, and multi-user permission evals. Validation now requires sustained real use over weeks, not another authorization subsystem.

Plans:

- [conversation-insights.md](./plans/conversation-insights.md) — insights picked up from team channels beside action items and decisions, built behind `captureInsights`; a two-week trial on the team brain decides whether it becomes a default.
- [team-posture-capabilities.md](./plans/team-posture-capabilities.md) — parked, demand-gated team-native capabilities such as meeting notes, decision records, team Q&A, and digest.

### 3. Trust and identity

The runtime identity boundary is shipped: private auth storage, distinct people, roles, per-user state, attribution, cross-interface identities, passkeys, invitations, and signed A2A peer requests. The frontier is real-world trust calibration and completing operator-managed channel attachment without turning the runtime into a multi-tenant SaaS account system.

Plans:

- [identity-and-trust.md](./plans/identity-and-trust.md) — the shared subject, channel, provenance, and trust model.
- [operator-runtime-db.md](./plans/operator-runtime-db.md) — the broader private durable operator/security tier beyond shipped auth state.
- [onboarding-ai-tools.md](./plans/onboarding-ai-tools.md) — an Account → AI tools tab with the MCP address and per-client steps, and shorter onboarding emails that greet the person, say what the brain is for, and link there.

### 4. Hosting and operations

Brains should be installable, maintainable, observable, and recoverable by an operator. Current work is driven by the hosted personal-brain fleet but must remain posture-neutral.

Plans:

- [bootstrap-secrets-bitwarden.md](./plans/bootstrap-secrets-bitwarden.md) — make `--push-to bitwarden` on the bootstrap commands store the secret in Bitwarden and map it in `.env.schema`, instead of pushing to GitHub.
- [artifacts-content-repos.md](./plans/artifacts-content-repos.md) — move pilot content repositories from GitHub to Cloudflare Artifacts, with a repo-scoped token per brain and Studio clone access for each user.
- [discord-opt-in-plan.md](./plans/discord-opt-in-plan.md) — make Discord an explicit pilot choice rather than a default.
- [operational-alert-delivery.md](./plans/operational-alert-delivery.md) — deliver sustained operational degradation to a human over a path that survives a dead worker.
- [git-sync-credentials.md](./plans/git-sync-credentials.md) — revalidate optional remote configuration and replace fleet-wide static Git credentials with short-lived, repository-scoped GitHub App tokens.
- [rizom-three-sites.md](./plans/rizom-three-sites.md) — Rizom's web presence on two sites: `rizom.ai` for the Foundation and the platform it holds (docs, and at `/foundation` the Foundation's home with curated members' writing and one events calendar) and `rizom.work` for the B.V.; both are live and `rizom.foundation` redirects to `rizom.ai`. The ANBI page remains.

### 5. Interfaces

Discord, Slack, standalone `/ask`, native Studio Chat, and the shared Chat protocol ship today. Studio and Dashboard now use the consolidated React/StyleX application grammar; the exploratory Astryx migration was superseded before adoption. The remaining work is product acceptance and bounded follow-up rather than another control-system migration.

Plans:

- [public-ask.md](./plans/public-ask.md) — the whole Ask surface: record and display guest usage before any deployment opens production guest access, then take each site through its own content, door and enablement decisions.
- [studio-ux-overhaul.md](./plans/studio-ux-overhaul.md) — Studio arranged around what operators come to do: five fixed sections (Home, Library, Publish, Chat, Brain) that plugins place pages into, a focused editor where publishing is an action, and the remaining manual accessibility and release-candidate acceptance; defect fixes shipped, the writing loop next.
- [studio-grouping-definitions.md](./plans/studio-grouping-definitions.md) — document-owned groupings with convention-first type exclusions, shipped and deployed to smoke; live smoke acceptance remains.
- [operator-console-pwa.md](./plans/operator-console-pwa.md) — optional network-first installable shell without an offline-authoring claim.
- [email-reply-drafts.md](./plans/email-reply-drafts.md) — a reply the brain writes on request is saved into the mailbox's Drafts folder and sent from the mail program; the brain never sends a reply, and the dormant send backend is removed.
- [whatsapp-interface.md](./plans/whatsapp-interface.md) — WhatsApp direct messages and groups through our own Baileys adapter in `@brains/chat`: unofficial, on a dedicated number.
- [matrix-messaging.md](./plans/matrix-messaging.md) — the brain's own Matrix homeserver at its domain, live on smoke and rizom-team; a passkey sign-in on a deployed brain remains.
- [brain-web-chat-sdk-adapter.md](./plans/brain-web-chat-sdk-adapter.md) — parked strategy for deeper Chat SDK semantic alignment.
- [chat-interface-forms-modals.md](./plans/chat-interface-forms-modals.md) — parked transport-neutral structured forms.
- [message-feedback.md](./plans/message-feedback.md) — parked transport-neutral response feedback pending a real sink.
- [bilingual-sites.md](./plans/bilingual-sites.md) — sites in more than one language: languages declared once, every page built per language under its tag, copy stored per language, untranslated pages skipped; The Fourth in Traditional Chinese first.
- [translations.md](./plans/translations.md) — translation as one platform capability: a type marks its translatable fields, a translation is a language version file next to its entry, one merge for every type; replaces the translation blocks of forms and site-info, both live; site copy keeps its own entry per language.
- [site-copy-in-the-brain.md](./plans/site-copy-in-the-brain.md) — a site's words move out of its code into the brain, page by page: the default text is written once, then the brain's is the only one a build reads; The Fourth's contact page first.

### 6. Ecosystem

The `0.2` ecosystem target is a credible outside-author path, independently releasable site/theme packages, interoperable discovery, and selected domain packages—not a promise that every internal runtime surface is stable.

Site and theme packages already publish independently with standard peer metadata and exact hosted pins. React is the sole published JSX contract. Completed migration history belongs in package changelogs and the public authoring documentation, not standing plans.

Plans:

- [public-authoring-api-0.2.md](./plans/public-authoring-api-0.2.md) — **P0 release gate**: final-alpha evidence, release authorization, stable publication, and baseline freezing.
- [npm-package-boundaries.md](./plans/npm-package-boundaries.md) — narrow official package dependencies and prove an official package through public-only imports.
- [atproto-integration.md](./plans/atproto-integration.md) — finish the safe known-peer discovery tail before any Jetstream canary; later ingestion/feed work remains demand-gated.
- [trustflow-federation-integration.md](./plans/trustflow-federation-integration.md) — proposed asset-catalogue federation, gated on a real external catalogue endpoint.
- [cross-brain-entity-sharing.md](./plans/cross-brain-entity-sharing.md) — public content as pointers over ATProto, never copies, first used for the curated members' writing on `rizom.ai/foundation`; shared content later as read-only copies over A2A.
- [bd-priority-engine.md](./plans/bd-priority-engine.md) — in-flight opportunity capture, ranking, focus, and state suggestions.
- [lead-management.md](./plans/lead-management.md) — inbound qualification over the shared opportunity lifecycle, gated on the opportunity package.

### 7. Keep the framework sustainable

These reduce drag or preserve future options; they are not product bets and do not outrank the release train by default.

Active cleanup and infrastructure plans:

- [parallel-eval-workers.md](./plans/parallel-eval-workers.md) — parallelize multi-model eval subprocesses.
- [http-route-registry-hardening.md](./plans/http-route-registry-hardening.md) — continue security, matching, advertising, and cleanup beyond the shipped normalized registry.
- [turso-salvage.md](./plans/turso-salvage.md) — carry the engine-independent parts of the frozen Turso branch onto libSQL; `0.3` stays on libSQL.
- [frontmatter-hygiene.md](./plans/frontmatter-hygiene.md) — keep entity frontmatter to what a person authors or reads: a retired-fields mechanism with a rewrite on start, then verified trims of conversation memory, agents, publishing and small types.
- [local-model-runtime.md](./plans/local-model-runtime.md) — per-brain model selection for embeddings, text and images, with a local runtime sidecar; a fully local proof-of-concept brain (text + embeddings) by 2026-11-20 for the Mozilla Human-Scale AI application.

Research probes (parked):

- [alternative-site-renderer-spike.md](./plans/alternative-site-renderer-spike.md) — whether a renderer other than React earns its place at the prepared-build boundary.

## Product direction

`brains` is intentionally shaped around:

- self-hosted AI knowledge agents;
- markdown as durable source of truth;
- MCP as the default assistant integration layer;
- one brain per instance, composed from capability bundles;
- strong plugin boundaries instead of ad hoc application code; and
- site publishing from the same content graph that powers the agent.

It is not currently targeting:

- multi-tenant SaaS hosting;
- generic autonomous-agent orchestration; or
- a fully stable plugin SDK before `1.0`.

## Reference postures

- **headless** — `core`; no inbound listener.
- **personal** — `core + media + web + chat`; a private console without a public site.
- **professional publishing** — the full ladder through `federation`; the public production reference.
- **collective / team** — the team recipe with policy-only `team`; the active field-validation POC.

External examples should use the professional-publishing posture when they need the full product and the personal posture for the smallest browser-based brain. Rover/Relay/Ranger are historical names, not packages or runtime models.

## Stability

The framework remains pre-stable until `0.2.0` is explicitly nominated and published.

See [STABILITY.md](../STABILITY.md), [CHANGELOG.md](../CHANGELOG.md), and the [public release evidence](./public-release/evidence/AUTHORING_0.2.md).

## Related docs

- [README](../README.md)
- [Architecture Overview](./architecture-overview.md)
- [Brain Model](./brain-model.md)
- [Entity Model](./entity-model.md)
- [Plugin System](./plugin-system.md)
- [Theming Guide](./theming-guide.md)
