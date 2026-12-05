# brains roadmap

Last updated: 2026-12-05

This is the public-facing view of where `brains` is headed. It records product direction and release readiness; implementation detail belongs in the active plans under [`docs/plans`](./plans/README.md).

## Current status

`brains` is late in the `v0.2.0` alpha cycle. The latest published core release is `@rizom/brain@0.2.0-alpha.864`. The canonical one-brain runtime, capability-bundle contract, React renderer, multi-user identity boundary, independent site/theme release lanes, native Studio Chat, the Studio overhaul, the closed public authoring boundary, durable binary assets for images and PDFs, and the frozen stored format have shipped. Changesets remains in prerelease mode.

What remains of `v0.2.0` is release certification. `0.2.0-alpha.744` was nominated on 2026-11-18 and passed gates 1–4, but the stored-format freeze and later additions to the authoring contract landed after it, so it no longer carries the intended stable source. The next step is to nominate a new final alpha, rerun the registry/packed/live/eval evidence against that exact source, prove it on approved canaries and `yeehaa.io`, and obtain explicit authorization before stable publication.

Public Ask is a separate product rollout, not a stable-release gate. Its guest runtime, budgeted guest policy, durable usage record and Studio guest-chat monitor are built, and admission stays default-off on every deployment. Guest admission is per deployment, so no site inherits another's authorization, budget or spend. A production policy shape, launch gates and each site's explicit enablement remain.

What exists today:

- one Bun-based CLI and runtime published through `@rizom/brain`;
- one canonical brain definition with nine capability bundles plus policy-only `team`;
- markdown-backed entities with typed frontmatter, one frozen stored format, and directory synchronization;
- MCP-native tools/resources, signed A2A, agent discovery, Discord/Slack/Matrix, Web Chat, email, and a chat REPL;
- built-in HTTP hosting, passkey/OAuth authentication with the brain as an OpenID Connect provider, multi-user roles, People/Admin surfaces, and connected delivery channels;
- a WebDAV drive and an Obsidian plugin for working on a brain's notes from the desktop;
- static-site generation with independently versioned site and theme packages, and sites in more than one language;
- React 19 for static SSR and client JSX, with shared StyleX application controls;
- the professional-publishing posture running as the public reference brain; and
- Kamal-based self-hosted deployment with exact package pins, verified backups, health gates, and shared-image verification.

### What stable `v0.2.0` means

`v0.2.0` is a packaging and compatibility milestone. The structural migrations that previously gated it are complete. A release candidate is ready when:

- the intended stable source, including the public authoring boundary, durable binary asset storage for images and PDFs, and the frozen stored format, is merged and published as one exact final alpha;
- all eight external authoring fixtures pass declaration, package-boundary, packed-runtime, and exact-registry checks against that alpha and its compatible Site SDK;
- the credentialed live authoring harness and the personal/team eval suites complete with recorded, secret-safe evidence and zero accepted failures;
- the `public` / `shared` / `restricted` visibility contract and documented authoring exports receive final compatibility sign-off;
- the nominated alpha converges cleanly and remains healthy on approved canaries and `yeehaa.io`; and
- an explicit release decision authorizes prerelease exit, site-first stable publication, stable Brain publication, and freezing the `0.2.0` compatibility baseline.

Collective-posture field validation, Public Ask launch, opportunity prioritization, local AI, alternative databases, and other optional capabilities do **not** gate stable `v0.2.0`.

### Current execution focus

An existing worktree does not automatically outrank release work.

| Priority | Outcome                       | Current execution                                                                                                                                                                       |
| -------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **P0**   | Nominate a new final alpha    | `alpha.744` predates the stored-format freeze. Publish one final alpha that carries it, then rerun exact registry, packed, live and eval evidence and certify canaries and `yeehaa.io`. |
| **P0**   | Release stable `v0.2.0`       | Request explicit stable-release authorization, then publish the Site SDK first, publish Brain, and freeze the `0.2.0` compatibility baseline.                                           |
| **P1**   | Open Public Ask in production | The usage record and monitor are built. Add the production policy shape and launch gates, then decide enablement site by site. Production guest admission stays off until then.         |
| **P2**   | Site copy and translations    | Move each site's words into the brain (The Fourth is done; rizom.ai, rizom.work, the hub and docs follow) and build what translations still lack.                                       |
| **P2**   | Studio UX pass                | Work through the findings of the full UX check, one phase per PR, each taken through to smoke.                                                                                          |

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
- **`federation`** — AT Protocol publication, and references to what other brains publish;
- **`matrix`** — the brain's own Matrix homeserver at its domain; and
- **`team`** — policy only: shared memory, team instructions, and trusted collaborator permissions.

`headless`, `personal`, `professional`, and `team` recipes expand to explicit `brain.yaml` configuration documented in [brain-model.md](./brain-model.md). The retired Rover/Relay/Ranger packages and runtime presets no longer participate in build, boot, evaluation, initialization, or deployment.

The personal-publishing posture remains the public reference. Product improvements should be driven by durable user friction, weighted by frequency and severity, with disproportionate attention to setup and first-run experience.

Plans:

- [web-search-tool.md](./plans/web-search-tool.md) — provider-neutral, permission-gated, audited web search.
- [books.md](./plans/books.md) — a `book` plugin whose id paths carry book structure, an importer, and three read-only book brains (Friedrich, Karl, Sigmund) holding the authors' works from openly licensed sources; all three are live, and reseeding Friedrich with the Philologica and Homer remains.
- [seminar.md](./plans/seminar.md) — a `suspicion` brain that puts one question to Karl, Friedrich and Sigmund at once and keeps their exchange as a seminar on its own site, each answer cited to its author's brain; live with its first four seminars, its verification checks remain.
- [seminar-proposals.md](./plans/seminar-proposals.md) — while public Ask is open, a visitor proposes the question just asked as a seminar with one button; it lands in the owner's Inbox, and only the owner holds it.
- [generation-voice-and-prompt-freshness.md](./plans/generation-voice-and-prompt-freshness.md) — the style guide governs voice and form over templates, each template is sent once, and materialized prompt copies stay fresh; shipped, deleting `yeehaa.io`'s legacy prompt copies and reviewing fresh drafts remain.
- [linkedin-import.md](./plans/linkedin-import.md) — an opt-in plugin that imports the owner's LinkedIn profile, skills and history into `anchor-profile` from Studio, through LinkedIn's DMA portability API (EEA) or an uploaded data export, merging without overwriting what the owner wrote; the profile basics are built, skills, history and the export upload remain.
- [stage.md](./plans/stage.md) — presentations in layers: a `stage` entity in markdown whose screens keep their place, turn over and hold detail behind them, shown in presenting or reading mode; anyone can paste markdown on a brain's site and get a link to a stage, and a brain owner's stages are written from their own notes.

### 2. The collective posture

The professional-publishing posture runs in production. The `team` posture remains the active field-validation POC: one shared brain should preserve speaker attribution, pick up decisions and action items from its chat spaces, retrieve team memory in context, and become a record participants actually refer back to.

The substrate exists: scoped conversation memory, first-pass attribution, configured shared-space trust, true runtime users, Admin/Anchor separation, and multi-user permission evals. Validation now requires sustained real use over weeks, not another authorization subsystem.

Plans:

- [conversation-insights.md](./plans/conversation-insights.md) — insights picked up from team channels beside action items and decisions, built behind `captureInsights` with Studio's Memory page; a two-week trial on the team brain decides whether it becomes a default.
- [team-posture-capabilities.md](./plans/team-posture-capabilities.md) — parked, demand-gated team-native capabilities such as meeting notes, shared drafts and a weekly team digest.

### 3. Trust and identity

The runtime identity boundary is shipped: private auth storage, distinct people, roles, per-user state, attribution, cross-interface identities, passkeys, invitations, signed A2A peer requests, and the brain as an OpenID Connect provider. The frontier is real-world trust calibration and completing operator-managed channel attachment without turning the runtime into a multi-tenant SaaS account system.

Plans:

- [identity-and-trust.md](./plans/identity-and-trust.md) — the shared subject, channel, provenance, and trust model.
- [operator-runtime-db.md](./plans/operator-runtime-db.md) — the runtime mount and backups are in place; a shared operator store waits for a second consumer.
- [onboarding-ai-tools.md](./plans/onboarding-ai-tools.md) — an Account → AI tools tab with the MCP address and per-client steps, and shorter onboarding emails; shipped, connecting each listed client to a deployed brain remains.

### 4. Hosting and operations

Brains should be installable, maintainable, observable, and recoverable by an operator. Current work is driven by the hosted personal-brain fleet but must remain posture-neutral.

Plans:

- [bootstrap-secrets-bitwarden.md](./plans/bootstrap-secrets-bitwarden.md) — make `--push-to bitwarden` on the bootstrap commands store the secret in Bitwarden and map it in `.env.schema`, instead of pushing to GitHub.
- [artifacts-content-repos.md](./plans/artifacts-content-repos.md) — move pilot content repositories from GitHub to Cloudflare Artifacts, with a repo-scoped token per brain and Studio clone access for each user.
- [operational-alert-delivery.md](./plans/operational-alert-delivery.md) — deliver sustained operational degradation to a human over a path that survives a dead worker.
- [git-sync-credentials.md](./plans/git-sync-credentials.md) — revalidate optional remote configuration and replace fleet-wide static Git credentials with short-lived, repository-scoped GitHub App tokens; its fleet phase overlaps the Artifacts move.
- [rizom-three-sites.md](./plans/rizom-three-sites.md) — Rizom's web presence on two sites: `rizom.ai` for the Foundation and the platform it holds (docs, the Foundation's home, members' writing at `/writing` and one events calendar at `/events`) and `rizom.work` for the B.V.; both are live and `rizom.foundation` redirects to `rizom.ai`. The ANBI page remains.

### 5. Interfaces

Discord, Slack, Matrix, standalone `/ask`, native Studio Chat, the WebDAV drive, the Obsidian plugin, and the shared Chat protocol ship today. Studio and Dashboard use the consolidated React/StyleX application grammar, arranged in five fixed sections. The remaining work is product acceptance and bounded follow-up rather than another control-system migration.

Plans:

- [public-ask.md](./plans/public-ask.md) — the whole Ask surface: the usage record and guest monitor are built; a production policy shape, launch gates and each site's content, door and enablement decisions remain.
- [studio-ux-overhaul.md](./plans/studio-ux-overhaul.md) — Studio arranged around what operators come to do: five fixed sections, a focused editor where publishing is an action; shipped, a calendar, a lifecycle declaration, more palette actions and manual accessibility acceptance remain.
- [studio-ux-pass.md](./plans/studio-ux-pass.md) — the findings of a full UX check of Studio and the dashboard, fixed in phases: actions that say what they do, where people are, plain words, contrast; phases 2 and 3 are built.
- [operator-console-pwa.md](./plans/operator-console-pwa.md) — optional network-first installable shell without an offline-authoring claim.
- [email-reply-drafts.md](./plans/email-reply-drafts.md) — a reply the brain writes on request is saved into the mailbox's Drafts folder and sent from the mail program; the brain never sends a reply, and the dormant send backend is removed.
- [whatsapp-interface.md](./plans/whatsapp-interface.md) — WhatsApp direct messages and groups through our own Baileys adapter in `@brains/chat`: unofficial, on a dedicated number.
- [matrix-messaging.md](./plans/matrix-messaging.md) — the brain's own Matrix homeserver at its domain, live on smoke and rizom-team; a passkey sign-in on a deployed brain remains.
- [brain-web-chat-sdk-adapter.md](./plans/brain-web-chat-sdk-adapter.md) — parked strategy for deeper Chat SDK semantic alignment.
- [chat-interface-forms-modals.md](./plans/chat-interface-forms-modals.md) — parked transport-neutral structured forms in chat, separate from the shipped site forms engine.
- [message-feedback.md](./plans/message-feedback.md) — parked transport-neutral response feedback pending a real sink.
- [translations.md](./plans/translations.md) — translation as one platform capability: a type marks its translatable fields, a translation is a language version file next to its entry, one merge for every type; replaces the translation blocks of forms and site-info, both live; site copy keeps its own entry per language.
- [site-copy-in-the-brain.md](./plans/site-copy-in-the-brain.md) — a site's words move out of its code into the brain, page by page: the default text is written once, then the brain's is the only one a build reads; every page of The Fourth is done, its menu and footer words and the other four sites remain.

### 6. Ecosystem

The `0.2` ecosystem target is a credible outside-author path, independently releasable site/theme packages, interoperable discovery, and selected domain packages—not a promise that every internal runtime surface is stable.

Site and theme packages already publish independently with standard peer metadata and exact hosted pins. React is the sole published JSX contract. Completed migration history belongs in package changelogs and the public authoring documentation, not standing plans.

Plans:

- [public-authoring-api-0.2.md](./plans/public-authoring-api-0.2.md) — **P0 release gate**: a new final alpha after the stored-format freeze, its evidence, release authorization, stable publication, and baseline freezing.
- [npm-package-boundaries.md](./plans/npm-package-boundaries.md) — narrow official package dependencies and prove an official package through public-only imports.
- [atproto-integration.md](./plans/atproto-integration.md) — finish the safe known-peer discovery tail before any Jetstream canary; later ingestion/feed work remains demand-gated.
- [trustflow-federation-integration.md](./plans/trustflow-federation-integration.md) — proposed asset-catalogue federation, gated on a real external catalogue endpoint.
- [cross-brain-entity-sharing.md](./plans/cross-brain-entity-sharing.md) — public content as pointers over ATProto, never copies, used for members' writing on `rizom.ai/writing`, and shared content as signed read-only copies over A2A; both are built, the early change signal waits on the Jetstream known-peer fix.
- [bd-priority-engine.md](./plans/bd-priority-engine.md) — opportunity capture, ranking, focus, and state suggestions; dormant on its branch since August, and its shared-Inbox blocker has shipped.
- [lead-management.md](./plans/lead-management.md) — inbound qualification over the shared opportunity lifecycle, gated on the opportunity package.

### 7. Keep the framework sustainable

These reduce drag or preserve future options; they are not product bets and do not outrank the release train by default.

Active cleanup and infrastructure plans:

- [parallel-eval-workers.md](./plans/parallel-eval-workers.md) — parallelize multi-model eval subprocesses.
- [http-route-registry-hardening.md](./plans/http-route-registry-hardening.md) — continue security, matching, advertising, and cleanup beyond the shipped normalized registry.
- [turso-salvage.md](./plans/turso-salvage.md) — carry the engine-independent parts of the frozen Turso branch onto libSQL; the first three phases are built, and `0.3` stays on libSQL.
- [frontmatter-hygiene.md](./plans/frontmatter-hygiene.md) — keep entity frontmatter to what a person authors or reads; the retired-fields mechanism and the trims are built, retiring the agent card fields remains.
- [local-model-runtime.md](./plans/local-model-runtime.md) — per-brain model selection for embeddings, text and images, with a local runtime sidecar; the fully local proof-of-concept brain exists, and fleet opt-in and a local image backend remain.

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
