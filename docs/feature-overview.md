# Feature Overview

A Brain can remember a decision, help you check a source and publish work you choose to share. Which actions you can take depends on what the operator installed and the permissions you have. Try [one note and one question](../packages/brain-cli/docs/getting-started.md#save-your-first-note) before importing an archive.

## Reference postures

A recipe chooses the starting features for a **new** Brain. It isn't an account type or a privacy setting. If you already have an invitation, [join that Brain](../packages/brain-cli/docs/getting-started.md#join-a-brain) instead of installing another.

| Start with     | When you want to…                                        | What's different                                                       |
| -------------- | -------------------------------------------------------- | ---------------------------------------------------------------------- |
| `personal`     | Write and search notes, keep files and ask questions     | Studio, Drive and chat, but no website by default                      |
| `professional` | Publish articles, a portfolio or a newsletter            | Adds a website, publishing, automation and federation                  |
| `team`         | Keep shared decisions, documentation and an action board | Includes a site and team collaboration, not the full publishing bundle |
| `headless`     | Run a local agent with command-line tools                | Core only, without Studio, Drive or a website                          |

Operators can [change bundles](../packages/brain-cli/docs/brain-yaml-reference.md#bundles) later. A service may also need credentials or a budget.

## Durable knowledge

A note keeps your text. A link points to the original page. A post has a publication status and can appear on a website. Start with the smallest entry that does the job. In [Studio](./studio.md), open Library to check what was saved. In Chat, ask a question and compare the answer with its source.

## Core

The Brain keeps content in a database and can sync readable files to a folder. The folder is useful without Studio. It is **not** a complete copy of accounts, conversations, jobs or operating state. [Back up the full instance](./guides/self-hosting.md#back-up-and-recover-a-local-brain).

## Media and automation

Keeping a PDF and making its text searchable are different tasks. [Compare a quotation with the original](./guides/researcher.md) before relying on it. On Brains with automation, check what a recurring task will read, create or send before enabling it.

## Web and chat surfaces

Use [Studio](./studio.md) in a browser or edit a synced folder with [Obsidian](./guides/obsidian.md) or [Neovim](./guides/neovim.md). To use an existing assistant, start in [Account → Connected accounts → AI tools](./studio.md#connect-an-assistant). For a shared channel, ask the operator about [Slack, Discord or Matrix](./interface-setup.md#multi-platform-chat).

### Public Ask

Visitors can ask about public material on eligible sites. **Setting a spending budget can open guest chat.** There is no separate switch in Studio. [Review the budget and operator controls](./interface-setup.md#switching-guest-chat-on) first.

### Matrix

Connecting a Brain to an existing Matrix room is different from running a Matrix homeserver. No starter recipe installs the homeserver. See [Matrix setup](./interface-setup.md#matrix-adapter).

## Site and publishing

A website and a publishing channel are independent. You can publish to a channel without running a site. Publishing a post in the Brain does not prove a live website has updated. [Check the post and the site](./troubleshooting.md#post-not-live) separately.

## Federation and agent networking

To [ask another Brain](./connect-brains.md), approve an outbound contact. That does not give the other Brain access to Shared notes. Publishing work through [AT Protocol](./publishing-integrations.md) is a separate choice.

## Team policy

[Hand over a decision](./handover.md) by recording what you chose, why and when to revisit it. Team conversation memory defaults to Shared. New notes in Home still default to Public. A channel's participants are not necessarily the people who can read the result.

## Optional capabilities

A quiz, newsletter, integration or published site may require an add-on, an account with another service or permission to publish. Check [publishing integrations](./publishing-integrations.md) before promising a public link.

## Shared system tools

With the right role you can search, save or edit entries through Chat and connected tools. Read the proposed changes before confirming. For commands and input examples, see [Content Management](./content-management.md).

## Security and control

[Choose who can read an entry](./visibility.md) before saving. Restricted means all administrators, not just you. Review repository readers and external providers separately. For a lost passkey or a departing colleague, see [account access](./access.md).

## Operations and deployment

[Start locally](./guides/self-hosting.md), rehearse a restore and verify the configured domain before deploying. For Docker or Kamal, see the [Deployment Guide](../packages/brain-cli/docs/deployment-guide.md).

## Customization and extension

Try [configuration](./customization-guide.md) first. If the feature you need doesn't exist, [build and test a package](./package-quickstart.md).

## Current boundaries

Rizom Brain is in the pre-stable `0.x` series. Features and configuration can change. [Capabilities](./capabilities.md) distinguishes shipped features from pilots and plans; it is not a list of what's enabled on your Brain.

## Read next

[Check an unexpected answer](./troubleshooting.md#wrong-answer) · [Work with a team](./guides/team.md) · [Publish an article](./guides/writer.md#publish)
