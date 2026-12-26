---
title: Moving in as a team
slug: team
order: 40
section: Use a brain
persona: The team
for: Join a team Brain and leave a decision your colleagues can find. If you’re the administrator, start by inviting your team.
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

## Join your team

**Invited to a Brain?** Open your invitation and register a passkey. If you haven’t received a link, ask your team administrator. You don’t need to install anything or invite anyone else.

In **Studio → Home**, write a decision and the reason behind it. For example: “We chose Saturday support because it’s our busiest day.” Confirm **Shared**, then choose **Save shared note**. This includes everyone with trusted access, including trusted Brains, not just people in a particular project. Team Studio starts new notes at **Shared**. Home keeps your selection for the rest of the tab, so check the button before each save.

Ask a colleague with access to open **Chat** and ask why Saturday support mattered. Check the answer together. **Members:** skip the setup steps and [bring in shared documents](#bring-your-shared-documents). **Admins:** review [who can read them](../visibility.md), then follow the invitation steps below. If someone is leaving, [review their access](../access.md#leaving).

Exact steps: [Your first note](../../packages/brain-cli/docs/getting-started.md#save-your-first-note), [Who can read it](../content-management.md#visibility).

## Invite your people

**For administrators.** Make sure teammates can reach the Brain at its own address. In Studio, open **Brain → Administration → Invitations** and choose **Add a person**. Give each person a role: **trusted** members can add and edit notes, links, docs and action items; **admins** also publish and delete. Each invitation carries a single-use link to set up a passkey. Once setup email is configured, the brain emails it; otherwise choose manual delivery, copy the link the invitation shows, send it yourself and mark it delivered.

Exact steps: [Studio](../studio.md#brain), [Getting started](../../packages/brain-cli/docs/getting-started.md).

## Connect your channel

**For the person running the Brain.** You can connect it to Discord, Slack or Matrix. People then talk to the brain where they already talk to each other, and the brain answers from what the team has shared.

Exact steps: [Interface setup](../interface-setup.md).

## Bring your shared documents

Start with a document you can make public. A note an Admin saves without an explicit audience is public; one from someone who may not publish notes is shared. For internal material, check [who can read it](../visibility.md) **before uploading**, including the channel and model provider. Ask explicitly for Shared and verify the proposed audience. If the audience isn't clear, cancel and save the text in Studio with Shared selected.

Export documents from your shared drive as Markdown or PDF. Upload the files in the brain's chat, in Studio or in your channel, and ask the brain to keep them as notes. It lists every file with the title it will get, a Markdown file's first top-level `#` heading or else the file name, and asks you once to confirm before it saves them. Each PDF's text is extracted into its note.

Pages that describe how you work, such as onboarding or policies, can be kept as **docs** instead, so they group like a handbook. Paste a page in chat and ask the brain to keep it as a doc in a section, such as Onboarding. It keeps your text and places the page after the others. If you name no section and the docs have several, or none yet, it asks which one. You can also add docs in Studio under **Library**.

Exact steps: [Content management](../content-management.md), [Studio](../studio.md#library).

## Keep track of the work

When shared space memory is enabled and the channel is configured, the Brain can pick up action items and decisions as people talk and post a notice of what it recorded. On Discord and Slack each line of the notice has an **Undo**, which removes the record unless someone has changed it. Only team members can use it: a person linked to the Brain at Trusted level or above, or an account the Brain's configuration trusts. Writing in the channel is not enough. In a Matrix room, such as Everyone or a group's room, the notice is plain text: to remove a decision there, an Admin opens it on the **Memory** page, chooses **Edit**, then **Delete entry** in the entry's menu. Trusted people can drop an action item on the **Board**. A [project's room](../studio.md#chat) shows its Undo in Studio. In the team recipe these entries default to Shared, not just the channel's participants. In a channel only the team can read, the Brain records what anyone there says; nobody needs a linked account for that. In a channel guests can read too, it records only what team members say, by the same rule as for Undo. What a guest writes there is never recorded or quoted: when a member agrees with a guest, the record holds the member's own words, so ask them to say what was agreed and not just “yes”. Records made earlier stay as they are. Agree with the team what can be recorded before connecting a space, and [list the team's channels](../interface-setup.md#what-the-brain-shows-in-a-shared-place) if guests can read some of the others. Decisions show on the **Memory** page under **Home**, with who decided and what each replaced.

Ask the brain to add an action item, with an owner from the team and a due date if you have one. The **Board** in Studio, under **Home**, shows open items in To do, Doing and Blocked, and in Done the items finished in the last 14 days, up to 20. Dropped items leave the board. Blocked items also show up in the admins' Inbox, so nothing stalls quietly.

To leave a reminder without moving a card, ask “Add a note to the room booking card: Call the venue after lunch.” If you want to keep the reason for a move, ask for both: “Mark the room booking done and note that the venue confirmed access.”

Come back to the same chat and ask “Run our Board review again. What changed, and what’s still at risk?” The review checks the cards it opened last time against the live Board. A reminder to call the venue is not evidence that someone called. A new deadline changes the plan, not the result.

To keep work together, choose **Project** on the Board. **New card** on a filtered Board already names that project. On the full Board, enter the exact project value or choose from the allowed list. Open a card to add a project or change one membership without losing the others. To remove a membership, choose **Change** for that project, leave the replacement blank and save. This never deletes the card. In Chat, check the project before confirming a new project card or membership change.

When the Board has a wider audience than the chat, review the proposed card before approving it. Check the title and details for information that should stay private. You can decline and ask for a more general description.

A request to help with a blocker doesn’t tell the brain to move the card. Ask for the follow-up you want, such as “Draft a message to the venue.” When work can restart, say “Move the posters card to Doing.”

If the task is already on the Board, ask to change that card: “Assign the room booking to me and make it due Thursday.” Check the owner and date before approving. The card stays in its column and keeps its notes. If someone edits it while you’re deciding, open it again to review the latest version.

You can also ask, “Give Mina until Friday on the room booking and tell me what that changes for everyone else.” After approval, the brain explains what still has to happen. For example, registration may still need the venue to confirm step-free access. Changing the deadline doesn’t open registration or notify the team.

For a decision you already saved as a Shared note, open **More document actions → Create card from note**. Review the audience and wording, choose an assignee and date, then select **Add to To do**. Your teammate can choose **Assigned to me** on the Board and follow **Open source note** to see why the work matters.

Exact steps: [Studio](../studio.md#home), [Entity types](../entity-types-reference.md).

## Ask the team brain

Open **Chat** and ask a specific question, such as “Why did we choose a supplier with Saturday support? Show me the source.” Compare the answer with the original note. If the reasoning is missing, ask the person who made the decision and update the note so the next colleague can find it.

Exact steps: [Feature overview](../feature-overview.md).

## A week later

Revisit one decision with a colleague. If the reason has changed, record what replaced it, when and why. Ask again and check that the source reflects the new decision.

- **A new colleague:** can they explain the decision from the [handover note](../handover.md)?
- **An open task:** does the Board show the right owner and deadline?
- **A shared record:** can the intended people read it, and only the intended audience?

Exact steps: [Feature overview](../feature-overview.md).
