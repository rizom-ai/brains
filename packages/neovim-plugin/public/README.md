# Rizom Brain for Neovim

Keep folders of notes on your own computer in step with your Rizom brains while you write in Neovim, one folder per brain. Each is a plain folder: Neovim stays as fast as with any file, and it works offline; the brain's changes arrive in the folder, and what you save goes up.

## What you need

- Neovim 0.10 or later.
- The `brain` command from `@rizom/brain` 0.2.0-alpha.819 or later: `bun add -g @rizom/brain`. The plugin runs `brain vault <folder> --json`, which does the syncing.
- A Rizom brain at version 0.2.0-alpha.769 or later with its drive turned on, and an account on it. Connecting in the browser needs 0.2.0-alpha.819 or later; with an older brain, create an app password in its Drive section and enter it once on a terminal with `brain vault <folder> --address <brain> --once`.

## Set it up

With lazy.nvim:

```lua
{
  "rizom-ai/rizom-brain.nvim",
  version = "*",
  opts = {
    vaults = {
      -- The address the first time only; the folder keeps it.
      { folder = "~/brains/mine", address = "yourname.rizom.ai" },
      -- As many as you like, each with its own brain; the name is shown
      -- when there are several, the folder's own unless set.
      { folder = "~/brains/team", address = "team.rizom.ai", name = "team" },
    },
  },
}
```

Then, in a file of each folder, run `:Brain connect`. Your brain opens in the browser on its Drive section; its Connect card shows a code and a port, and Neovim shows the same two: connect only if they match. `brain vault` gets an app password of its own and keeps it.

## What it does

- Opening a file in a folder starts that folder's sync. A folder inside another, or set twice, is refused. The first sync shows what it will download, send up and replace, and asks before it does anything.
- Your folder mirrors your brain: notes at the top, other entries in a folder per type. Hidden files and folders, such as `.git`, are never synced.
- `:w` sends the file up at once. A file with unsaved changes is left alone: a change from your brain to it waits.
- A file your brain changed is read again in its buffer when the buffer holds no changes of its own. A file your brain moved takes its buffer along.
- A note renamed in the folder is renamed in your brain, which keeps the entry.
- A note deleted in the folder is deleted in your brain. Deleting more than five files at once, or deleting files while sync was off, requires confirmation. The prompt offers No first. Run `:Brain stop` then `:Brain start` to review declined deletions again.
- If `brain` is missing or too old, Neovim explains how to update it. If `brain vault` fails, Neovim shows its exit code and recent errors. After three failed starts in a row, run `:Brain start` to try again.
- When a note changed in both places, your brain's version goes into the file and yours into `Conflicts/`. `:Brain conflicts` shows them side by side in a tab, yours on the left; `:Brain keep mine` or `:Brain keep brain` settles it.
- `:Brain status`, `:Brain sync`, `:Brain stop`, `:Brain start` act on the folder of the file you are in; outside the folders they ask which, and `:Brain status` lists them all. For the statusline: `require("rizom-brain").status()`, which names the folder when there are several, as in "Brain team: in step". `:help rizom-brain` has the rest.
- `:Brain create [type]` makes a new entry from your brain's template for its type, titled as you say, and opens it.
- Links as your brain writes them, `[[type/id|words]]`: completion after `[[` by title (nvim-cmp source `rizom_brain`, or `<C-x><C-o>`), `gf` on a link to open the entry, and `:Brain backlinks` for what links to the note you are in.
- `:Brain ask <question>` asks your brain about the note you are in, or on a selection about the lines selected; the answer opens in a pane beside it, with its sources (Enter opens one) and the changes it waits to make, which `:Brain approve` and `:Brain decline` answer. `:Brain new` starts a new conversation. It needs a brain with chat turned on.
- `:Brain capture <text>`, or on a visual selection, sends a thought to your brain as a note at the top of the folder, titled by its first line. A web address alone is saved as a link, after your yes in the Ask pane.
- `:Brain publish` in a post, deck or project asks your brain to publish it now, after one yes. Your brain decides whether it is ready and says why not.
- `:Brain related` keeps a pane beside your note with what your brain relates to it, following you from note to note.
- `:'<,'>Brain comment` on a visual selection opens a thread of comments on the words selected, for everyone who can read the note. `:Brain comments` lists the note's threads beside it and highlights their passages; there, `<CR>` goes to a passage, `r` replies, `x` resolves or reopens, `a` attaches a thread whose words are gone to the words last selected, and `D` removes it. Comments your brain suggests from conversations are listed above the threads: `+` adds one to the comments, `-` dismisses it. It needs a brain recent enough to keep comments.
- `:Brain search <query>` searches your brain by meaning, into the quickfix list; `:Telescope rizom_brain search` picks from it.
- With telescope.nvim and `require("telescope").load_extension("rizom_brain")`: `:Telescope rizom_brain brains` picks a brain, to open its notes or start, stop, sync or connect it; `notes` and `grep` search the notes of every folder; `related` lists what your brain holds nearest to the open note, with a preview. `related` needs a brain that indexes by meaning and a `brain` command recent enough to ask.

## What it sends, stores and changes

- **Network.** Only `brain vault` talks to your brain, at the address you set, and to nothing else. Connecting listens on `127.0.0.1` only, for the minutes it waits for you. No telemetry, no analytics.
- **Stored on your computer.** The app password is kept in `~/.config/rizom-brain/credentials.json`, readable by you only. The record of what was synced is in `.rizom-brain/` inside each folder, with a trash of files your brain deleted. Revoke the app password in your brain, under Account, Drive, if a computer is lost.
- **Changes outside your notes.** It writes `.rizom-brain/` and `Conflicts/` in each folder.

## Source and license

The source is in the brains repository, under `packages/neovim-plugin` (the plugin) and `packages/brain-cli` (`brain vault`): https://github.com/rizom-ai/brains. This repository holds the plugin as each release was made from there; a release is tagged with its version.

Licensed under the AGPL, version 3. See `LICENSE`.
