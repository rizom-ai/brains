# brains

**A self-hosted AI knowledge agent that reads and writes your markdown.**

`brains` lets you run an AI assistant around files you own. Your notes, posts, pages, images, and profile data live as markdown in a local `brain-data/` folder. The running brain can search that content, update it, expose it to tools like Claude or Cursor, and publish a static website from the same source.

> **Status:** `0.2.0` alpha. A candidate is nominated for stable `0.2.0` and passed its registry, packed, live and evaluation checks; deployment certification, a soak and explicit authorization remain before stable publication. It works today, but APIs outside the documented `0.2` candidate surface may still change before `1.0`. See [the roadmap](docs/roadmap.md) and [STABILITY.md](STABILITY.md).

## Who this is for

Use `brains` if you want to:

- keep your knowledge in markdown instead of a hosted app
- run a personal or site-focused AI assistant on your own machine or server
- connect that assistant to Claude Desktop, Cursor, or other MCP clients
- publish a website from the same content the assistant uses
- customize behavior with plugins when the defaults are not enough

It is **not** a hosted SaaS, a Notion/Obsidian clone, or a stable third-party plugin platform yet.

## Quickstart

Install Bun first, then:

```bash
bun add -g @rizom/brain
brain init mybrain --recipe personal
cd mybrain
bun install
# If you skipped the key prompt, copy .env.example to .env and set OPENAI_API_KEY
bunx brain start
```

This creates a new brain instance with:

- `brain.yaml` — main configuration
- `.env.example` and `.env.schema` — environment/secrets reference
- `package.json` — pins the runtime package
- `tsconfig.json`, `.gitignore`, and a local `README.md`
- `brain-data/` — created/seeded on first run when file sync is active

On first start, instances with the `web` bundle (including personal) print a one-time `/setup` URL. Open it locally, register a passkey, and use that passkey for browser and OAuth-based MCP access. Auth state is stored in `./data/auth`; keep it when deploying or backing up.

**Before importing notes:** Markdown without a visibility setting defaults to `public`, even on a personal brain. Use `visibility: restricted` in the YAML frontmatter for admin-only notes. See [import and backup guidance](docs/guides/self-hosting.md#bring-a-folder) and [Getting Started](packages/brain-cli/docs/getting-started.md).

## Connect Claude, Cursor, or another MCP client

MCP is the protocol many AI apps use to connect to external tools and data.

For a running personal brain, connect an OAuth-capable client to `http://localhost:8080/mcp` and approve access in the browser.

For stdio instead, stop the running instance. The client will launch it. Add `mcp` under the existing `plugins` key in `brain.yaml`:

```yaml
plugins:
  mcp:
    transport: stdio
```

Point the client at your brain directory:

```json
{
  "mcpServers": {
    "mybrain": {
      "command": "brain",
      "args": ["start"],
      "cwd": "/absolute/path/to/mybrain"
    }
  }
}
```

The brain logs to stderr in this mode and stops when the client disconnects. If the client cannot find `brain`, use the absolute path that `which brain` prints. See [Interface Setup](docs/interface-setup.md#stdio-mcp).

For HTTP MCP after deployment:

```text
https://your-domain.com/mcp
```

OAuth-capable clients can use the built-in browser/passkey login. `MCP_AUTH_TOKEN` is a static token for local development only; a production brain refuses it.

## How it works

A brain has three main pieces:

1. **Content** — markdown files in `brain-data/`
2. **Definition + bundles** — one ordered catalog with nine capability bundles and the policy-only `team` bundle
3. **Runtime** — the `brain` process that resolves selection, indexes content, serves tools, and optionally builds a site

```text
brain.yaml + brain-data/
  → brain start
  → running AI knowledge agent
     ├─ content tools
     ├─ MCP endpoint
     ├─ optional web dashboard / site
     └─ optional integrations like Discord
```

## Recipes and postures

- `headless` — `core`
- `personal` — `core + media + web + chat`
- `professional` — `core + media + automation + web + chat + site + publishing + federation`
- `team` — `core + media + automation + web + chat + site + team`, plus `docs` and `action-board`

If you are trying `brains` for the first time, use `brain init --recipe personal`. Recipes expand to explicit YAML and have no runtime meaning.

## Documentation

Start here:

- [Documentation Index](docs/README.md)
- [Getting Started](packages/brain-cli/docs/getting-started.md)
- [brain.yaml Reference](packages/brain-cli/docs/brain-yaml-reference.md)
- [CLI Reference](packages/brain-cli/docs/cli-reference.md)
- [Deployment Guide](packages/brain-cli/docs/deployment-guide.md)

Deeper topics:

- [Architecture Overview](docs/architecture-overview.md)
- [Brain Definition & Instances](docs/brain-model.md)
- [Content Management](docs/content-management.md)
- [Entity Types Reference](docs/entity-types-reference.md)
- [Interface Setup](docs/interface-setup.md)
- [Customization Guide](docs/customization-guide.md)
- [Plugin System](docs/plugin-system.md)
- [External Package Authoring](docs/external-plugin-authoring.md)
- [Theming Guide](docs/theming-guide.md)
- [Roadmap](docs/roadmap.md)

## Repository map

This is mainly useful if you are developing the framework itself:

```text
packages/brain-cli/    canonical definition, recipes, assets, and @rizom/brain CLI/runtime
packages/brains-ops/   operator CLI for fleets: @rizom/ops
packages/site/         site authoring surface: @rizom/site
packages/ui/           React components for sites and plugin views: @rizom/brain-ui
shell/                 core runtime and services
plugins/               built-in service plugins
entities/              built-in content/entity plugins
interfaces/            built-in interfaces: MCP, web, Discord, etc.
shared/                shared utilities, themes, site engine
sites/                 site packages
docs/                  documentation and plans
scripts/               repository checks and release tooling
patches/               version-pinned dependency patches
```

## Requirements

| Requirement | Support                        |
| ----------- | ------------------------------ |
| Bun         | `>= 1.4.0`                     |
| Runtime     | Bun only                       |
| OS          | macOS, Linux, Windows via WSL2 |

## Contributing

This project is currently maintainer-led. Bug reports, documentation fixes, and focused patches are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Generative AI

All code in this repository is written by AI coding assistants, using several models. The design, the architecture and the decisions are mine. Every change passes type checks, linting and tests in pre-commit hooks and CI before it lands, and I review what goes in.

## License

This repository uses a split licensing model:

- **Core** — the runtime, brain models, agents, interfaces, plugins, the `@rizom/brain` CLI, deploy tooling, and apps — is licensed under [AGPL-3.0-only](LICENSE).
- **SDK and contract packages** — `@rizom/site`, `@rizom/brain-ui`, `@rizom/theme-default`, `@rizom/theme-rizom-ai`, `@rizom/theme-books`, `@rizom/theme-thefourth`, `@brains/contracts`, `@brains/atproto-contracts`, `@brains/brand-rizom`, and `@brains/assets` — are licensed under Apache-2.0 (see the `LICENSE` file in each package directory).

Plugins, themes, and site packages built against the Apache-licensed interfaces are **not** considered derivative works of the runtime and may be licensed however their authors choose. In particular, importing types and interfaces from `@rizom/brain` for the purpose of authoring a plugin, theme, or site package does not, by itself, make the resulting work a derivative of the AGPL-licensed runtime.

Copyright © Stichting Rizom Foundation.

The Rizom name and logo are trademarks; see [TRADEMARKS.md](TRADEMARKS.md).
