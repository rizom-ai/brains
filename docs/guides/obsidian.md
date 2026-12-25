---
title: Writing in Obsidian
slug: obsidian
order: 44
section: Use a brain
persona: Writing in Obsidian
for: Sync a separate vault through your Brain’s Drive. You need a Trusted or Admin account.
summary: Your vault, kept in step with your brain
material:
  - from: Notes
    where: A vault you already keep
    becomes: note
    how: Check visibility before adding one test note to an empty vault
  - from: Drafts of posts
    where: Notes you meant to publish
    becomes: post
    how: Start from the post template in _obsidian/templates and paste the text in
  - from: Pictures
    where: Images your notes embed
    becomes: image
    how: Put them in the image folder
  - from: PDFs and books
    where: Papers, reports, EPUBs
    becomes: document
    how: Put them in the document folder
---

## Start with a new vault

In Obsidian, choose **Open another vault → Create new vault**. Keep your original vault separate. The plugin syncs the vault where you enable it, including eligible files already there.

**New notes without visibility start Public.** Start with one harmless test note. For team material, [set the audience in the file](../visibility.md#before-sync) before copying it in. Keep the rest outside the vault until you've verified the result.

Your vault mirrors your brain:

| In the vault                      | In your brain                       |
| --------------------------------- | ----------------------------------- |
| `Name.md` at the top of the vault | the note `Name`                     |
| `post/name.md`, `link/name.md`, … | the entry of that type              |
| an image in `image/`              | the image                           |
| a PDF or an EPUB in `document/`   | the document                        |
| anything else                     | nothing; it stays in the vault only |

Folders of your own, canvases, and PDFs outside `document/` stay in the vault. Nothing is lost by keeping them there; your brain just does not see them.

## Install the plugin

You need a Trusted or Admin account, **Account → Apps & devices → Drive** enabled and a Brain at version 0.2.0-alpha.769 or later. Check that you're in the **new vault**. In **Settings → Community plugins**, enable community plugins if prompted, choose **Browse**, search for **Rizom Brain**, then **Install** and **Enable**.

## Connect

1. Open **Settings → Rizom Brain** and enter your brain's address in **Brain address**, for example `yourname.rizom.ai`.
2. Choose **Connect**. Your brain opens in the browser on **Account → Apps & devices → Drive**. Sign in if it asks.
3. Choose **Connect Obsidian** on that page and confirm. Back in Obsidian, a notice says **Connected to your brain.**

The vault now has an app password of its own, kept in Obsidian's secret storage on this device. You can see it, and revoke it if you lose the device, in your brain under **Account → Apps & devices → Drive**.

If **Connect Obsidian** is missing, check the address, account and Drive access first. Ask the operator to verify the running version. **Check the connection** in the plugin's settings tells you what it sees.

## The first sync

Before anything moves, a window titled **Start syncing with your brain** lists what the first sync will do:

- **Download from your brain**: everything your brain holds that the vault does not.
- **Upload to your brain**: notes in the vault your brain does not hold yet.
- **Already the same**: files that match.
- **Different in your brain**: your brain's version replaces the file in the vault, and the vault's version is kept in `Conflicts/`.
- **Stays in this vault only**: files your brain has no place for.

Read it, then choose **Start syncing**. **Not now** leaves everything as it was.

When the status bar says **Brain: synced**, open the test note in **Studio → Library → Notes**. Check the full text and audience before bringing in more.

## Write

Write as you always do. A note goes up a few seconds after you stop typing; a change made in your brain, in Studio or in chat, reaches the vault in about a second.

The status bar says where things stand:

- **Brain: synced**: everything is in step.
- **Brain: syncing…**: a sync is under way.
- **Brain: offline** or **Brain: not answering, trying again**: what you write waits, and goes up when your brain answers.
- **Brain: 2 files need attention**: click it to see which files did not sync, and why.

A dot beside a file in the file list says it is not in step: colored while it waits to sync, gray when it stays in the vault only, red when it is in conflict or your brain refused it. A file without a dot is in step.

Your brain refuses a file it cannot read, such as a post without the fields a post needs. The file stays in the vault with a red dot, and **Show files that are not synced** in the command palette gives the reason. Fix the file and save it; it goes up.

## Make new entries from templates

The plugin writes your brain's templates into `_obsidian/templates`, one per type, and points Obsidian's Templates at that folder unless you already chose one. To start a post, make a new file in `post/`, run **Templates: Insert template** from the command palette and pick **post**. The fields your brain needs are filled in; write the rest.

Two more things in `_obsidian/`:

- **Tables.** Each type has a base, a table of its entries that opens in Obsidian's Bases. `Pipeline.base` lists everything not yet published, grouped by status.
- **Dropdowns.** Install the Metadata Menu plugin and set its class files path to `_obsidian/fileClasses`, and fields like `status` offer their choices.

To have pasted images land where your brain keeps them, set **Settings → Files and links → Default location for new attachments** to **In the folder specified below** and enter `image`.

## Capture a thought

Click the paper-plane button in the ribbon, or run **Send a thought to your brain**. Type the thought; the title comes from its first line, and you can change it before you choose **Send**. It becomes a note at the top of the vault and goes up at once.

With text selected, **Send the selection to your brain** sends that instead.

A web address on its own is not made a note: your brain saves it as a link once you approve it in the Ask panel.

## Link to another brain's entry

A link to an entry of a brain yours is connected with names that brain first: `[[@yeehaa.io/post/scale|Scale Without a Center]]`.

- Type `[[@` and the plugin offers the brains yours is connected with. Pick one, then type a few words: it offers that brain's entries, and picking one writes the link with its title.
- Clicking such a link opens the copy your brain keeps of the entry, read-only, at `@brain/type/id.md`; with no copy, the entry's page in the browser, and Obsidian does not make a file of it. An entry that brain shares with yours and has no page opens as its text, read-only, in a window over the note. If that brain does not answer, or shows no such entry to you, a notice says so.

## Ask your brain

Click the Ask button in the ribbon, or run **Ask your brain**. A panel opens on the right.

Type a question and press Enter; Shift+Enter starts a new line. With a note open, **About** and the note's name is checked: the question is about that note. Uncheck it to ask about everything your brain holds.

Your brain answers from what it holds and lists its sources. A source that is in the vault opens on a click. A source from another brain opens as a link to it does, and **Insert link** puts that link at the cursor in your note. Ask the next question in the same panel to keep the conversation; **New conversation** starts over.

Your brain can also make changes for you, such as saving a link or making an entry. Each change waits in the panel with **Approve** and **Decline**; nothing changes until you choose.

## See what is related

Run **Show what your brain relates to this note**. A side panel lists the entries your brain holds nearest to the open note in meaning, whether or not you linked them. It follows you as you move between notes. An entry that is in the vault opens on a click.

It needs a brain that indexes by meaning. One that does not says so in the panel.

To see what the brains yours is connected with hold near the note too, turn on **Related across connected brains** in the plugin settings. It is off by default. When on, the panel lists their entries under **Other brains**, each marked with its brain, and a click opens one as a link to it opens. Your brain asks them only after you have stayed on a note for two seconds, and once until you save the note. Only the note's title and opening are sent, never the whole note. A brain that is busy or does not answer is named, and not asked again for now.

## Comment on a passage

Select words in a note and run **Comment on selection**, or choose it from the editor's right-click menu. The **Comments** panel opens on the right with the words quoted; write the comment and press Enter. Everyone who can read the entry sees the thread, in Studio and in their own vault.

**Show the comments on this note** opens the panel without a selection. It lists the note's threads in the order of their passages, and each passage is highlighted in the note. Click a highlight to see its thread, or the quoted words in a thread to select them in the note. Reply in the box under a thread; **Resolve** moves it under **Resolved**, where **Reopen** brings it back. **Remove** takes a thread away for everyone, after a second click; only the person who opened it or an admin can.

When your brain suggests a comment from what people said in a conversation, it stands at the top of the panel under **Suggested from conversations**, with where it was said and each person's own words. Click the quoted words to see the passage in the note. **Add to comments** makes it a thread for everyone who can read the entry; **Dismiss** removes it. Until then only the people of that conversation see it.

A comment stays with its words while the note is edited, here or anywhere else. When the words are gone, the thread says so: select the words it is about now and choose **Attach to the selected words**.

A note has to be in your brain before it can be commented on; what you typed since the last sync does not need to go up first. Comments are not files, so they never appear in the vault.

## Publish

Open a post, a deck or a project and run **Publish this entry**. Confirm once. What you changed in the file goes up first, and then your brain publishes it. If the entry is not ready, your brain says why and nothing is published.

Publishing requires an admin. [Check the website separately](../troubleshooting.md#post-not-live).

## When both sides changed

If you and someone else changed the same note, or you edited it in Studio while the vault was offline, your brain's version goes into the vault and yours is copied to `Conflicts/`. A notice says so and stays until you click it.

Clicking it, or running **Compare and settle conflicts**, shows the two versions side by side. Choose **Keep your version** or **Keep your brain's version**; the copy in `Conflicts/` goes, and so does the conflict in your brain's Inbox. **Decide later** leaves both. Nothing is lost while you decide.

## Rename and delete

Renaming a note renames it in your brain; it keeps its text and fields. Renaming an entry of another type is refused and undone, with a notice: rename those in Studio.

Deleting a file deletes it in your brain. Files that went missing some other way, or more than five deleted at once, wait for your yes: a window titled **Delete these files?** offers **Delete in my brain** or **Bring them back**.

## A week later

The vault is the brain, on your device. You write offline on a train and it goes up when you are back online. A note you wrote in chat is in the vault when you open your laptop.

- **Asks across everything** you hold, from the note you are in, with sources that open in the vault.
- **Shows related notes** you forgot you wrote.
- **Publishes a post** from the file you are editing, after one yes.
- **Keeps working offline** and catches up when your brain answers.

Exact steps: [The Drive and Obsidian](../drive-and-obsidian.md), [Content management](../content-management.md), [Studio](../studio.md).
