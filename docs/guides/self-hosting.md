---
title: Running your own brain
slug: self-hosting
order: 50
section: Run a brain
persona: Running your own brain
for: You want the brain on your own machine or server, your content in a folder and a git repository you control, and the site on your own domain.
summary: Your own server, content and domain
material:
  - from: A folder of Markdown
    where: An Obsidian vault, a notes folder
    becomes: note
    how: Copy its Markdown files to the top of brain-data/
  - from: Saved links
    where: Bookmarks you keep as Markdown files
    becomes: link
    how: Put them in brain-data/link/ with the link fields at the top
  - from: Pictures
    where: Images your notes refer to
    becomes: image
    how: Put them in brain-data/image/
---

## Install and start

You need Bun 1.4 or later and an AI API key.

Install the brain and create one from a recipe: `bun add -g @rizom/brain`, then `brain init my-brain --recipe personal`. `brain init` asks for your OpenAI key and writes it to `.env` as `OPENAI_API_KEY`; if you skip the question, copy `.env.example` to `.env` and set it there. In the new folder run `bun install`, then `bunx brain start`. The log prints a one-time setup link; open it and register a passkey to sign in. To have setup links and invitations sent by email, also set `MAIL_TO`, `MAIL_FROM` and `MAIL_API_KEY`, a Resend API key.

Exact steps: [Getting started](../../packages/brain-cli/docs/getting-started.md), [CLI reference](../../packages/brain-cli/docs/cli-reference.md).

## Choose a recipe

The recipe decides what the brain does. **personal** is a brain without a public website; **professional** adds a site and publishing; **team** adds shared memory, roles and a board; **headless** runs without the web interface. Everything the recipe sets is written into `brain.yaml`, where you can add or remove pieces later. When you add one, the files already in `brain-data/` for its type are imported the next time the brain starts.

Exact steps: [brain.yaml reference](../../packages/brain-cli/docs/brain-yaml-reference.md).

## Bring a folder

**Choose an audience before copying files.** A note without `visibility` defaults to `public`, even without a website. Public callers can read it through enabled interfaces. For an admin-only note, add `visibility: restricted` to its existing YAML header, or start the file like this:

```markdown
---
visibility: restricted
---

# Client notes
```

Keep a copy of the originals. Try one file first and check its visibility in Studio → Library → Notes. See [visibility levels](../content-management.md#visibility).

Your content lives in `brain-data/`. A Markdown file at the top becomes a note. Every folder is read as an entity type: one named after a type, such as `brain-data/link/`, holds files of that type, each with the fields the type needs at the top, and images go in `brain-data/image/`. Other top-level folders are skipped. Keep the structure of a notes folder by putting it under `note/`: `brain-data/note/projects/client.md` appears in the Projects folder in Notes. A file that does not match its type is renamed with `.invalid` and left for you to fix.

The brain keeps the folder and itself in step while it runs: add or edit a file and the brain updates; change something in chat or Studio and the file changes.

To open a hosted brain's files on your computer, mount its drive: in Studio under **Account → Drive**, create an app password, allowing saving changes if you want to edit, and follow the steps for macOS Finder, Windows, GNOME Files or rclone.

To work in Obsidian, install the Rizom Brain plugin, enter the brain's address in its settings and choose **Connect**, then confirm in Studio under **Account → Drive**. It keeps a vault on your computer in step with the brain, and writes templates, field definitions and table views for every type into the vault's `_obsidian/` folder.

Exact steps: [Content management](../content-management.md), [The Drive and Obsidian](../drive-and-obsidian.md).

## Keep it in git

Create the brain with `--content-repo owner/name`, which sets the repository under `directory-sync` in `brain.yaml`, and put a token that can push to it in `.env` as `GIT_SYNC_TOKEN`. The brain clones the repository, pulls on a schedule, and commits and pushes its own changes, so your content has a history and a backup outside the server.

Exact steps: [Directory sync and git](../directory-sync-git.md).

## Back up and recover a local brain

**Saved** means the brain accepted the edit. File sync runs separately. Check **Brain → Content sync** for problems and verify recent edits, especially visibility changes, in the files. A copy of `brain-data/` alone is not a backup of the running brain.

1. Stop the brain normally and wait for both web and worker processes to exit. Resolve export errors before relying on the Markdown copy.
2. Copy the stopped instance to protected storage, including `data/` (databases and passkeys), `brain-data/`, `brain.yaml`, package manifest, `bun.lock`, local source and any custom storage paths. Secure secrets separately. Keep the backup out of Git.
3. To rehearse recovery, restore to a **new** directory with the original instance stopped. Restore the matching secrets and storage, isolate external integrations, run `bun install --frozen-lockfile` and `bunx brain start`, then check sign-in, recent notes and visibility before reconnecting. Keep the original until the checks pass.

For a deployed brain, use the [deployment backup procedure](../../packages/brain-cli/docs/deployment-guide.md) instead.

## Put it online

The deployment path uses a GitHub repository, a Cloudflare zone and a Hetzner server. `brain init my-brain --deploy --domain your.domain` adds the deployment files; `brain ssh-key:bootstrap --push-to gh`, `brain secrets:push --push-to gh` and `brain cert:bootstrap --push-to gh` put the deploy key, secrets and certificate into the repository's GitHub Actions secrets; a push to `main` builds the image and deploys it.

Exact steps: [Deployment guide](../../packages/brain-cli/docs/deployment-guide.md).

## A week later

The brain runs on its own, and you know where everything is.

- **Content in a folder and in git**, readable without the brain.
- **Deploys on push**, with a backup of the brain's state before each one.
- **Versions you choose**: `brain init` pins the CLI's exact `@rizom/brain` version in `package.json`. For older instances, check for a `^` range. To upgrade, back up first, set an exact version, run `bun install` and check `bunx brain --version`. `brain pin` writes that file for a brain started without `brain init`.
- **Everything else** works as in the guide for your kind of user.

Exact steps: [Getting started](../../packages/brain-cli/docs/getting-started.md), [CLI reference](../../packages/brain-cli/docs/cli-reference.md).
