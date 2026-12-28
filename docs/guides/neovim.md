---
title: Writing in Neovim
slug: neovim
order: 46
section: Use a brain
persona: Writing in Neovim
for: Write in plain files with your own keys. Sync through Drive with a Trusted or Admin account.
summary: Plain files, kept in step with your brain
material:
  - from: Notes
    where: A folder of Markdown you already keep
    becomes: note
    how: Copy them to the top of the folder you give your brain
  - from: Drafts of posts
    where: Files you meant to publish
    becomes: post
    how: Run :Brain create post and paste the text in
  - from: Passing thoughts
    where: Lines in whatever you are editing
    becomes: note
    how: Select them and run :Brain capture
  - from: Links you want to keep
    where: An address on your clipboard
    becomes: link
    how: Run :Brain capture with the address alone, then approve it
---

## Install

You need Neovim 0.10 or later, a Trusted or Admin account with **Account → Apps & devices → Drive** available, and the `brain` command, which does the syncing. With [Bun](https://bun.sh) installed:

```sh
bun add -g @rizom/brain
```

Then add the plugin. With lazy.nvim:

```lua
{
  "rizom-ai/rizom-brain.nvim",
  version = "*",
  opts = {
    vaults = {
      { folder = "~/brains/mine", address = "yourname.rizom.ai" },
    },
  },
}
```

The folder is where your brain's files will live. Use a new, empty one. Eligible files already there go to your Brain on the first sync. **A new note without visibility starts Public.** [Set its audience](../visibility.md#before-sync) before saving it into this folder. Each brain gets a folder of its own; add a line per brain, with a `name` to tell them apart, as in `{ folder = "~/brains/team", address = "team.rizom.ai", name = "team" }`.

## Connect

Open any file in the folder, for example `:e ~/brains/mine/start.md`, and run `:Brain connect`.

Your brain opens in the browser on **Account → Apps & devices → Drive**. Its Connect card shows a code and a port, and Neovim shows the same two. Connect only if both match. `brain vault` then gets an app password of its own and keeps it, readable by you only.

You connect once per folder. You can see the app password, and revoke it, in **Account → Apps & devices → Drive**.

## The first sync

Right after connecting, Neovim asks whether to make the first sync, with how many files it will download, send up and replace. Review the plan. Choose **Yes** only if every change is expected. Nothing moves before that. Save one harmless test note, then check its text and audience in **Studio → Library → Notes** before adding more.

Your folder now mirrors your brain: notes at the top as `name.md`, every other entry in a folder named after its type, such as `post/brewing.md`, images in `image/`. Files your brain has no place for, and hidden ones such as `.git`, stay in the folder only.

## Show where it stands

`:Brain status` tells you. For a statusline that always shows it, use `require("rizom-brain").status()`. With lualine:

```lua
require("lualine").setup({
  sections = {
    lualine_x = { function() return require("rizom-brain").status() end, "filetype" },
  },
})
```

It reads **Brain: in step** when everything is synced, **Brain: syncing** while it works, and **Brain: away** when your brain cannot be reached. What you write while it is away goes up when it answers. With several folders it names the folder, as in **Brain team: in step**.

## Write

Write and `:w` as usual. A saved file goes up at once.

A change made in your brain, in Studio or in chat, arrives in the folder within a moment. If the file is open and has no unsaved changes, its buffer is read again. If it does have unsaved changes, the brain's change waits until you save, so nothing you typed is overwritten.

Your brain refuses a file it cannot read, such as a post without a title, and says why. Fix it and save again.

## Make new entries

`:Brain create` asks which type, then a title, and opens the new file with your brain's template filled in: its fields, the title and today's date. `:Brain create post` skips the first question. A note lands at the top of the folder, any other entry in its type's folder. The file goes up at once, so it is in your brain before you write a word.

## Link entries

Your brain links entries as `[[type/id|words]]`, such as `[[post/brewing|On brewing]]`.

- Type `[[` and completion offers the folder's entries by title. With nvim-cmp, add `{ name = "rizom_brain" }` to its sources; without it, press `<C-x><C-o>`.
- `gf` on a link opens the entry's file.
- `:Brain backlinks` lists every line that links to the note you are in, in the quickfix list.

## Link to another brain's entry

A link to an entry of a brain yours is connected with names that brain first: `[[@yeehaa.io/post/scale|Scale Without a Center]]`.

- Type `[[@` and completion offers the brains yours is connected with, by name. Pick one, then type a few words: completion offers that brain's entries, and picking one writes the link with its title.
- `gf` on such a link opens the copy your brain keeps of the entry, read-only, at `@brain/type/id.md`; with no copy, the entry's page in the browser. An entry that brain shares with yours and has no page opens as its text, read-only, in a buffer named `brain://@brain/type/id`. If that brain does not answer, or shows no such entry to you, the plugin says so.

## Capture a thought

`:Brain capture` asks for the thought, offers a title from its first line, and makes a note at the top of the folder. Select lines and run `:'<,'>Brain capture` to send them instead. It goes up at once.

A web address on its own is not made a note. Your brain fetches it and offers to save it as a link, in the Ask pane, where you approve it.

## Ask your brain

`:Brain ask` asks for a question about the note you are in. The answer opens in a pane on the right, as Markdown, with its sources.

- Enter on a source that is in the folder opens it.
- A source from another brain shows its address, `@yeehaa.io/post/x`: Enter opens it as `gf` opens a link to it, and `i` inserts it as a link at the cursor in your note.
- `a` in the pane asks the next question in the same conversation. `:Brain new` starts a new one.
- Select lines first and run `:'<,'>Brain ask` to ask about them: they go quoted under your question.

Your brain can also make changes for you, such as saving a link or making an entry. Each waits in the pane with a number. `:Brain approve` or `:Brain decline` answers the first; `:Brain approve 2` the one numbered 2. Nothing changes until you answer.

## Comment on a passage

Select words in a note and run `:'<,'>Brain comment`. It asks what you want to say and opens a thread on those words, for everyone who can read the note. You do not need to save first.

`:Brain comments` lists the note's threads in a pane beside it, and highlights the passage of each open thread in the note.

- Enter on a thread goes to its passage.
- `r` replies, `x` resolves the thread or reopens it.
- `D` removes a thread you opened, after a yes.
- `+` adds a suggestion to the comments, `-` dismisses it.
- `q` closes the list.

A comment stays with its words while the note is edited. When the words are gone, the thread is listed as lost: select the words it is about now, then press `a` on it in the list.

When your brain suggests a comment from what people said in a conversation, the list shows it above the threads under **Suggested from conversations**, with where it was said and each person's own words. Enter on a suggestion goes to its passage and highlights it. `+` makes it a thread for everyone who can read the note; `-` removes it. Until then only the people of that conversation see it.

## See what is related

`:Brain related` opens a pane beside your note with the entries your brain holds nearest to it in meaning, linked or not. It follows you from note to note and asks again when you save. Enter on an entry the folder holds opens it. `:Brain related` again closes it.

It needs a brain that indexes by meaning. One that does not says so in the pane.

To see what the brains yours is connected with hold near the note too, set `related = { other_brains = true }` in setup. It is off by default. When on, the pane lists their entries under "Other brains", each marked with its brain, and Enter opens one as `gf` opens a link to it. Your brain asks them only after you have stayed on a note for two seconds, and once until you save the note. Only the note's title and opening are sent, never the whole note. A brain that is busy or does not answer is named, and not asked again for now.

## Search by meaning

`:Brain search tea ceremonies` searches your brain, by meaning where it keeps an index of meaning and by words where it does not. What the folder holds goes to the quickfix list with the passage that matched; what it does not hold is counted. It needs a brain and a `brain` command at 0.2.0-alpha.895 or later.

`:Brain search! tea ceremonies` searches the brains yours is connected with too: their entries follow yours, each marked with its brain, and Enter on one opens its page in the browser.

## Pick with Telescope

With telescope.nvim, load the extension with `require("telescope").load_extension("rizom_brain")`:

| Command                            | Picks                                                       |
| ---------------------------------- | ----------------------------------------------------------- |
| `:Telescope rizom_brain brains`    | a brain; Enter opens its notes, other keys start or stop it |
| `:Telescope rizom_brain notes`     | a note in any folder, by name                               |
| `:Telescope rizom_brain grep`      | a note in any folder, by what it says                       |
| `:Telescope rizom_brain search`    | what your brain finds by meaning                            |
| `:Telescope rizom_brain related`   | what your brain relates to the open note                    |
| `:Telescope rizom_brain backlinks` | a line that links to the open note                          |

In the brains picker, `<C-g>` starts a brain, `<C-x>` stops it, `<C-y>` syncs it, `<C-o>` connects it and `<C-e>` picks one of its conflicts.

## Publish

In a post, a deck or a project, save and run `:Brain publish`. Answer yes once. What you changed goes up first, then your brain publishes it and says where. If the entry is not ready, your brain says why and nothing is published.

Publishing requires an admin. [Check the website separately](../troubleshooting.md#post-not-live).

## When both sides changed

If a file changed in your brain and in the folder before they met, your brain's version goes into the file and the conflict is told. `:Brain conflicts` opens it in a tab of its own: your version on the left, the brain's on the right, as a diff. Merge into either side as you like, then `:Brain keep mine` or `:Brain keep brain`. The other version goes and the tab closes.

## Rename and delete

Renaming a note's file renames the note in your brain, which keeps the entry. Deleting a file deletes it in your brain. Files that went missing while Neovim was closed, or more than five at once, wait for your yes.

## Keys

The plugin sets no keys of its own. A set that fits under one leader:

```lua
local map = vim.keymap.set
map("n", "<leader>rb", "<cmd>Telescope rizom_brain brains<CR>", { desc = "Brains" })
map("n", "<leader>rn", "<cmd>Telescope rizom_brain notes<CR>", { desc = "Notes" })
map("n", "<leader>rs", "<cmd>Telescope rizom_brain search<CR>", { desc = "Search by meaning" })
map("n", "<leader>ra", "<cmd>Brain ask<CR>", { desc = "Ask your brain" })
map("x", "<leader>ra", ":Brain ask<CR>", { desc = "Ask about the selection" })
map("n", "<leader>rc", "<cmd>Brain capture<CR>", { desc = "Capture a thought" })
map("x", "<leader>rc", ":Brain capture<CR>", { desc = "Capture the selection" })
map("n", "<leader>rk", "<cmd>Brain related<CR>", { desc = "Related pane" })
map("n", "<leader>rm", "<cmd>Brain comments<CR>", { desc = "Comments on this note" })
map("x", "<leader>rm", ":Brain comment<CR>", { desc = "Comment on the selection" })
map("n", "<leader>re", "<cmd>Brain create<CR>", { desc = "New entry" })
map("n", "<leader>rp", "<cmd>Brain publish<CR>", { desc = "Publish this entry" })
```

`:help rizom-brain.txt` has every command.

## A week later

Your brain is a folder you edit like any other. You never open a browser to write, and what you write in chat or Studio is in the folder when you next look.

- **Asks across everything** you hold, from the note you are in, with sources that open in a split.
- **Links entries** as you type, and shows what links back.
- **Shows related notes** beside the one you are writing.
- **Publishes a post** from the buffer you are in, after one yes.

Exact steps: [The Drive and Obsidian](../drive-and-obsidian.md#in-neovim), [Content management](../content-management.md).
