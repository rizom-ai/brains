# Rizom Brain for Neovim

Keeps a folder in step with your brain while you write in Neovim. The plugin runs `brain vault <folder> --json` (from `@rizom/brain`) as a job: the brain's changes arrive in the folder, a saved file goes up at once, and a buffer the brain changed is read again when it holds no unsaved changes of its own. It needs Neovim 0.10 or later and the `brain` command.

## Set up

Until it has a public repository, point your plugin manager at this folder. With lazy.nvim:

```lua
{
  dir = "~/Documents/brains/packages/neovim-plugin",
  config = function()
    require("rizom-brain").setup({
      folder = "~/brain",
      -- The first time only; the folder keeps it.
      address = "yourbrain.example",
    })
  end,
}
```

The app password is the one `brain vault` keeps: run `brain vault ~/brain --address yourbrain.example --once` on a terminal once to enter it, or set `BRAIN_VAULT_USERNAME` and `BRAIN_VAULT_PASSWORD` for Neovim.

Opening a file in the folder starts it. The first sync asks before it does anything, with what it will download, send up and replace.

## Use

- `:Brain status`, `:Brain sync` (compare everything now), `:Brain stop`, `:Brain start`.
- `:Brain conflicts`: pick a conflict waiting for a choice, and see it in a tab of its own: your version on the left, the brain's on the right, as a diff. Merge into either side as you like. `:Brain keep mine` keeps the left side, saved first if you changed it, and `:Brain keep brain` the right; the other goes, the tab closes, and the file is read again unless its buffer holds unsaved changes. Keeping yours waits while the file holds unsaved changes, and nothing is replaced when the file changed since the conflict was shown. A file that is not text is not opened: where each version is is told, and `:Brain keep` works the same. The statusline counts the conflicts waiting.
- In the statusline: `require("rizom-brain").status()`, which reads "Brain: starting", "Brain: syncing", "Brain: in step", "Brain: away", "Brain: a sync failed, retrying", "Brain: stopped", or "Brain: stopped, see :messages" when it ended with something to say.
- Files with unsaved changes are left alone until saved: a change from the brain to such a file waits.

## Options

| Option      | Default       | What it is                                            |
| ----------- | ------------- | ----------------------------------------------------- |
| `folder`    | (required)    | The folder kept in step with the brain.               |
| `address`   | none          | The brain, the first time the folder is synced.       |
| `cmd`       | `{ "brain" }` | How `brain` is started, for a local install or `bun`. |
| `autostart` | `true`        | Start when a file in the folder is opened.            |

## Tests

`bun run test` runs the plugin against a stand-in for `brain vault` (`test/run.lua`), then end to end against the real `brain vault` and a brain on a port (`test/e2e.test.ts`). It needs `nvim` on the path: Core CI installs a pinned Neovim for it, and a machine without one skips them with a note.
