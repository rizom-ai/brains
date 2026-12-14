---
title: "Getting Started"
section: "Run a brain"
order: 100
slug: "getting-started"
description: "Install the CLI, create a brain and start it locally"
---

# Getting Started

## What is a Brain?

A brain is a private AI runtime whose durable knowledge is markdown. One canonical definition supplies the capability catalog; each instance selects explicit bundles and keeps identity, content, site, theme, permissions, and integrations visible in `brain.yaml`.

## Prerequisites

- Bun 1.4.0 or newer
- an API key supported by the configured AI provider

## Quick start

```bash
bun add -g @rizom/brain
brain init my-brain --recipe personal
cd my-brain
bun install
# If you skipped the key prompt, copy .env.example to .env and set OPENAI_API_KEY
bunx brain start
```

`OPENAI_API_KEY` is the only required variable for the default models. A brain on other models needs the key of each model's provider (`ANTHROPIC_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`), and `brain start` names any that is missing; a brain whose `model` and `embeddingModel` are both `local:` (see the brain.yaml reference) runs without a key. On first start the brain prints a one-time `/setup` link in the terminal; open it to register your passkey.

To receive setup links and invitations by email instead, set `MAIL_TO` (the address to send the first setup link to), `MAIL_API_KEY` (a Resend API key), and `MAIL_FROM` (a verified Resend sender). The personal, professional, and team recipes wire these into `brain.yaml`. People are added in Studio under Brain → Administration → Invitations → Add a person; the invitation is emailed only once setup email is configured, and otherwise you copy the invite link and send it yourself.

Before importing a folder, [choose who can read the notes](/guides/self-hosting#bring-a-folder). Without `visibility` in the frontmatter, notes are `public` even in the personal recipe. For a first private note, select **Restricted · Admins only** on Studio Home before saving.

`brain init` writes explicit bundle selection. Recipes are compile-time scaffolding only.

## Recipes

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
