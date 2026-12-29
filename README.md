# Rizom Brain

**Turn what you know into an agent that works for you.**

A Brain is an open-source AI agent built on your own markdown files. Ask it questions, have it draft from your notes, and publish the result to your own website. You run it, and the files stay yours.

[![Demo: a question is answered from saved notes, a blog post is drafted and edited, and the post appears on a website](docs/assets/demo.gif)](docs/assets/demo.mp4)

_A real Brain with fictional notes. Waiting time is shortened. [Watch it as a video](docs/assets/demo.mp4)._

[Quickstart](#quickstart) · [Documentation](https://docs.rizom.ai) · [Ask a live Brain](https://rizom.ai/ask) · [Roadmap](docs/roadmap.md)

> **Alpha.** It works today, but APIs may still change before `1.0`. See [what is stable](STABILITY.md).

## What you can do with it

- **Ask your own notes.** Answers link to the notes they came from.
- **Write from what you already have.** Turn notes into posts, presentations and newsletters, then edit them in the browser, Obsidian or any text editor.
- **Publish a website** from the same files, and choose who can read each one.
- **Use it from Claude, Cursor** or another MCP client, or chat with it in Discord, Slack or Matrix.
- **Connect it to other Brains**, so people can ask each other without sharing a whole notebook.

<p>
  <img src="docs/assets/studio.png" width="49%" alt="Studio, the browser workspace, with a post open in the editor">
  <img src="docs/assets/site.png" width="49%" alt="The website a Brain publishes from the same files">
</p>

## Brains you can visit

- [rizom.ai](https://rizom.ai) is the project's own site. [Ask it something](https://rizom.ai/ask).
- [docs.rizom.ai](https://docs.rizom.ai) is this documentation, served by a Brain.
- [yeehaa.io](https://yeehaa.io) is a personal site and essays.

## Quickstart

You need [Bun](https://bun.sh) 1.5.0 or newer (macOS, Linux, or Windows via WSL2) and an OpenAI API key. [Other providers and local models](https://docs.rizom.ai/docs/getting-started#model-keys) work too.

```bash
bun add -g @rizom/brain
brain init mybrain --recipe personal
cd mybrain
bun install
bunx brain start
```

Enter your OpenAI key when prompted. If you used `--no-interactive`, create `.env` only if missing, run `chmod 600 .env`, and set `OPENAI_API_KEY` before starting.

Open the one-time `/setup` link it prints, register a passkey, and save your first note in Studio.

The `personal` recipe gives you notes and chat. Use `professional` to add a website and publishing, as in the demo, or `team` for a shared workspace. [Compare the recipes](https://docs.rizom.ai/docs/getting-started#recipes).

A `professional` Brain starts with the built-in site from the demo. To build your own, rename `src/site.example.tsx` to `src/site.tsx`.

**Before importing notes:** Markdown without a visibility setting defaults to `public`, even on a personal brain. Use `visibility: restricted` in the YAML frontmatter for admin-only notes. See [import and backup guidance](https://docs.rizom.ai/guides/self-hosting#bring-a-folder) and [Getting Started](https://docs.rizom.ai/docs/getting-started).

## Connect Claude, Cursor, or another MCP client

With your Brain running, add `http://localhost:8080/mcp` to any MCP client that supports OAuth and approve access in the browser. After deployment, use `https://your-domain.com/mcp`.

For clients that launch the Brain themselves, see [stdio setup](https://docs.rizom.ai/docs/interface-setup#stdio-mcp).

## How it works

```text
brain-data/   your notes, posts and images, as files
brain.yaml    which features are switched on
    │
    ▼
brain start
    ├─ Studio: write, chat and publish in the browser
    ├─ MCP: Claude, Cursor and other assistants
    ├─ website: built from the entries you publish
    └─ integrations: Discord, Slack, Matrix, other Brains
```

Edit a file and the Brain picks up the change. Change something in Studio or chat and the file changes. The [architecture overview](https://docs.rizom.ai/docs/architecture-overview) explains the rest.

## Documentation

The handbook is at [docs.rizom.ai](https://docs.rizom.ai), which you can also [ask a question](https://docs.rizom.ai/ask-docs). Start here:

- [Getting Started](https://docs.rizom.ai/docs/getting-started)
- [brain.yaml Reference](https://docs.rizom.ai/docs/brain-yaml-reference)
- [CLI Reference](https://docs.rizom.ai/docs/cli-reference)
- [Deployment Guide](https://docs.rizom.ai/docs/deployment-guide)

Deeper topics:

- [Architecture Overview](https://docs.rizom.ai/docs/architecture-overview)
- [Brain Definition & Instances](https://docs.rizom.ai/docs/brain-model)
- [Content Management](https://docs.rizom.ai/docs/content-management)
- [Entity Types Reference](https://docs.rizom.ai/docs/entity-types-reference)
- [Interface Setup](https://docs.rizom.ai/docs/interface-setup)
- [Customization Guide](https://docs.rizom.ai/docs/customization-guide)
- [Plugin System](https://docs.rizom.ai/docs/plugin-system)
- [External Package Authoring](https://docs.rizom.ai/docs/external-plugin-authoring)
- [Theming Guide](https://docs.rizom.ai/docs/theming-guide)
- [Roadmap](docs/roadmap.md)

## Contributing

This project is currently maintainer-led. Bug reports, documentation fixes, and focused patches are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers the setup and the repository layout.

## Generative AI

All code in this repository is written by AI coding assistants, using several models. The design, the architecture and the decisions are mine. Every change passes type checks, linting and tests in pre-commit hooks and CI before it lands, and I review what goes in.

## License

This repository uses a split licensing model:

- **Core** — the runtime, brain models, agents, interfaces, plugins, the `@rizom/brain` CLI, deploy tooling, and apps — is licensed under [AGPL-3.0-only](LICENSE).
- **SDK and contract packages** — `@rizom/site`, `@rizom/brain-ui`, `@rizom/theme-default`, `@rizom/theme-rizom-ai`, `@rizom/theme-books`, `@rizom/theme-thefourth`, `@brains/contracts`, `@brains/atproto-contracts`, `@brains/brand-rizom`, and `@brains/assets` — are licensed under Apache-2.0 (see the `LICENSE` file in each package directory).

Plugins, themes, and site packages built against the Apache-licensed interfaces are **not** considered derivative works of the runtime and may be licensed however their authors choose. In particular, importing types and interfaces from `@rizom/brain` for the purpose of authoring a plugin, theme, or site package does not, by itself, make the resulting work a derivative of the AGPL-licensed runtime.

Copyright © Stichting Rizom Foundation.

The Rizom name and logo are trademarks; see [TRADEMARKS.md](TRADEMARKS.md).
