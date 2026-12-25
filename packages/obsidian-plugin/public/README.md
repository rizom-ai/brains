# Rizom Brain

Keep an Obsidian vault on your own device in step with your Rizom brain. Obsidian stays as fast as with any local vault and works offline; notes and images sync in the background.

You need a Rizom brain at version 0.2.0-alpha.769 or later with its drive turned on, and an account on it. With an older brain the plugin cannot sync. Linking to, searching and asking connected brains, Related across brains, and shared copies under `@brain/type/id` need a brain at 0.2.0-alpha.931 or later.

## What it does

- Notes and images go both ways between the vault and your brain. A change made in your brain reaches the vault in about a second.
- PDFs and EPUBs go both ways too, in the `document` folder. Sending one to your brain needs a brain recent enough to take it; an older one says so, and the file stays in the vault.
- Your vault mirrors your brain: notes at the top, other entries in a folder per type. A file your brain has no place for stays in the vault only, and is listed with the reason.
- Renaming a note here renames it in your brain. A rename your brain cannot take is undone, with a notice.
- When a note was changed here and in your brain, your brain's version goes into the vault. Yours is copied to `Conflicts/` and kept in your brain's Inbox. Nothing is lost. A notice, the status bar and the command "Compare and settle conflicts" show both versions side by side; choosing one clears the copy, and the Inbox entry too when your brain is recent enough to be told.
- A dot beside a file in the file list says it is not in step: colored while it waits to sync, gray when it stays in this vault only, red when it is in conflict or your brain refused it. A file in step has no dot. The dots can be turned off in the settings.
- The command "Show what your brain relates to this note" opens a side panel listing the entries your brain holds nearest to the open note, linked or not. It needs a brain recent enough to tell, and one that indexes by meaning.
- "Send a thought to your brain" (a command and a button in the ribbon) and "Send the selection to your brain" make a note of a piece of text at the top of the vault, titled by its first line, and it goes up like any note.
- "Ask your brain" (a command and a button in the ribbon) opens a side panel where you ask a question and your brain answers from what it holds, with its sources; a source in the vault opens on a click. A question can be about the open note. Your brain can also make changes for you, such as saving a link you send it; each one waits in the panel for your Approve or Decline. It needs a brain recent enough to be asked, with chat turned on.
- "Comment on selection" (a command and an item in the editor's menu) starts a thread of comments on the selected words, for everyone who can read the note in your brain. "Show the comments on this note" opens a side panel with the note's threads, where you reply, resolve, reopen and remove; the commented passages are highlighted in the note, and a click on one shows its thread. A comment stays with its words while the note is edited, and can be attached to other words when they are gone. Comments your brain suggests from conversations stand at the top of the panel under "Suggested from conversations": "Add to comments" makes one a thread, "Dismiss" removes it. It needs a brain recent enough to keep comments.
- "Publish this entry" on a post, deck or project asks your brain to publish it now, after one confirmation. It is for an admin of the brain, as publishing in chat is. What you changed in the file is sent first, and nothing is published when that fails or the file is in conflict. Your brain decides whether the entry is ready; its reason is shown when it says no. It needs a brain recent enough to be asked.
- A note deleted here is deleted in your brain. Files that went missing some other way, and more than five deletes at once, wait for your yes.
- The first sync shows what it will download, upload and replace, and starts only when you say so. In a vault that already holds notes of its own, it warns that they go to your brain and suggests a new, empty vault for it.
- Your brain's templates, field definitions and table views are written to `_obsidian/`.

## Set it up

1. Install the plugin and turn it on.
2. In its settings, enter your brain's address, for example `yourname.rizom.ai`.
3. Choose **Connect**. Your brain opens in the browser; confirm there. The plugin gets its own app password, which you can revoke in your brain under Account, Drive.

## What it sends, stores and changes

- **Network.** The plugin talks only to your brain's address, the one you enter. It sends and fetches your notes and images there, asks it what relates to the open note when that panel is open, sends it the questions you ask (with the open note's path when the question is about it), asks it for the comments on the note you open (`.brain/comments`, with the note's path), sends it what you do with them and with the comments it suggests (the same call, with the note's path, your comment or reply, and, for a new thread or one you attach to other words, the selected words with up to 48 characters on either side of them), and sends nothing anywhere else. No telemetry, no analytics, no ads.
- **Account.** It needs an account on your brain, and signs in with an app password made for it.
- **Stored on your device.** The app password is kept in Obsidian's secret storage on this device, outside the vault folder, so it is not copied along when the vault is synced, backed up or shared. Obsidian encrypts it with your system's keychain where there is one, and tells you when it cannot. Like everything in your vault, it is readable by other plugins you install. The record of what was synced is kept in the plugin's `data.json` in this vault's configuration folder. Revoke the app password in your brain if a device is lost.
- **Changes outside your notes.** It writes `_obsidian/` and `Conflicts/` in the vault, and marks rows of Obsidian's file list. Once, if you have not chosen a template folder, it points Obsidian's Templates at `_obsidian/templates`.

## Not yet

- Notes in folders of your own and canvases are not synced. They stay in the vault.
- Obsidian's own settings are not synced between devices.

## Source and license

The source is in the brains repository, under `packages/obsidian-plugin` and, for the sync engine, `packages/vault-sync`: https://github.com/rizom-ai/brains. This repository holds the releases and, under `src/`, a copy of the source each release was built from, with the sync engine under `src/vault-sync/`. The released `main.js` is not minified, and each release's files carry a GitHub attestation that they were built here: `gh attestation verify main.js --repo rizom-ai/obsidian-rizom-brain`.

Licensed under the AGPL, version 3. See `LICENSE`.
