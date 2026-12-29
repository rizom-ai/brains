# Plan: Team-Posture Capabilities

Last updated: 2026-12-05

## Status

Parked — demand-gated. The [`team` bundle](../brain-model.md) ships the collaboration _substrate_ (conversation-memory `shared`, docs, and the trusted-collaborator permission posture). This plan tracks the team-**native** capabilities that would make the collective posture distinctive — more than "the personal posture minus publishing." None are required for the current POC; build each when real team usage forces it. The former preset/tier mechanics were superseded by the shipped bundle model. Part of the list below now exists in other shapes; what remains is meeting notes, a team-shaped weekly digest, shared drafts, the Notion and HackMD bridges, and the nav/route policy question.

## Context

A team brain that only captures notes/links and summarizes conversations is the personal posture minus its individual focus. To differentiate, the collective posture needs artifacts and workflows that are _inherently_ about multiple people co-authoring understanding. These are deferred deliberately: each should be designed as a dedicated plugin with a Brains-native shape, not by reusing the publishing/newsletter stack.

These capabilities assume the §3 trust/identity substrate, which has shipped in [`shell/auth-service`](../../shell/auth-service/README.md), for real per-person attribution.

## Distinctive capabilities (prioritized)

If the goal is to make the collective posture stand on its own, this is the order that buys differentiation fastest:

1. **`meeting-notes`** — capture and structure meeting transcripts. The most concrete "team" artifact after basic notes.
2. **`decision-record`** — decision logs with rationale. Decisions, insights and action items are conversation-memory entity types, picked up from team channels and conversations or recorded by hand, and shown on Studio's Memory page. An ADR-style record would extend the `decision` entity rather than add a new type.
3. **`rag-qa`** — conversational Q&A over the brain ("ask the team"). Roughly covered by the `/ask` page with its `ask-content` presentation and by `network_ask` across peer brains.
4. **`team-digest`** — scheduled "what the team did this week" rollup. Needs a team-native product shape _before_ reusing the existing content-pipeline/newsletter machinery.

Second tier, clearly team-shaped but heavier or less proven:

- **`knowledge-graph`** — a discovery aid for large knowledge bases. Partly covered by `plugins/knowledge-map`, which shows the corpus in semantic space with topic territories as a site section and a Dashboard widget.
- **`shared-drafts`** — live collaborative editing on entities. Hard, but very team-shaped.
- **`task-tracker`** — lightweight team tasks. Covered by `plugins/action-board`: action items from team channels on an entity-shaped Board, with blocked items in the Inbox.

## Source integrations (deferred)

Team source bridges worth adding once the import/sync UX is scoped — read-only bridges first:

- **`obsidian-vault`** — shipped as `plugins/obsidian-vault`, then folded into the Rizom Brain plugin for Obsidian (`packages/obsidian-plugin`); no longer deferred.
- **`notion`** — useful team source integration; scope the read-only bridge UX first. (The earlier `plugins/notion` MCP bridge and its `shared/mcp-bridge` base were deleted as dead code; recover from git history if useful.)
- **`hackmd`** — collaborative-doc import bridge; not required for the first POC loop. (The earlier `plugins/hackmd` bridge was likewise deleted; recover from git history if useful.)

## Open design questions

- **Content-entity nav/route policy.** `docs` and `decks` already add public routes; future team types (decision records, meeting notes, digests) need explicit nav/route policy instead of inheriting the publishing posture's assumptions.
- **`team-digest` product shape.** Define it as a team-specific surface before reaching for the publishing/newsletter stack — otherwise it collapses back into a diminished personal posture.

## Related plans

- [Brain model](../brain-model.md) — defines the shipped `team` bundle these capabilities extend.
- [`shell/auth-service`](../../shell/auth-service/README.md) — the shipped per-person identity substrate real team attribution depends on.
