---
title: "Getting Started"
section: "Use a brain"
order: 0
slug: "getting-started"
description: "Join a Brain or install your own, save a note and ask about it"
---

# Getting Started

## What is a Brain?

A Brain is an AI agent that works with files you control. Imagine someone asks why your team chose a supplier. Instead of searching old messages, you can ask your Brain to find the decision and show you the note behind it.

- **Just looking?** [Try the handover note](https://rizom.ai/#quickstart) in any text editor. You don’t need an account or a server.
- **Invited by someone?** [Join their Brain](#join-a-brain). There’s nothing to install.
- **Already signed in?** [Save your first note](#save-your-first-note) and ask a question about it.
- **Want your own?** [Run one on your computer](#prerequisites), or [ask Rizom Work about paid setup and hosting for a team](https://rizom.work/contact).

## <a name="join-a-brain"></a>Join a Brain

Open the invitation link your team sent you. Register a passkey using your device’s usual unlock method. Then open **Studio**, the place where you write notes, browse files and ask questions.

If the page says delivery hasn’t been confirmed, ask the sender to confirm it. Then reopen the same link. You don’t need a new invitation.

Each Brain has its own address. Bookmark yours. If your team already has a Brain but you haven’t received a link, ask the person who runs it for an invitation. This handbook doesn’t sign you in.

## <a name="save-your-first-note"></a>Save your first note

Open **Studio → Home**. If you see only **Account**, ask your administrator about [Trusted access](/docs/studio#signing-in-and-roles). If you can open Home but can’t save a note, ask whether your role allows you to create notes on this Brain.

Write a note. Here’s an example you can try:

> We chose the supplier with Saturday support because Saturday is our busiest day. Reconsider if the cheaper supplier starts answering calls on Saturdays.

1. **Choose who can read it.** A fresh Home tab starts at **Shared** on Team Brains and **Public** elsewhere by default. Home remembers your last choice in that tab. **Shared** includes everyone with trusted access, including trusted Brains. Admins can also choose **Restricted** for admins only. [Check who has access](/docs/content-management#visibility) before using real material.
2. Check the audience on the save button, then select it (for example, **Save shared note**). Open the saved note and check the text and audience.
3. In **Chat**, ask “What would make us reconsider our supplier?” Check the answer against the note. Look for both conditions: a cheaper offer and someone answering calls on Saturdays. If the answer misses one, ask it to quote the note.

**That’s enough to start.** If the answer looks wrong, [check the source](/docs/troubleshooting#wrong-answer). Before using real material, [check who can see it](/docs/visibility). Next, [bring in a draft](/guides/writer#bring-your-drafts-in), [collect research](/guides/researcher) or [work with your team](/guides/team#join-your-team). The instructions below are for people running their own Brain.

## <a name="prerequisites"></a>Prerequisites

To run your own Brain, you’ll need a computer with a terminal. You don’t need a server to try it locally.

- [Bun](https://bun.sh/) 1.5.0 or newer. Check with `bun --version`.
- An OpenAI API key for the default setup. For other providers or local models, see [Model keys](#model-keys).

## Quick start

Choose your starting features before running the commands. Keep `personal` for notes and chat. For a website and publishing, replace `personal` with `professional` in the second command. For a shared workspace with a board, use `team`.

Run the commands one at a time. When `brain init` asks for a production domain, leave it blank for local use. Accept OpenAI and enter your API key. Choose **No** for Git sync. You can connect a repository later.

```bash
bun add -g @rizom/brain
brain init my-brain --recipe personal
cd my-brain
bun install
bunx brain start
```

Leave the terminal running. On first start, open the one-time `/setup` link it prints and register your passkey.

Open Studio at `/studio` on your running Brain and [save your first note](#save-your-first-note).

**The personal recipe does not make imported notes private.** Without `visibility` in the frontmatter, imported notes are `public`. Before bringing in a folder, [choose who can read the notes](/guides/self-hosting#bring-a-folder).

## <a name="model-keys"></a>Model keys

The interactive setup requires a key. To configure it later instead, run `brain init my-brain --recipe personal --no-interactive` in place of the second command. In `my-brain`, copy `.env.example` to `.env` **only if `.env` does not exist**. Run `chmod 600 .env` before adding `OPENAI_API_KEY` so only your account can read the file. Interactive setup creates `.env` with these permissions and never overwrites an existing file.

`OPENAI_API_KEY` is the only key required for the default models. If you change providers, set the key for each provider you use (`ANTHROPIC_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY`). `brain start` names any missing keys. You don’t need a key if both `model` and `embeddingModel` use `local:` in [brain.yaml](/docs/brain-yaml-reference).

### Encryption key

`BRAIN_ENCRYPTION_KEY` encrypts the secrets the Brain stores: connections added in Studio, per-account plugin settings, model settings saved from Studio, and the Matrix keys it holds. New `personal`, `professional` and `team` instances enable the Studio settings that need it. Before using them, add a key of at least 32 characters to `.env`. To generate one:

```bash
bun -e 'console.log(require("node:crypto").randomBytes(48).toString("base64url"))'
```

Keep the key stable. A Brain started with a different key cannot read what was stored under the old one; restoring the old key makes it readable again. Keep the key out of the content repository and back it up separately from the `data/` directory. See [Owner delegation](/docs/brain-yaml-reference#owner-delegation).

### Run a local model

You need a running model server and two compatible models: one for conversation and one for indexing. For a new instance, use non-interactive setup. In `brain.yaml`, set `model` and `embeddingModel` to the installed `local:` IDs and `modelRuntime.url` to your server. See [text models](/docs/brain-yaml-reference#model) and [supported embedding models](/docs/brain-yaml-reference#embeddingmodel) before choosing. Installing the Brain does not install those models on your computer.

Start the Brain and check **Brain → Intelligence → Models** if available. Test with a harmless note. Changing the embedding model on an existing Brain can rebuild the index. Check other features and providers separately before assuming all processing stays local.

## <a name="invite-other-people"></a>Invite other people

To receive setup links and invitations by email instead, set `MAIL_TO` (the address to send the first setup link to), `MAIL_API_KEY` (a Resend API key), and `MAIL_FROM` (a verified Resend sender). The personal, professional, and team recipes wire these into `brain.yaml`. Mail is optional: with none of them set, the brain logs the first setup link. Once `MAIL_API_KEY` is set, `MAIL_TO` and `MAIL_FROM` are required too, and a deploy without them stops at env validation. People are added in Studio under Brain → Administration → Invitations → Add a person; the invitation is emailed only once setup email is configured, and otherwise you copy the invite link and send it yourself.

For manual delivery, choose **Copy** before closing the result. Send the single-use link privately, then open **Review → Confirm delivered**. The person can’t register until you confirm. Lost the link? **Review → Resend** creates a replacement after confirmation. Pass on the new link instead of the old one.

## <a name="recipes"></a>Recipes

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

Each recipe puts first-boot content in `seed-content/`. New professional and team instances keep optional samples in `examples/`, outside the Brain. The professional post, project and deck are marked published. The team reference notes default to Public. Leave them in `examples/` to keep them out of search and off the site. To include one, review it before first start and copy it under `seed-content/` with its relative path intact.

Existing Brains keep their content. Before publishing, review the actual entries in Studio, including any edited examples. Changing the original seed files does not remove imported material.

## What `brain init` creates

- `brain.yaml` — explicit bundles and instance overrides
- `seed-content/` — recipe-owned first-boot markdown
- `package.json` — pinned `@rizom/brain` dependency
- `README.md` — quick start and a map of the instance
- `.env.example` and `.env.schema` — environment contract
- `.gitignore` and `tsconfig.json`
- `.env` — only when a provider key is given (`--openai-api-key` or the interactive prompt)
- `src/site.example.tsx` and `src/theme.css` for site-enabled recipes. The Brain serves its built-in site until you rename the first to `src/site.tsx`
- optional deployment files with `--deploy`

## Init options

```text
--recipe <name>        headless | personal | professional | team
--domain <domain>      production domain; required to deploy, optional locally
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

- add a content repository with `plugins.directory-sync.git`: an empty one, since a brain that already has content refuses to connect a repository with commits until you [choose which content to keep](/docs/directory-sync-git#when-the-brain-and-the-repository-both-have-content);
- configure Discord or another interface;
- customize local site and theme files;
- run `brain cert:bootstrap` and `brain secrets:push` before deployment;
- use `brain config migrate` to preview an old configuration before applying it.
