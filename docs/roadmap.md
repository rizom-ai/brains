# brains roadmap

Last updated: 2026-12-16

The [product strategy](./product-strategy.md) explains who Rizom Brain is for and why we prioritize a working product with a supported extension path. This roadmap records what comes next and what blocks release. Implementation details belong in the [active plans](./plans/README.md).

## Current status

`brains` is late in the `v0.2.0` alpha cycle. The canonical one-brain runtime, capability-bundle contract, React renderer, multi-user identity boundary, independent site/theme release lanes, native Studio Chat, the Studio overhaul, the closed public authoring boundary, durable binary assets for images and PDFs, and the frozen stored format have shipped. Changesets remains in prerelease mode.

The [nominated candidate](./public-release/evidence/AUTHORING_0.2.md), Brain alpha 1055 with Site alpha 261, passed the registry, packed, live and evaluation checks for `v0.2.0`. Deployment certification on approved canaries and `yeehaa.io`, a three-day soak and explicit authorization remain before stable publication.

Public Ask ships: on an eligible HTTPS site, setting the Brain's spending budget can open guest chat. The site and preview share that budget. There is no separate switch in Studio. Operators can block guest chat in configuration.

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
- the credentialed live authoring harness, personal/team eval suites and [direct-agent versus basic MCP comparison](./development-workflow.md#canonical-eval-workflow) complete with recorded, secret-safe evidence and zero accepted failures;
- the `public` / `shared` / `restricted` visibility contract and documented authoring exports receive final compatibility sign-off;
- the nominated alpha converges cleanly and remains healthy on approved canaries and `yeehaa.io`; and
- an explicit release decision authorizes prerelease exit, site-first stable publication, stable Brain publication, and freezing the `0.2.0` compatibility baseline.

Collective-posture field validation, Public Ask launch, opportunity prioritization, local AI, alternative databases, and other optional capabilities do **not** gate stable `v0.2.0`.

## Strategic roadmap

> **One brain, composed from capability bundles. Posture—from private personal use to public professional publishing or shared team memory—is configuration, not a separate product.**

The roadmap is organized around the product and its shared substrate: **§1 the brain and its bundles**, **§2 the postures being validated**, and **§3–§7 shared identity, operations, interfaces, ecosystem, and framework work**.

### 1. The brain and its bundles

The operator chooses trusted code, infrastructure, permissions and [which controls to delegate](../packages/brain-cli/docs/brain-yaml-reference.md#owner-delegation). Admins can manage shared connections and approved background work in [Studio](./studio.md), independently of installation. Individuals keep control of personal identities, sessions and grants. These controls do not change content visibility or provider selection policy.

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

Professional publishing remains the public reference. Prioritize the most frequent and severe obstacles to setup and first use.

Plans:

- [web-search-tool.md](./plans/web-search-tool.md) — provider-neutral, permission-gated, audited web search.
- [outbound-mcp-tools.md](./plans/outbound-mcp-tools.md) — parked proposal for a Brain’s agent to call selected tools on an external MCP server, starting with one approved read.
- [books.md](./plans/books.md) — a `book` plugin whose id paths carry book structure, an importer, and three read-only book brains (Friedrich, Karl, Sigmund) holding the authors' works from openly licensed sources; all three are live, and reseeding Friedrich with the Philologica and Homer remains.
- [seminar-proposals.md](./plans/seminar-proposals.md) — while public Ask is open, a visitor proposes the question just asked as a seminar with one button; it lands in the owner's Inbox, and only the owner holds it.
- [linkedin-import.md](./plans/linkedin-import.md) — an opt-in plugin that imports the owner's LinkedIn profile, skills and history into `anchor-profile` from Studio, through LinkedIn's DMA portability API (EEA) or an uploaded data export, merging without overwriting what the owner wrote; the profile basics are built, skills, history and the export upload remain.
- [linkedin-video.md](./plans/linkedin-video.md) — a social post carries a short MP4 video, held in the brain as a `video` entity, and the brain publishes it to LinkedIn with the post.
- [linkedin-publishing-connection.md](./plans/linkedin-publishing-connection.md) — the Anchor connects LinkedIn for publishing from Studio instead of a 60-day token in Bitwarden; the brain uses the stored token without a restart, warns before it expires, and renews in one click.
- [domain-actions.md](./plans/domain-actions.md) — the agent works through each plugin's own reads and actions, as typed tools named for the plugin, instead of reading Studio's pages through `workspace_read` and `workspace_run`; the Inbox moves first.
- [discussions.md](./plans/discussions.md) — the brain notices when its work is discussed elsewhere and lists the thread in the Inbox; the `discussions` and `hacker-news` plugins are built, Reddit, LinkedIn comments and reply drafts are not started.

### 2. The collective posture

The professional-publishing posture runs in production. The `team` posture remains the active field-validation POC: one shared brain should preserve speaker attribution, pick up decisions and action items from its chat spaces, retrieve team memory in context, and become a record participants actually refer back to.

The substrate exists: scoped conversation memory, first-pass attribution, configured shared-space trust, true runtime users, Admin/Anchor separation, and multi-user permission evals. Validation now requires sustained real use over weeks, not another authorization subsystem.

Plans:

- [team-posture-capabilities.md](./plans/team-posture-capabilities.md) — parked, demand-gated team-native capabilities such as meeting notes, shared drafts and a weekly team digest.

### 3. Trust and identity

The runtime identity boundary is shipped: private auth storage, distinct people, roles, per-user state, attribution, cross-interface identities, passkeys, invitations, signed A2A peer requests, and the brain as an OpenID Connect provider. An Admin can give one person read access to any content record, read in **Library → Shared with me**. The frontier is real-world trust calibration and completing operator-managed channel attachment without turning the runtime into a multi-tenant SaaS account system. The model is in [identity-and-trust.md](./architecture/identity-and-trust.md).

### 4. Hosting and operations

Brains should be installable, maintainable, observable, and recoverable by an operator. Current work is driven by the hosted personal-brain fleet but must remain posture-neutral.

Plans:

- [deploy-host-identity.md](./plans/deploy-host-identity.md) — verify each server before unattended deployments, separate provisioning from releases, and limit credentials to one brain.
- [brain-backup-and-recovery.md](./plans/brain-backup-and-recovery.md) — restore a whole brain on a new server from one verified, encrypted off-server backup, without relying on Git or the original disk.
- [bootstrap-secrets-bitwarden.md](./plans/bootstrap-secrets-bitwarden.md) — make `--push-to bitwarden` on the bootstrap commands store the secret in Bitwarden and map it in `.env.schema`, instead of pushing to GitHub.
- [artifacts-content-repos.md](./plans/artifacts-content-repos.md) — move pilot content repositories from GitHub to Cloudflare Artifacts, with a repo-scoped token per brain and Studio clone access for each user.
- [operational-alert-delivery.md](./plans/operational-alert-delivery.md) — deliver sustained operational degradation to a human over a path that survives a dead worker.
- [studio-git-remotes.md](./plans/studio-git-remotes.md) — connect a private GitHub repository in Studio without a restart. New fleet brains start without a repository, with nightly backups; existing ones keep theirs.
- [studio-git-move.md](./plans/studio-git-move.md) — let the owner of a brain that already has a Git repository move it to an empty private one of their own in Studio. The former repository is never changed, and nothing moves unasked.
- [git-sync-credentials.md](./plans/git-sync-credentials.md) — a brain without a content repo needs no Git token and keeps local history. Replacing fleet-wide credentials with repository-scoped GitHub App tokens overlaps the Artifacts move.
- [public-brain-hardening.md](./plans/public-brain-hardening.md) — what a brain open to the public needs by default: the visitor's real address behind the proxy, admission limits without a 1,000 ceiling, edge caching the brain owns, a one-command fleet bump, browser code as tested modules, a capacity report, and change notices that name entries.

### 5. Interfaces

Discord, Slack, Matrix, [team rooms in Studio](../plugins/matrix-server/README.md), standalone `/ask`, native Studio Chat, the WebDAV drive, the Obsidian plugin, and the shared Chat protocol ship today. Studio and Dashboard use the consolidated React/StyleX application grammar, arranged in five fixed sections. The remaining work is product acceptance and bounded follow-up rather than another control-system migration.

[Installable Studio](./capabilities/a59-installable-studio.md) has shipped on desktop, Android and iOS. It needs a connection and offers a retry page when the brain is unreachable.

Conversational views have shipped: ask in Chat or beside Opportunities, Tasks or the Calendar, and the real page opens and narrows with the conversation. The private Library selection stays beside it. Its conversation survives a reload, cannot be shared and also covers Map and Timeline, which a page beside Chat does not. Retire it only once those have an equal.

Project reviews have shipped: ask in private Chat how a project stands, whether it is ready for a fund, for a draft application, or what changed. See [Studio](./studio.md).

Plans:

- [email-reply-drafts.md](./plans/email-reply-drafts.md) — a reply the brain writes on request is saved into the mailbox's Drafts folder and sent from the mail program; the brain never sends a reply, and the dormant send backend is removed.
- [entry-comments.md](./plans/entry-comments.md) — people who can read an entry comment on a passage of it, answer in the thread and resolve it, in Studio, Obsidian and Neovim; a thread is an entity of its own and stays with its passage while the entry is edited.
- [group-places.md](./plans/group-places.md) — one brain for an organization whose circles see different things: a group works in its own room, rights are set per group and kind of record, and nothing leaves a room unless someone moves it.
- [whatsapp-interface.md](./plans/whatsapp-interface.md) — WhatsApp direct messages and groups through our own Baileys adapter in `@brains/chat`: unofficial, on a dedicated number.
- [brain-web-chat-sdk-adapter.md](./plans/brain-web-chat-sdk-adapter.md) — parked strategy for deeper Chat SDK semantic alignment.
- [chat-interface-forms-modals.md](./plans/chat-interface-forms-modals.md) — parked transport-neutral structured forms in chat, separate from the shipped site forms engine.
- [message-feedback.md](./plans/message-feedback.md) — parked transport-neutral response feedback pending a real sink.
- [translations.md](./plans/translations.md) — translation as one platform capability: a type marks its translatable fields, a translation is a language version file next to its entry, one merge for every type; replaces the translation blocks of forms and site-info, both live; site copy keeps its own entry per language.
- [site-copy-in-the-brain.md](./plans/site-copy-in-the-brain.md) — a site's words live in the brain: the default text is written once, then the brain's is the only one a build reads; every page and menu of The Fourth, rizom.ai and rizom.work is done and the option is gone; only The Fourth's `{email}` remains.
- [form-from-files.md](./plans/form-from-files.md) — a form's tables come in from files: Studio hands out a table as CSV and reads it back, or the brain reads the owner's own file and proposes the changes; every change is reviewed beside the current value before it is applied. Phases 1 and 2 built.

### 6. Ecosystem

The `0.2` ecosystem target is a credible outside-author path, independently releasable site/theme packages, interoperable discovery, and selected domain packages—not a promise that every internal runtime surface is stable.

Site and theme packages already publish independently with standard peer metadata and exact hosted pins. React is the sole published JSX contract. Completed migration history belongs in package changelogs and the public authoring documentation, not standing plans.

Plans:

- [public-authoring-api-0.2.md](./plans/public-authoring-api-0.2.md) — the stable release: deployment certification, the soak, release authorization, stable publication and baseline freezing.
- [npm-package-boundaries.md](./plans/npm-package-boundaries.md) — narrow official package dependencies and prove an official package through public-only imports.
- [atproto-integration.md](./plans/atproto-integration.md) — finish the safe known-peer discovery tail before any Jetstream canary; later ingestion/feed work remains demand-gated.
- [trustflow-federation-integration.md](./plans/trustflow-federation-integration.md) — proposed asset-catalogue federation, gated on a real external catalogue endpoint.
- [opportunity-pipeline.md](./plans/opportunity-pipeline.md) — one record per opportunity with status, deadline, and decision date; the pipeline as views instead of hand-maintained notes. The entity is built (A58); the board brain runs it first.
- [lead-management.md](./plans/lead-management.md) — email intake into the opportunity pipeline, gated on the opportunity entity.

### 7. Keep the framework sustainable

These reduce drag or preserve future options.

Active cleanup and infrastructure plans:

- [parallel-eval-workers.md](./plans/parallel-eval-workers.md) — parallelize multi-model eval subprocesses.
- [http-route-registry-hardening.md](./plans/http-route-registry-hardening.md) — continue security, matching, advertising, and cleanup beyond the shipped normalized registry.
- [turso-salvage.md](./plans/turso-salvage.md) — carry the engine-independent parts of the frozen Turso branch onto libSQL; the first three phases are built, and `0.3` stays on libSQL.

Research probes (parked):

- [alternative-site-renderer-spike.md](./plans/alternative-site-renderer-spike.md) — whether a renderer other than React earns its place at the prepared-build boundary.

## Reference postures

- **headless** — `core`; no inbound listener.
- **personal** — `core + media + web + chat`; a private console without a public site.
- **professional publishing** — the full ladder through `federation`; the public production reference.
- **collective / team** — the team recipe with policy-only `team`; the active field-validation POC.

External examples should use the professional-publishing posture when they need the full product and the personal posture for the smallest browser-based brain. Rover/Relay/Ranger are historical names, not packages or runtime models.

## Stability

The product remains in alpha until `0.2.0` is explicitly nominated and published. The [public authoring API](./public-release/AUTHORING_API_0.2.md) defines the intended `0.2.x` compatibility commitment, not the entire plugin runtime.

See [STABILITY.md](../STABILITY.md), [CHANGELOG.md](../CHANGELOG.md), and the [public release evidence](./public-release/evidence/AUTHORING_0.2.md).

## Related docs

- [README](../README.md)
- [Architecture Overview](./architecture-overview.md)
- [Brain Model](./brain-model.md)
- [Entity Model](./entity-model.md)
- [Plugin System](./plugin-system.md)
- [Theming Guide](./theming-guide.md)
