---
title: Moving in as a team
slug: team
order: 40
section: Use a brain
persona: The team
for: What your team knows is spread across people, channels and shared drives. It leaves when someone does.
summary: What a team knows, in one place
recipe: team
material:
  - from: Shared documents
    where: Google Drive, wiki pages, handbooks
    becomes: note
    how: Export as Markdown or PDF, upload in chat
  - from: The team handbook
    where: How you work, onboarding, policies
    becomes: doc
    how: Paste each page in chat and keep it as a doc
  - from: Open work
    where: To-do lists, issue trackers, sticky notes
    becomes: action-item
    how: Ask the brain to add an action item
  - from: Reference links
    where: Bookmarks, pinned messages
    becomes: link
    how: Paste the URL in chat; it keeps a summary
---

## Invite your people

In Studio, open **Brain → Administration → Invitations** and choose **Add a person**. Give each person a role: **trusted** members can add and edit notes, links, docs and action items; **admins** also publish and delete. Each invitation carries a single-use link to set up a passkey. Once setup email is configured, the brain emails it; otherwise choose manual delivery, copy the link the invitation shows, send it yourself and mark it delivered.

Exact steps: [Studio](../studio.md#brain), [Getting started](../../packages/brain-cli/docs/getting-started.md).

## Connect your channel

Whoever runs the brain can connect it to your Discord, Slack or Matrix. People then talk to the brain where they already talk to each other, and the brain answers from what the team has shared.

Exact steps: [Interface setup](../interface-setup.md).

## Bring your shared documents

Export documents from your shared drive as Markdown or PDF. Upload the files in the brain's chat, in Studio or in your channel, and ask the brain to keep them as notes. It lists every file with the title it will get, a Markdown file's first top-level `#` heading or else the file name, and asks you once to confirm before it saves them. Each PDF's text is extracted into its note.

Pages that describe how you work, such as onboarding or policies, can be kept as **docs** instead, so they group like a handbook. Paste a page in chat and ask the brain to keep it as a doc in a section, such as Onboarding. It keeps your text and places the page after the others. If you name no section and the docs have several, or none yet, it asks which one. You can also add docs in Studio under **Library**.

Exact steps: [Content management](../content-management.md), [Studio](../studio.md#library).

## Keep track of the work

In the channels the brain is set up for, it also picks up action items and decisions as people talk, and posts what it found with an Undo. Decisions show on the **Memory** page under **Home**, with who decided and what each replaced.

Ask the brain to add an action item, with an owner from the team and a due date if you have one. The **Board** in Studio, under **Home**, shows open items in To do, Doing and Blocked, and in Done the items finished in the last 14 days, up to 20. Dropped items leave the board. Blocked items also show up in the admins' Inbox, so nothing stalls quietly.

Exact steps: [Studio](../studio.md#home), [Entity types](../entity-types-reference.md).

## Ask the team brain

Anyone on the team can ask what was decided, where a document is, or how something works. The brain answers from what the team has shared, so the answer does not depend on who is online.

Exact steps: [Feature overview](../feature-overview.md).

## A week later

What the team knows stays with the team.

- **New people ask the brain** before they ask a colleague.
- **One board** for open work, fed from chat.
- **A handbook** that answers questions instead of waiting to be read.
- **Shared memory** that outlasts any one member.

Exact steps: [Feature overview](../feature-overview.md).
