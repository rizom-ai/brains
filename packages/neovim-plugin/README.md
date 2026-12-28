# Rizom Brain for Neovim

Keeps folders in step with your brains while you write in Neovim: one folder per brain, as many as you like. The plugin runs `brain vault <folder> --json` (from `@rizom/brain`) as a job for each folder: the brain's changes arrive in the folder, a saved file goes up at once, and a buffer the brain changed is read again when it holds no unsaved changes of its own. It needs Neovim 0.10 or later and the `brain` command.

## Set up

It is published as `rizom-ai/rizom-brain.nvim`, whose README (`public/README.md` here) has the setup from there. To run the code in this folder instead, point your plugin manager at it. With lazy.nvim:

```lua
{
  dir = "~/Documents/brains/packages/neovim-plugin",
  config = function()
    require("rizom-brain").setup({
      vaults = {
        -- The address the first time only; the folder keeps it.
        { folder = "~/brains/mine", address = "yourbrain.example" },
        { folder = "~/brains/team", address = "team.example", name = "team" },
      },
    })
  end,
}
```

To connect, run `:Brain connect`: your brain opens in the browser on its Drive section. Its Connect card shows a code and a port; Neovim shows the same two, and you connect only if they match. `brain vault` then has an app password of its own and keeps it. Neovim does not connect on its own: without an app password, opening a file in the folder says so. Your brain needs a version with Connect for `brain vault`; with an older one, create an app password in the Drive section and run `brain vault ~/brain --address yourbrain.example --once` on a terminal once to enter it, or set `BRAIN_VAULT_USERNAME` and `BRAIN_VAULT_PASSWORD` for Neovim.

Opening a file in a folder starts that folder's `brain vault`, run from that folder: the `brain` you installed answers, not a copy pinned by a project Neovim was started in. A folder syncs with one brain; a folder inside another, or set twice, is refused. The first sync asks before it does anything, with what it will download, send up and replace. Both the first sync and deletion prompts offer No first. If you decline deletions, nothing is deleted. Run `:Brain stop` then `:Brain start` to review them again.

Before starting sync in each folder, the plugin checks `brain --version` against `minBrainCli` in `release.json`. If the command is missing or too old, Neovim explains how to update it. If `brain vault` fails, Neovim shows its exit code and the last few lines of error output. After three failed starts in a row, opening another file no longer starts sync automatically. Run `:Brain start` to try again.

## Use

- Commands act on the folder of the file you are in. Outside the folders, with several set, they ask which; `:Brain status` there lists them all.
- `:Brain status`, `:Brain sync` (compare everything now), `:Brain stop`, `:Brain start`, `:Brain connect` (a new app password, confirmed in the browser).
- `:Brain conflicts`: pick a conflict waiting for a choice, and see it in a tab of its own: your version on the left, the brain's on the right, as a diff. Merge into either side as you like. `:Brain keep mine` keeps the left side, saved first if you changed it, and `:Brain keep brain` the right; the other goes, the tab closes, and the file is read again unless its buffer holds unsaved changes. Keeping yours waits while the file holds unsaved changes, and nothing is replaced when the file changed since the conflict was shown. A file that is not text is not opened: where each version is is told, and `:Brain keep` works the same. The statusline counts the conflicts waiting.
- In the statusline: `require("rizom-brain").status()`, for the folder of the file in the window: "Brain: starting", "Brain: syncing", "Brain: in step", "Brain: away", "Brain: a sync failed, retrying", "Brain: stopped", or "Brain: stopped, see :messages" when it ended with something to say. With one folder it shows in every window; with several it names the folder, as in "Brain team: in step", and is empty outside them.
- Files with unsaved changes are left alone until saved: a change from the brain to such a file waits.

## New entries

`:Brain create`, or `:Brain create post` with a type named, makes a new entry from your brain's template for that type: you give its title, and the template's fields, the title and today's date are filled in, as Obsidian's templates are. A note is made at the top of the folder and any other entry in its type's folder, under a name made from the title (the next free one when it is taken), and it opens, ready to write; it goes up at once. Without a type, it asks which of the types your brain keeps more than one of. It needs a `brain` command recent enough to ask.

## Links

Your brain links its entries as `[[type/id|words]]`, such as `[[post/brewing|On brewing]]`; a short `[[id]]` is one it could not place. In a note of one of the folders:

- After `[[`, completion offers the folder's entries by title and inserts the link whole. With nvim-cmp, add `{ name = "rizom_brain" }` to its sources; without it, `<C-x><C-o>` completes the same.
- `gf` on a link opens the entry's file: a note is `id.md` at the top of the folder, any other entry `type/id.md`. A link to an entry the folder does not hold says so; off a link, `gf` is Neovim's own.
- `:Brain backlinks` lists what links to the note you are in, in the quickfix list; `:Telescope rizom_brain backlinks` picks from it with a preview.

A link to an entry of a brain yours is connected with names that brain first: `[[@yeehaa.io/post/x|words]]`.

- After `[[@`, completion offers the brains yours is connected with; after one and its `/`, that brain's entries for the words you type (two or more), searched once you pause. Picking one writes the link with its title.
- `gf` on such a link opens the entry's copy, read-only, when your brain keeps one at `@brain/type/id.md`; else its page in the browser; else, for an entry that brain shares with yours, its text, read-only, in a buffer named `brain://@brain/type/id`. Or it says that its brain does not answer or shows no such entry.

`links = false` in the setup leaves links alone.

## Ask your brain

`:Brain ask <question>`, or `:Brain ask` to be asked for one, asks the brain of the folder you are in. On a visual selection, `:'<,'>Brain ask <question>` asks about the lines selected: they go quoted under the question. The question is about the note it is asked from, as Obsidian's Ask panel is by default. The answer opens in a pane to the right, as Markdown, with its sources: Enter on a source the folder holds opens it, Enter on a source from another brain opens it by its address as `gf` opens a link to it, `i` on one inserts it as a link at the cursor in the note beside, and `a` in the pane asks the next question in the same conversation. A change the brain waits to make, such as saving a link, is listed with a number; `:Brain approve` or `:Brain decline` answers the first that waits, `:Brain approve 2` the one numbered 2. `:Brain new` starts a new conversation. While your brain is answering, a new question, a decision or a new conversation waits for it, so an answer always lands in its own conversation. It needs a brain recent enough to be asked, with chat turned on, and a `brain` command recent enough to ask: an older one says so in the pane.

## Capture

`:Brain capture <text>`, or `:Brain capture` to be asked for it, sends a thought to the brain of the folder you are in. On a visual selection, `:'<,'>Brain capture` sends the lines selected. It offers a title from the text's first line that says something; the note is made at the top of the folder under that title, the next free name when it is taken, and goes up at once. A web address on its own is not made a note: the brain is asked to save it as a link, in the Ask pane, where you approve it.

## Publish

`:Brain publish` in a post, a deck or a project (an entry in its type's folder) asks your brain to publish it now, after one yes. It is for an admin of the brain, as publishing in chat is. What the file holds is what is published: a buffer with unsaved changes is to be saved first, and what changed goes up before the brain is asked. Your brain decides whether the entry is ready, and its reason is told when it says no; a published entry says where it is. It needs a brain recent enough to be asked, and a `brain` command recent enough to ask.

## Related as you write

`:Brain related` opens a pane beside the note you are in with the entries your brain holds nearest to it, linked or not, as Obsidian's side panel does. It follows you from note to note and asks again when you save; Enter on an entry the folder holds opens it beside the pane. `:Brain related` again closes it. It needs a brain that indexes by meaning.

With `related = { other_brains = true }` in setup, the pane also asks the brains yours is connected with what they hold near the note, and lists it under "Other brains", each entry marked with its brain; Enter opens one by its address, as `gf` opens a link to it. It is off unless you turn it on. When on, it asks only after you have stayed on a note for 2 s, and once until you save the note; what leaves your brain is the note's title and its opening, never the whole note. A brain that is busy or does not answer is named there, and not asked again for now.

## Search

`:Brain search <query>`, or `:Brain search` to be asked for one, searches your brain: by meaning where it keeps an index of meaning, by words where it does not. What the folder holds goes to the quickfix list with where it matched; what it does not hold is counted. `:Telescope rizom_brain search` picks from the same, with a preview. It needs a brain recent enough to be searched, and a `brain` command recent enough to ask.

`:Brain search! <query>` searches the brains yours is connected with too. Their entries follow yours in the quickfix list, each marked with its brain (`@yeehaa.io  Title`); Enter on one opens its page in the browser, or says it has none. A brain that did not answer within five seconds, or is busy, is named in a notice. Only the words you typed leave your brain. `:Telescope rizom_brain search across=true` picks from the same.

## Comments

The people of a brain comment on a passage of a note, answer in the thread and resolve it, as in Studio and Obsidian. On a visual selection, `:'<,'>Brain comment` asks for the text and opens a thread on the words selected (`:'<,'>Brain comment <text>` with it typed): characters selected with `v` as they are, lines selected with `V`, a block or a range typed by hand as whole lines. The note need not be saved first, since the brain keeps a passage by its words and finds it again after the note changed.

`:Brain comments` lists the threads of the note you are in, in a pane beside it: the open ones in the order of their passages, those whose words are gone from the note after them, the resolved ones under a heading of their own. Each open thread's passage is highlighted in the note while the list is open, with the group `RizomBrainComment`, linked to `DiffText` unless you set it. In the list, `<CR>` goes to the thread's passage, `r` replies, `x` resolves or reopens, `a` attaches a lost thread to the words last selected in the note, `D` removes the thread for everyone after a yes (for whoever opened it, or an admin), and `q` closes the list. What the brain suggests as a comment, from what people said in a conversation, is listed above the threads under `## Suggested from conversations`, with where it was said: there `+` adds it to the comments, `-` dismisses it, and `<CR>` goes to its passage and highlights it. The list is read again after each of these, and when your brain says comments changed. It needs a brain recent enough to keep comments, and a `brain` command recent enough to ask: an older one says so in the list.

## With Telescope

With telescope.nvim, `require("telescope").load_extension("rizom_brain")` adds these pickers:

- `:Telescope rizom_brain brains` lists every brain with its address and where its run is. Enter picks a note in its folder; `<C-g>` starts it, `<C-x>` stops it, `<C-y>` syncs it, `<C-o>` connects it, and `<C-e>` picks one of its conflicts.
- `:Telescope rizom_brain notes` picks a note by name across every folder, each shown with its folder's name.
- `:Telescope rizom_brain grep` searches what the notes of every folder say.
- `:Telescope rizom_brain related` lists the entries your brain holds nearest to the open note, linked or not, with a preview; Enter opens one the folder holds. It needs a brain that indexes by meaning, and a `brain` command recent enough to ask: an older one says so.
- `:Telescope rizom_brain search` asks what to search for and picks from what your brain finds, by meaning where it can, with a preview; Enter opens one the folder holds. With `across=true`, what the brains yours is connected with find follows, and Enter opens such an entry's page.

The pickers are built on `require("rizom-brain").vaults()`, `.act(folder, action)` and `.related(callback)`, which other pickers can use too. With telescope-ui-select, the plugin's own questions (which conflict, which folder, the first sync) open in Telescope as well.

## Options

| Option      | Default                    | What it is                                            |
| ----------- | -------------------------- | ----------------------------------------------------- |
| `vaults`    | `{}`                       | The folders, each `{ folder, address, name }`.        |
| `cmd`       | `{ "brain" }`              | How `brain` is started, for a local install or `bun`. |
| `autostart` | `true`                     | Start when a file in the folder is opened.            |
| `related`   | `{ other_brains = false }` | The related pane; see below.                          |

Each vault is `folder`, the folder kept in step; `address`, its brain, needed the first time the folder syncs; and `name`, shown in the statusline and in questions when there are several, the folder's own name unless set.

## Tests

`bun run test` runs the plugin against a stand-in for `brain vault` (`test/run.lua`), then end to end against the real `brain vault` and a brain on a port (`test/e2e.test.ts`). It needs `nvim` on the path: Core CI installs a pinned Neovim for it, and a machine without one skips them with a note.

## Releasing

The public repository `rizom-ai/rizom-brain.nvim` holds `lua/`, `plugin/`, `doc/`, `public/README.md` as its README, and the license (`bun scripts/public-repo.ts` assembles them). Its "Release" workflow, started by hand, checks this repository out at a ref, runs this package's tests with Neovim, and publishes those files with a tag `v<version>` and a GitHub release. It has a dry run that lists what it would publish. The plugin has its own version line, in `release.json` with the oldest `@rizom/brain` and brains it needs; to release, raise `version` there, merge, and start that workflow.
