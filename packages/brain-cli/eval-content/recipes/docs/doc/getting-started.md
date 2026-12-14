---
title: "Getting Started"
section: "Run a brain"
order: 100
slug: "getting-started"
description: "Install the CLI, create a brain and start it locally"
---

# Getting Started

## What is a Brain?

A brain is an AI agent that works with Markdown files you control. Here you’ll run one on your computer, sign in to Studio and save your first note.

**Already invited to a brain?** Open your invitation link and register a passkey. You don’t need to install anything. See [how to use Studio](/docs/studio).

## Prerequisites

- [Bun](https://bun.sh/) 1.4.0 or newer. Check with `bun --version`.
- An OpenAI API key for the default setup. For other providers or local models, see [Model keys](#model-keys).

## Quick start

Run these commands one at a time in a terminal. When `brain init` asks, accept OpenAI and enter your API key. Choose **No** for Git sync. You can connect a repository later.

```bash
bun add -g @rizom/brain
brain init my-brain --recipe personal
cd my-brain
bun install
bunx brain start
```

Leave the terminal running. On first start, open the one-time `/setup` link it prints and register your passkey.

## Save your first note

1. Open Studio at `/studio` on your running brain.
2. On Home, write a short note. For example: “The team meets on Fridays at ten.”
3. Select **Restricted · Admins only** before saving. Open the saved note to check the text and who can read it.

**The personal recipe does not make imported notes private.** Without `visibility` in the frontmatter, imported notes are `public`. Before bringing in a folder, [choose who can read the notes](/guides/self-hosting#bring-a-folder).

## Model keys

The interactive setup requires a key. To configure it later instead, run `brain init my-brain --recipe personal --no-interactive` in place of the second command. In `my-brain`, copy `.env.example` to `.env` and set `OPENAI_API_KEY` before starting the brain.

`OPENAI_API_KEY` is the only key required for the default models. If you change providers, set the key for each provider you use (`ANTHROPIC_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY`). `brain start` names any missing keys. You don’t need a key if both `model` and `embeddingModel` use `local:` in [brain.yaml](/docs/brain-yaml-reference).

## Invite other people

To receive setup links and invitations by email instead, set `MAIL_TO` (the address to send the first setup link to), `MAIL_API_KEY` (a Resend API key), and `MAIL_FROM` (a verified Resend sender). The personal, professional, and team recipes wire these into `brain.yaml`. People are added in Studio under Brain → Administration → Invitations → Add a person; the invitation is emailed only once setup email is configured, and otherwise you copy the invite link and send it yourself.

## Recipes

A recipe chooses a starting set of features. `brain init` writes those bundles to `brain.yaml`. To change them later, edit that file.

```bash
brain init headless-brain --recipe headless
brain init personal-brain --recipe personal
brain init professional-brain --recipe professional
brain init team-brain --recipe team
```

| Recipe         | Canonical selection                                                                          |
| -------------- | -------------------------------------------------------------------------------------------- |
| `headless`     | `core`                                                                                       |
| `personal`     | `core`, `media`, `web`, `chat`                                                               |
| `professional` | `core`, `media`, `automation`, `web`, `chat`, `site`, `publishing`, `federation`             |
| `team`         | `core`, `media`, `automation`, `web`, `chat`, `site`, `team`, plus `docs` and `action-board` |

Each recipe also copies instance-owned starter content into `seed-content/`.

## What `brain init` creates

- `brain.yaml` — explicit bundles and instance overrides
- `seed-content/` — recipe-owned first-boot markdown
- `package.json` — pinned `@rizom/brain` dependency
- `README.md` — quick start and a map of the instance
- `.env.example` and `.env.schema` — environment contract
- `.gitignore` and `tsconfig.json`
- `.env` — only when a provider key is given (`--openai-api-key` or the interactive prompt)
- `src/site.tsx` and `src/theme.css` for site-enabled recipes
- optional deployment files with `--deploy`

## Init options

```text
--recipe <name>        headless | personal | professional | team
--domain <domain>      defaults to {directory}.rizom.ai
--content-repo <repo>  owner/name or github:owner/name
--backend <name>       secret backend; default none
--openai-api-key <key> writes the initial local .env (also --anthropic-api-key, --google-api-key)
--model <model>        chat model written to brain.yaml; default gpt-6-luna
--image-model <model>  image model written to brain.yaml; default gpt-image-2
--deploy               include deployment scaffolding
--regen                with --deploy, rewrite the generated deployment files
--no-interactive       disable prompts
```

## Configuration

A personal instance starts with YAML like:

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
  auth-service:
    setupEmail: ${MAIL_TO}
  notifications:
    defaultRecipient:
      type: email
      address: ${MAIL_TO}
  email:
    transport: resend
    apiKey: ${MAIL_API_KEY}
    from: ${MAIL_FROM}
```

See [brain.yaml Reference](/docs/brain-yaml-reference) for all fields.

## Common next steps

- add a content repository with `plugins.directory-sync.git`;
- configure Discord or another interface;
- customize local site and theme files;
- run `brain cert:bootstrap` and `brain secrets:push` before deployment;
- use `brain config migrate` to preview an old configuration before applying it.
