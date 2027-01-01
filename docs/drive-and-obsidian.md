# The Drive and Obsidian

A brain can be mounted as a network drive. The drive serves the brain's entries over WebDAV on `/dav`, as the same folders and files `brain-data/` holds, so you can open and edit them in your computer's file manager or any editor. The Rizom Brain plugin for Obsidian uses the same drive to keep an Obsidian vault in step with the brain.

**Before your first sync:** a new note without visibility starts Public. [Prepare one file safely](./visibility.md#before-sync). Choose [Obsidian](./guides/obsidian.md#start-with-a-new-vault), [Neovim](./guides/neovim.md) or [a folder on disk](#brain-vault). If edits disagree, [compare both versions](./troubleshooting.md#sync-conflict).

## Turning it on and off

The drive is the `webdav` capability, a member of the `web` bundle, so every brain that serves HTTP has it. It is served by the brain's own HTTP listener and signs people in through `auth-service`. A brain without `web` has no drive. To turn it off:

```yaml
remove:
  - webdav
```

The only setting is the largest markdown file a client may save:

```yaml
plugins:
  webdav:
    maxFileBytes: 5242880 # default, 5 MiB
```

## App passwords

File managers and mount tools use an app password rather than a passkey. You need a Trusted or Admin account.

1. In Studio, open your name → **Account → Apps & devices → Drive**. Copy the drive address from this page.
2. Name the computer. Leave **Allow saving changes** off for read-only access. Enable it only if this device should edit your files.
3. Choose **New app password**. Save the generated username and password securely when shown; you won't see the password again. Try opening a harmless file before relying on the mount.
4. To disconnect a device, select **Revoke → Revoke app password** for its entry. The old credentials should no longer open a file. Previously downloaded files remain on the device.

An app password:

- works only on `/dav`; it is never a Studio session or an MCP token;
- is read-only unless you create it with **Allow saving changes**;
- expires a year after it is created, and can be revoked in the same tab at any time;
- is refused over plain HTTP, except on `localhost`;
- stops working at once if its owner is suspended or lowered to Public. A suspension ends it for good: once reactivated, the owner creates a new one.

Every request runs at the visibility of the app password's owner: a Trusted person sees public and shared entries, an Admin restricted ones too. Anything outside that is not listed and answers as a path that does not exist.

## Mounting the drive

**Account → Apps & devices → Drive** shows the drive's address and the steps for each client. The address is `https://<your-brain>/dav/`.

| Client      | How to connect                                                                                                                                                                   |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS       | Finder → Go → Connect to Server → `https://<host>/dav/`                                                                                                                          |
| Windows     | File Explorer → This PC → Map network drive → `https://<host>/dav/`, with "Connect using different credentials"                                                                  |
| GNOME Files | Connect to `davs://<host>/dav/`                                                                                                                                                  |
| rclone      | `rclone config create <name> webdav url=https://<host>/dav/ vendor=other user=<username> pass=<password> --obscure`, then `rclone mount <name>: ~/Brain --vfs-cache-mode writes` |

davfs2 and other WebDAV clients work too.

## What the drive shows

```text
/dav/                          type folders and root-level notes
/dav/<type>/<a>/<b>.md         an entry of <type>, with id a:b
/dav/book/<book>/<section>.md  a contained type, inside its container's folder
/dav/image/<id>.<ext>          image files
/dav/document/<id>.<ext>       documents: PDF and EPUB files
/dav/@<brain>/<type>/<id>.md   another brain's entry this brain keeps a copy of, read-only
```

A folder exists while something you may see is inside it.

A copy of an entry another brain shares with yours sits at its address, under `@` and that brain's domain, as its owner wrote it. Nothing there can be saved, deleted or added to; a copy whose owner stopped sharing it goes. Connected brains' own records are not on the drive.

## How edits become entries

A file saved on the drive goes through the same checks as a Studio edit:

- The type's schema reads the file. A file it cannot read (frontmatter that is not YAML, a missing required field) is refused with the reason, and nothing changes.
- A note keeps every property you give it. One the brain does not read, such as `status: done`, stays in the file as you wrote it.
- Your role's permissions apply. Moving an entry into a published status needs permission to publish. Refusals are recorded in the access log.
- A file that names no `visibility` keeps the stored one; a new note without one is Public from someone who may publish notes, such as an Admin, and Shared from anyone else. The local file may not show the field after saving. Reopen the note in Studio to verify the stored audience.
- `groups` names [the groups a record is kept for](./visibility.md#groups). Only an Admin's save can change it; a file without it keeps the stored ones.
- A save that changes nothing writes nothing.
- An empty file saved over an entry that has text does not empty the entry: many programs empty a file before they write it. The computer that sent it may show the file as empty for up to ten minutes. To empty a note on purpose, edit it in Studio.

**Creating.** A new file creates the entry its path names: `post/first.md` is the post `first`, and a file at the root is a note. The path must be one `brain-data/` could hold, and the id must be free. A new folder is only a place to save into until an entry is saved inside it.

**Deleting.** Deleting a file deletes its entry, if your role may delete it. A folder goes when the last entry inside it does.

**Renaming.** Renaming a note's file renames the note: it keeps its text, metadata and visibility, and only its id changes. Renaming other types' files, and copying entry files, is refused.

**Images.** A PNG, JPEG, GIF or WebP saved in `image/`, up to 25 MiB, is stored as an image entry. Replacing an image keeps its title, alt text and visibility.

**Conflicts.** A save only goes through over the version it was based on. A save made over a version that changed since you last read it is not written over the newer one: it is kept as a conflict in the brain's Inbox, where an Admin can apply it or keep the current version (see [Studio](./studio.md#the-inbox)). The newer version stays in place until then.

Editor swap files, backups and the hidden folders desktops write (such as macOS's `.Trashes`) are kept in memory for the person who wrote them for ten minutes, and never become entries.

## Obsidian

### The Rizom Brain plugin

The Rizom Brain plugin for Obsidian keeps a vault on your own device in step with the brain. Obsidian stays as fast as with any local vault and works offline; the plugin syncs in the background through the drive. It needs a brain at version 0.2.0-alpha.769 or later with its drive on.

Install it from Obsidian's community directory: Settings → Community plugins → Browse, search for Rizom Brain, then Install and Enable. [Writing in Obsidian](./guides/obsidian.md) walks through a first week with it.

To connect it:

1. In the plugin's settings, enter the brain's address.
2. Choose **Connect**. The brain opens in the browser on **Account → Apps & devices → Drive**; confirm there.
3. The brain creates an app password that may save changes and hands it back to Obsidian. You can also create one yourself in the Drive tab and enter its username and password.

The first sync shows what it will download, upload and replace, and starts only when you say yes. In a vault that already holds notes of its own, it warns that they go to the brain and suggests a new, empty vault: the plugin syncs whichever vault it is turned on in, and one vault per brain keeps them apart.

### What it syncs

| In the vault                                   | In the brain                        |
| ---------------------------------------------- | ----------------------------------- |
| `Name.md` at the top of the vault              | the note `Name`                     |
| `<type>/…/name.md` in a folder the brain lists | the entry of that type at that path |
| an image in `image/`                           | the image                           |
| a PDF or an EPUB in `document/`                | the document                        |
| `@<brain>/<type>/<id>.md`                      | another brain's entry, read-only    |
| anything else                                  | nothing; it stays in the vault only |

Files that stay in the vault only are listed, with the reason, from the status bar. Notes in folders of your own, canvases, and PDFs or EPUBs outside `document/` are not synced.

- Changes made in the brain reach the vault in about a second: the plugin asks the drive what changed, and the brain answers when something does.
- Renaming a note renames it in the brain. A rename the brain refuses is undone, with a notice.
- When a note changed in both places, the brain's version goes into the vault; yours is copied to `Conflicts/` in the vault and kept in the brain's Inbox.
- A file deleted in Obsidian is deleted in the brain. Files that went missing some other way, and more than five deletions at once, are deleted only after you confirm.
- An image a note embeds from `image/` becomes the brain's image reference (`entity://image/<id>`), and back.
- Another brain's entries, under `@<brain>/`, open as they read and are never sent to the brain: an edit or a delete there is undone at the next sync, and a file you add there stays in the vault only.

### Templates, fileClasses and bases

The drive describes the brain's types to sync clients, and the plugin writes `_obsidian/` in the vault from that description: a template and a fileClass per type, and a base per type plus `Settings.base` and `Pipeline.base`. Templates and fileClasses follow the brain. A base is yours once you change it; one you never changed follows the brain and gains new types.

The plugin points Obsidian's Templates at `_obsidian/templates` unless you already chose a folder. Dropdowns from the fileClasses need the Metadata Menu plugin, with its class files path set to `_obsidian/fileClasses`.

Earlier versions wrote `_obsidian/` from the brain itself, through an `obsidian-vault` capability. That capability is retired: a brain no longer writes `_obsidian/` into `brain-data/` (files already there are left alone), and a `brain.yaml` that still adds `obsidian-vault` boots with a warning that the name is ignored.

### Obsidian's own settings

When the drive is opened directly as a vault, Obsidian keeps its settings, open tabs and plugins in `.obsidian` at the root. The drive keeps that folder for each person, never as an entry, stored with the brain's runtime state, so it survives restarts and is there from that person's other devices. Each person's `.obsidian` holds up to 32 MiB.

With the plugin, `.obsidian` is the local vault's own folder and is not synced. The plugin keeps its app password in Obsidian's secret store on that device, not in a file in the vault. Revoke it in **Account → Apps & devices → Drive** if the device is lost. Its other settings and its sync record are in its `data.json`, in `.obsidian/plugins/rizom-brain/`.

**Do not let iCloud, Syncthing, Obsidian Sync or any other tool copy that `data.json` between devices.** The sync record says which version of each file this device and the brain last had in common. With another device's record, a note that is still old here looks like one you edited here, and the plugin uploads it over the newer version in the brain. Exclude the file from any such tool, and connect the plugin on each device by itself.

## <a name="brain-vault"></a>A folder on disk: `brain vault`

`brain vault` keeps a plain folder in step with the brain, for any editor, with the same engine as the Obsidian plugin and the same layout (see What it syncs):

```sh
brain vault ~/brain --address yourbrain.example
```

It makes the first sync, then keeps following until you stop it with Ctrl+C. Changes made in the brain arrive within a moment, and a file you save goes up once you have stopped typing in it for two seconds. Everything is also compared every 30 minutes, or every five while the brain cannot be asked for changes. With `--once` it syncs once and exits, for a script or a timer.

- Name the brain the first time; once a sync with it worked, the folder keeps it, and later runs need only `brain vault ~/brain`. A folder syncs with one brain, and with one `brain vault` at a time.
- The first sync shows what it will download, send up and replace, and starts on a yes. `--yes` says yes without asking.
- The app password comes from `BRAIN_VAULT_USERNAME` and `BRAIN_VAULT_PASSWORD`, or from Connect: with `--connect`, or on a terminal when none is kept and you say yes to it, your brain opens in the browser on **Account → Apps & devices → Drive**. Its Connect card shows a code and a port: connect only if both match what `brain vault` shows. The brain then hands `brain vault` an app password of its own, through an address on this computer only. You can also create one there yourself, with "may save changes", and type it on a terminal by saying no to the browser. It is kept in `~/.config/rizom-brain/credentials.json`, readable by you only.
- The folder's sync record is in `.rizom-brain/` inside it. When that record cannot be read, `brain vault` stops and says so rather than guessing the brain. A file deleted because the brain deleted it goes to `.rizom-brain/trash/`.
- A note renamed in the folder, while `brain vault` follows or between runs, is renamed in the brain, which keeps the entry: a note the brain still has unchanged is gone, and one new note holds the same text. A note changed as well as renamed, an empty note, or one of two with the same text becomes a new entry instead, and the old one counts as deleted; so does any other file moved, which the brain does not move. A rename the brain refuses is undone in the folder.
- A file you delete while `brain vault` follows is deleted in the brain. Files that went missing while it was not running, or more than five at once, are deleted in the brain only after you confirm on a terminal.
- Hidden files and folders, such as `.git`, are never synced. A linked file or folder is followed: a new version is written where the link leads, and the link stays. Changes inside a linked folder are found at the next full compare.
- While following, a brain that cannot be reached, or does not show its drive for a moment, is asked again; what was saved meanwhile goes up once it answers. Deletions waiting for a yes are asked once, on a terminal, and syncing goes on while the question is open. If you decline, nothing is deleted. Stop and restart `brain vault` to review those deletions again.
- It exits with 0 when the folder is in step or following was stopped, 1 when the brain cannot be reached or the folder cannot be written, 2 when something waits for you (an address, an app password, or a yes; with `--once`, deletions waiting for one too), and 130 when Ctrl+C stopped it before the folder was in step. A second Ctrl+C ends it at once.

### In Neovim

The Rizom Brain plugin for Neovim, in `packages/neovim-plugin` of the brains repository, runs `brain vault <folder> --json` for each folder you set, one per brain, while you write: it starts a folder when you open a file in it, asks the first sync in Neovim, sends a file up when you save it, leaves files with unsaved changes alone, reads a buffer again when the brain changed its file, takes a buffer along when the brain moved its file, and tells of conflicts. `:Brain conflicts` shows a conflict as a diff of your version and the brain's, and `:Brain keep mine` or `:Brain keep brain` settles it. `:Brain connect` connects it to the brain in the browser. `:Brain status`, `:Brain sync` and `:Brain stop`, each for the folder of the file you are in; `require("rizom-brain").status()` for the statusline. With telescope.nvim, `:Telescope rizom_brain brains`, `notes`, `grep` and `related` pick a brain, a note across the folders, or what the brain relates to the open note. `:Brain ask` asks the brain about the open note in a chat pane, with `:Brain approve` and `:Brain decline` for the changes it waits to make. `:Brain capture`, with a text or on a selection, sends a thought as a note at the top of the folder. `:Brain publish` publishes the post, deck or project you are in, after one yes. Links between entries complete after `[[`, open with `gf`, and `:Brain backlinks` lists what links to the note you are in. `:Brain create [type]` makes a new entry from the brain's template for its type. `:Brain comment` on a selection opens a thread of comments on the words selected, and `:Brain comments` lists the threads of the note you are in, with their passages highlighted. Its README has the setup, and [Writing in Neovim](./guides/neovim.md) walks through a first week with it.

With `--json`, `brain vault` speaks JSON lines with any editor that runs it: what it plans, reports and asks goes out on standard output, and answers, saves, the files held unsaved, `sync`, `conflicts`, `settle`, `related`, `question`, `approval`, `publish`, `shapes`, `template`, `search`, `brains`, `resolve` and `stop` come in on standard input. The conflicts waiting are told once it follows the brain and after every sync; `settle` hands back the `seen` it was told, so a file changed since is not replaced. `related`, with an `id` and a `path`, is answered by a `related` line with the same `id`: the entries the brain holds nearest to that file, or the reason it cannot tell; it does not wait for a sync. `question` (a question, and a conversation and a file when named) and `approval` (yes or no to a change the brain waits to make) are answered by a `reply` line with the same `id`, holding the brain's turn of the conversation or the reason it cannot be asked. `publish`, with an `id` and a `path`, sends up what changed in that file, asks the brain to publish its entry, and is answered by a `published` line with the same `id`; a published entry is synced back at once. `search`, with an `id` and a `query`, is answered by a `found` line with the same `id`: the entries found, each as its path, title, type, score, excerpt and whether the folder holds it, or the reason the brain cannot be searched; it does not wait for a sync. With `brains` (`all`, or a comma list of domains), it searches the brains yours is connected with too, sending them only the words typed: the `found` line then also holds `others` (each brain with its entries, by address, title, excerpt and page), `notAnswering` and `busy`. `brains`, with an `id`, is answered by a `brains` line with the same `id`: the brains yours is connected with, each by its domain and name. `resolve`, with an `id` and an `address` (`@yeehaa.io/post/x`), is answered by a `resolved` line with the same `id`: the entry's title and page, or `not-found` or `not-answering`. Closing the input stops it.

## Link to another brain's entry

A link to an entry of a brain yours is connected with names that brain first: `[[@yeehaa.io/post/scale|Scale Without a Center]]`. In Obsidian and Neovim, typing `[[@` offers the connected brains, then the entries of the one picked; following such a link opens the entry's copy in the vault, read-only, when your brain keeps one; else its page in the browser; else, for an entry that brain shares with yours, its text, read-only. Or it says the brain does not answer or shows no such entry. In Studio's editor, a ⌘-click on one opens, in a new tab, the copy in Studio, read-only, its page, or its shared text.

The drive answers both for a sync client: `.brain/brains` lists the brains its person may link to, the approved ones the brain keeps and has not archived, by domain and name; `.brain/resolve?address=@yeehaa.io/post/x` answers the entry's title and page, from what the brain last heard of a saved link or by asking that brain now. It answers 404 when that brain shows no such entry, and `not-answering` when it does not answer and never gave a page. An editor that can show an entry's text adds `&readable=1`, and is answered first with a copy the brain holds, as the person may see it (`copy`, with its `path` on the drive), and, for a person at trusted or above, with the signed text of an entry a trusted brain shares with this one (`shared`, with its `text`). Without it, the answer is pages only, as older editors read it.

A link to another brain's entry that stops resolving, because the entry is gone or the brain no longer answers, is flagged in the Inbox; the link stays as you wrote it. Your brain resolves an entry that brain shares with yours, not only its public ones, when that brain trusts yours.

## Comment on a passage

People who can read an entry comment on a passage of it and answer each other in a thread, in Studio and in Obsidian. In Obsidian, **Comment on selection** starts a thread on the selected words, the **Comments** panel lists the threads of the open note, and their passages are highlighted in the editor. Comments the brain suggests from conversations stand above the threads, in the Obsidian panel and in Neovim's list, to be added to the comments or dismissed. [Writing in Obsidian](./guides/obsidian.md#comment-on-a-passage) has the steps.

The drive answers for a sync client: `GET .brain/comments?path=<file>` lists the threads on the entry a file is, with the comments the brain suggests to that person apart from them, and `POST .brain/comments` opens a thread, answers, resolves, reopens, attaches a thread to another passage or removes one, and adds a suggested comment to the threads or dismisses it, as the person the app password belongs to. A passage is sent as its words and the words around it, never as a position, so the brain finds it in its own copy of the entry and a file with unsent edits needs no upload first. Threads are kept by the brain and are not files on the drive.

## Related docs

- [Studio](./studio.md)
- [Content Management](./content-management.md)
- [Directory Sync Git Overview](./directory-sync-git.md)
