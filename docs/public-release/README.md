# brains

**Run an AI agent built from your own knowledge.** Capture content as plain markdown files. Serve a website. Talk to it via Claude Desktop, Discord, or the CLI. Sync everything to git. Swap AI providers without rewriting a thing.

`brains` is an open framework for building self-hosted personal AI agents. You define what content types your brain understands, which integrations it has, and how it connects to the outside world. The framework handles the orchestration: storage, embeddings, MCP/A2A protocols, AI generation, site building, deployment.

> **Status:** See the [repository README](../../README.md) for the current release status and the [canonical stability policy](../../STABILITY.md) for compatibility commitments.

> **Contribution model:** maintainer-only development. Bug reports and small fixes welcome; large feature PRs are not accepted right now. See [CONTRIBUTING.md](CONTRIBUTING.md) for the rationale and exit criteria.

---

## What this is for

- Self-hosting an AI agent that knows what _you_ know — your blog posts, notes, links, decks, projects, contacts
- Treating your knowledge as plain markdown files you own forever, not rows in someone else's database
- Exposing that knowledge to AI assistants (Claude Desktop, Cursor, Copilot Chat) via the Model Context Protocol
- Publishing a static site driven by the same content, with built-in blog / portfolio / decks / link collections
- Running it cheaply on a single small VM (deploys fit comfortably on a €5/month Hetzner instance)
- Choosing your own AI provider — Anthropic, OpenAI, local models via OpenAI-compatible APIs, or your own bridge

## What this is **not** for

- A SaaS replacement. There's no hosted "brains as a service." You run it.
- A multi-tenant platform. One brain per instance. If you want a shared team brain, deploy a brain that the team connects to.
- A general-purpose AI agent framework. The opinionated entity model and plugin lifecycle are designed for _personal knowledge agents specifically_. If you're building a coding agent or a customer support bot, use something else.
- A drop-in Notion/Obsidian replacement. There are import/export plugins, but the storage and access model is its own thing.
- A research project in autonomous agents. Brains are explicitly tool-using assistants under user control, not autonomous loops.

---

## Quickstart

Follow the [quickstart](../../README.md#quickstart) to install the runtime, configure the model and register a passkey. A personal brain serves its browser and HTTP interfaces on a single listener. For the default port, supported flags and client setup, see the [stability policy](../../STABILITY.md#http-and-mcp-clients) and [MCP connection instructions](../../README.md#connect-claude-cursor-or-another-mcp-client).

---

## How it works

```
brain.yaml (instance config)
  + canonical definition and explicit bundles
  = a running brain
    ├── Entities       typed content: blog post, link, deck, project, note, ...
    ├── Plugins        services and integrations: site builder, git sync, analytics, ...
    ├── Interfaces     transports: MCP, A2A, Discord/Slack, email, web chat, CLI
    └── Shell          core orchestration: storage, AI, jobs, messaging
```

The **canonical brain definition** is an ordered catalog of entities, plugins, and interfaces declared via `defineBrain()`. Fixed bundles compose that catalog deterministically.

A **brain instance** selects explicit bundles in `brain.yaml` and supplies its own identity, domain, theme, plugin config, permissions, and content.

**Entities** are typed content whose domain metadata schema is declared with `defineEntity()`. The runtime composes storage fields, markdown/frontmatter handling, validation, persistence, and search indexing.

**Packages** extend the brain through one declarative family:

- `defineEntityPackage()` — durable content and deterministic projections;
- `defineServicePlugin()` — tools, jobs, resources, templates, and integrations;
- `defineInterface()` — non-chat routes and supervised listeners;
- `defineMessageInterface()` — conversational and outbound channels; and
- `defineSite()` from `@rizom/site` — layouts, content sections, routes, and assets.

External packages default-export a definition. A brain-definition package imports those defaults and composes typed configured references through `use()`, `defineBundle()`, and `defineBrain()`. Runtime classes and YAML-loaded factories are not public authoring contracts. See the [exact `0.2` authoring ledger](./AUTHORING_API_0.2.md) and [alpha migration guide](./AUTHORING_0.2_MIGRATION.md).

**Interfaces** are how users and other agents talk to your brain. Built in: MCP, A2A, Discord/Slack, email, Web Chat, and the chat REPL. HTTP hosting is infrastructure rather than a public extension contract: the runtime owns the one HTTP listener and serves the routes interfaces declare.

For the deeper picture: [Architecture Overview](../architecture-overview.md), [Plugin System](../plugin-system.md), [Entity Model](../entity-model.md).

---

## Configuration

The canonical brain is configured per instance via `brain.yaml`:

```yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - media
  - automation
  - web
  - chat
  - site
  - publishing
  - federation
site:
  package: "@brains/site-default"
  theme: "@rizom/theme-default"
domain: mybrain.example.com

anchors:
  - "discord:000000000000000000"

plugins:
  directory-sync:
    git:
      repo: your-org/your-content
      authToken: ${GIT_SYNC_TOKEN}
  # Static MCP token, local development only; a production brain refuses it:
  # mcp:
  #   authToken: ${MCP_AUTH_TOKEN}
```

Secrets stay in `.env`; everything else goes in `brain.yaml`. Full reference: [packages/brain-cli/docs/brain-yaml-reference.md](../../packages/brain-cli/docs/brain-yaml-reference.md).

---

## Compatibility

| Requirement      | Version                                            |
| ---------------- | -------------------------------------------------- |
| **Bun**          | ≥ 1.5.0                                            |
| **OS**           | macOS 13+, Linux (x64 and arm64), Windows via WSL2 |
| **Node**         | not supported as a runtime — Bun-only              |
| **Architecture** | x64, arm64                                         |

The CLI lists `@libsql/client` as an optional dependency. Image processing uses Bun's built-in `Bun.Image` pipeline, so packaged brains do not install a separate native image addon.

---

## Deployment

`brain init <dir> --deploy --domain mybrain.example.com` scaffolds a GitHub Actions + Kamal pipeline for a self-hosted instance. Replace the example with your domain. Configure the server, secrets and TLS before deploying; generating the files does not provision a server.

See the [deployment guide](../../packages/brain-cli/docs/deployment-guide.md) for the full flow. Reference brains run on Hetzner Cloud at €5–10/month.

---

## What's in this repository

```
packages/brain-cli/   Canonical definition, recipes, runtime assets, and the @rizom/brain CLI
packages/brains-ops/  Operator CLI for fleets: @rizom/ops
packages/site/        Site authoring surface: @rizom/site
packages/ui/          React components for sites and plugin views: @rizom/brain-ui
shell/                Core framework: orchestration, storage, AI, MCP, jobs, messaging
shared/               Utilities and primitives: themes, UI components, types, test helpers
entities/             Built-in entity types: blog, link, deck, project, note, topic, ...
plugins/              Built-in service plugins: site-builder, git sync, analytics, ...
interfaces/           Built-in interfaces: MCP, A2A, Discord, web chat, CLI
sites/                Site packages: the built-in default, personal, professional and
                      organization sites, and the published @rizom/site-* packages
docs/                 Architecture, plugin development, deployment, theming
```

---

## Documentation

- [Architecture overview](../architecture-overview.md)
- [Brain model + instance configuration](../brain-model.md)
- [Entity model](../entity-model.md)
- [Plugin system](../plugin-system.md) and [external plugin authoring](../external-plugin-authoring.md)
- [`brain.yaml` reference](../../packages/brain-cli/docs/brain-yaml-reference.md)
- [Theming guide](../theming-guide.md)
- [Deployment](../../packages/brain-cli/docs/deployment-guide.md)
- [Stability commitments](../../STABILITY.md)
- [Roadmap](../roadmap.md)

---

## License

Split model: the core (runtime, brain models, agents, CLI, deploy tooling, apps) is [AGPL-3.0-only](../../LICENSE); the SDK and contract packages (`@rizom/site`, `@rizom/brain-ui`, `@rizom/theme-default`, `@rizom/theme-rizom-ai`, `@rizom/theme-books`, `@rizom/theme-thefourth`, `@brains/contracts`, `@brains/atproto-contracts`, `@brains/brand-rizom`, `@brains/assets`) are Apache-2.0. Plugins, themes, and site packages built against the Apache-licensed interfaces are not considered derivative works of the runtime and may be licensed however their authors choose.

## Security

Security issues: see [SECURITY.md](SECURITY.md). **Do not file public issues for vulnerabilities.**

## Contributing

This project is in maintainer-only development mode. Bug reports and small fixes are welcome; large feature PRs are not accepted right now. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full model and the criteria for opening up.
