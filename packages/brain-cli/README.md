# @rizom/brain

Canonical brain runtime and CLI.

## Quick start

Enter your OpenAI key when prompted. If you use `--no-interactive`, create `.env` only if missing, run `chmod 600 .env`, and set `OPENAI_API_KEY` before starting.

```bash
bun add -g @rizom/brain
brain init my-brain --recipe personal
cd my-brain
bun install
bunx brain start
```

Open the one-time `/setup` link to register a passkey. Connect an OAuth-capable assistant to `http://localhost:8080/mcp`. Before importing Markdown, [choose who can read it](https://github.com/rizom-ai/brains/blob/main/docs/guides/self-hosting.md#bring-a-folder): notes default to `public`.

## Write a package

Use `brain package create --help` for the available starters and `brain package api defineTool` to search the offline API reference. Create, test and pack a package without a running brain or an API key:

```bash
brain package create service my-calendar
cd my-calendar
bun install
bun run check # typecheck source and tests
bun test
bun pm pack # builds the JavaScript and declarations first
```

Replace `service` with `entity`, `interface`, or `site` for a different starter. [Follow the walkthrough](https://github.com/rizom-ai/brains/blob/main/docs/package-quickstart.md) to add an entity and a durable job.

Upgrading the CLI does not rewrite older starters. [Update the scripts, test configuration and peer versions](https://github.com/rizom-ai/brains/blob/main/docs/public-release/AUTHORING_0.2_MIGRATION.md#upgrading-a-generated-starter) before repacking.

## Canonical configuration

```yaml
brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles:
  - core
  - media
  - web
  - chat
plugins:
  directory-sync:
    seedContentPath: ./seed-content
```

The fixed bundles are `core`, `media`, `automation`, `web`, `chat`, `site`, `publishing`, `federation`, and policy-only `team`. The `headless`, `personal`, `professional`, and `team` recipes expand to explicit YAML during scaffolding and have no runtime meaning.

## Commands

| Command                                | Purpose                                                |
| -------------------------------------- | ------------------------------------------------------ |
| `brain init <dir> --recipe <name>`     | Scaffold an instance                                   |
| `brain start`                          | Start the configured brain                             |
| `brain chat`                           | Start with terminal chat                               |
| `brain eval`                           | Run structural/model evaluation tooling                |
| `brain config migrate`                 | Preview a retired built-in config as canonical bundles |
| `brain diagnostics <subcommand>`       | Inspect runtime diagnostics                            |
| `brain cert:bootstrap`                 | Create an origin certificate                           |
| `brain secrets:push`                   | Push declared secrets                                  |
| `brain auth new-setup-link`            | Replace a first setup link that never arrived          |
| `brain auth reset-passkeys --yes`      | Reset local passkey state                              |
| `brain auth reinitialize-access --yes` | Reapply exact access grants                            |
| `brain help`                           | Show CLI help                                          |

Commands exposed by plugins are discovered from the running tool registry.

## Requirements

- Bun 1.5.0+
- a configured provider API key for AI features

## Public authoring surfaces

| Import                    | Start with                                       |
| ------------------------- | ------------------------------------------------ |
| `@rizom/brain`            | `use`, `defineBundle`, `defineBrain`             |
| `@rizom/brain/entities`   | `defineEntity`, `defineEntityPackage`            |
| `@rizom/brain/services`   | `defineServicePlugin`, `defineTool`, `defineJob` |
| `@rizom/brain/interfaces` | `defineInterface`, `defineMessageInterface`      |
| `@rizom/brain/testing`    | `startTestBrain`                                 |
| `@rizom/brain/chat`       | `createChatClient`                               |
| `@rizom/site`             | `defineSection`, `sectionGroup`, `defineSite`    |
| `@rizom/brain-ui`         | `Card`, `MarkdownContent`                        |

Import `z` from your authoring family, not the root. The [0.2 API reference](https://github.com/rizom-ai/brains/blob/main/docs/public-release/AUTHORING_API_0.2.md) covers every export on these eight entries. The canonical definition (`@rizom/brain/model`) and deployment helpers (`@rizom/brain/deploy`) are separate from package authoring.

## Documentation

- [Getting Started](https://github.com/rizom-ai/brains/blob/main/packages/brain-cli/docs/getting-started.md)
- [CLI Reference](https://github.com/rizom-ai/brains/blob/main/packages/brain-cli/docs/cli-reference.md)
- [brain.yaml Reference](https://github.com/rizom-ai/brains/blob/main/packages/brain-cli/docs/brain-yaml-reference.md)
- [External Plugin Authoring](https://github.com/rizom-ai/brains/blob/main/docs/external-plugin-authoring.md)

## License

AGPL-3.0-only
