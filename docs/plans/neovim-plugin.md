# Plan: Rizom Brain for Neovim

## Status

Phases 1 to 8 shipped: the engine is `@brains/vault-sync` (#1101), `brain vault <folder> --once` syncs a folder (#1110), `brain vault` follows the brain, with renames paired by the engine (#1112), and the Neovim plugin runs `brain vault --json`, deletions asked in Neovim included (#1113), conflicts shown as a diff and settled in Neovim (#1115), and Connect for `brain vault` in the browser, with Studio's card for it (#1118; deployed brains have the card after a release and a fleet bump). Phase 9, publishing, waits for the owner's yes.

## Background

The Rizom Brain plugin for Obsidian keeps a vault on disk in step with a brain through the drive (`plugins/webdav`). Its sync engine, in `packages/obsidian-plugin/src/engine/`, has no Obsidian imports: it takes a vault (`SyncVault`), a drive client and a state store. Two things in it are still Obsidian's: it writes the `_obsidian/` templates, fileClasses and bases, and it points Obsidian's Templates setting at them.

People who write in Neovim have no way to work on their brain's notes as files, other than mounting the drive, which does not work offline and has no conflict handling.

## Goal

A folder on disk that stays in step with the brain, the way an Obsidian vault does, edited in Neovim.

1. The person runs `brain vault ~/brain` once with the brain's address and an app password. The first sync lists what it will download, upload and replace, and starts on a yes.
2. From then on `brain vault` keeps the folder in step: changes made in the brain arrive through the drive's change feed, files saved in the folder go up.
3. In Neovim, the Rizom Brain plugin starts `brain vault` for the folder, shows its state in the statusline, syncs a file on `:w`, reloads buffers the brain changed, and opens a conflict as a side-by-side diff.

`brain vault` works without Neovim too: with Helix, Emacs or no editor at all.

## Non-goals

- No second sync engine. Neovim and `brain vault` use the Obsidian plugin's engine, moved into a package of its own.
- No `_obsidian/` files outside Obsidian.
- No sync of files outside the brain's structure. As in Obsidian, notes sit at the root, every other type in its own folder, and anything else stays local.
- No Lua sync logic. The Neovim plugin talks to `brain vault`; it does not reach the drive itself.
- None of the Obsidian plugin's brain features (file marks, related notes, quick capture, publish, Ask) for Neovim in this plan. Their drive calls are in the shared drive client and engine (`@brains/vault-sync`), so a later Neovim plan can use them.

## Design

### Packages

```
packages/vault-sync         @brains/vault-sync: engine, drive client, change feed,
                            state, placement, images, MemoryVault
  ├─ packages/obsidian-plugin   Obsidian vault, settings, dialogs; adds _obsidian/ files
  └─ packages/brain-cli         `brain vault <folder>`: a vault on disk, a folder watcher
        └─ packages/neovim-plugin   Lua; runs `brain vault --json` as a job
```

### Generated files

The engine takes an optional `generated` hook: a folder that is never synced, the files to write there for the brain's types (each kept as the brain writes it or the person's once changed), and a step that runs after they are written, told whether it was the first time. The Obsidian plugin passes the `_obsidian/` files and, on the first write, points Templates at `_obsidian/templates` when no folder is chosen. `SyncVault` loses its template-folder methods. The stored state keeps `generated`. `templateFolderSet` becomes `generatedSetUp`, set only once the step succeeded, so a step that fails is tried again. In state saved before it existed, the files being recorded says the step ran, as it always did with them, so nothing changes for people using the plugin now.

### `brain vault`

`brain sync` is directory-sync's command for a brain's own sync, so this one is named `brain vault`. The folder vault and its state store are in `@brains/vault-sync/folder`, next to the engine; the command is in `packages/brain-cli`.

```
brain vault <folder> [--address <url>] [--once] [--yes] [--json]
```

- State lives in `<folder>/.rizom-brain/state.json`. A dot-folder is never synced.
- The app password is kept in `~/.config/rizom-brain/credentials.json` (mode 0600), by brain address. `BRAIN_VAULT_USERNAME` and `BRAIN_VAULT_PASSWORD` take precedence.
- Without `--once` it keeps running: the change feed (`ChangeWatcher`, `ChangeFollower`), a full compare every 30 minutes, and a folder watcher that sends saves, deletes and renames to the engine.
- A file is busy for two seconds after it was written to, as in Obsidian. Under `--json` the editor also names the files it holds unsaved changes for.
- Questions (first sync, more than five deletions, conflicts) are asked on the terminal, or sent as JSON messages under `--json` and answered the same way.

#### Flow

```
start
  ├─ no credentials ──────────────► exit 2, says how to connect
  ├─ brain older than 0.2.0-alpha.769 ─► exit 2, names the version
  ├─ first sync ─► plan ─► yes ──► apply ─► follow
  │                  └─ no ──────► exit 0, nothing changed
  └─ follow
       ├─ change feed: types changed ─► partial sync
       ├─ watcher: file saved ─────────► sync that file
       ├─ watcher: file gone ──────────► delete in the brain
       ├─ watcher: gone + same content appears ─► rename in the brain
       ├─ brain unreachable ───────────► retry; full compare every 5 min
       ├─ app password refused ────────► stop following, say so, exit 2
       └─ SIGINT/SIGTERM ──────────────► finish the running sync, exit 0
```

### Renames

Obsidian reports a rename; a folder watcher or a file manager leaves a file gone and another new. The engine pairs those itself when it compares: a note at the top of the vault that the brain still holds unchanged and that is gone, and exactly one new, non-empty note with the hash recorded for it, is renamed in the brain as a rename the editor told of is, and an open conflict follows it. The brain renames notes only, so other files moved stay a delete and a new file. A rename the brain refuses is undone in the vault and the vault is listed again; one it cannot make yet waits, and neither half is compared until it is made. Pairing at the compare, not on the watcher's events, needs no timing: both halves are seen together, a folder moved whole is paired file by file, and `--once` finds renames made between runs. A note that was also changed, or one of two gone notes with the same text, is a delete and a new file.

### Neovim plugin

- `packages/neovim-plugin`, Lua, with `lua/rizom-brain/` and `plugin/rizom-brain.lua`. Neovim 0.10 or later (`vim.system`, `vim.uv`).
- `require("rizom-brain").setup({ folder = "~/brain" })`. It starts `brain vault <folder> --json` when a buffer in the folder opens, and stops it when Neovim quits.
- Messages are JSON lines on the job's stdin and stdout: `status`, `report`, `ask`, `answer`, `busy`, `changed`, `conflicts`, `settle`.
- `:Brain status`, `:Brain sync`, `:Brain conflicts`, `:Brain connect`. A statusline function `require("rizom-brain").status()`.
- `:w` on a file in the folder sends it to sync. A file the brain changed is reloaded with `:checktime` when its buffer has no unsaved changes; with unsaved changes it is reported busy and left alone.
- A conflict opens as `:diffsplit` of the brain's version and the folder's copy; `:Brain keep brain|mine` settles it.
- Tests run in `nvim --headless -l` against a stand-in `brain vault` that replays messages. CI installs Neovim.

### Connect

Studio's Connect card hands the app password back through an `obsidian://` link. For `brain vault`, Studio redirects to a local address instead: `brain vault connect <address>` listens on `127.0.0.1` on a free port, opens the brain on the Drive section of the account, as Obsidian's Connect does, with `connect=cli` and `callback=http://127.0.0.1:<port>/` in place of `connect=obsidian`, and takes the password from the redirect when the state matches. Studio accepts only a `127.0.0.1` or `localhost` callback. Until this phase ships, the person creates the app password in Studio's Drive section and enters it.

## Phases

Each phase is one PR.

1. **Extract the engine.** `packages/vault-sync` holds the engine and its tests. The `_obsidian/` files become the `generated` hook; `SyncVault` loses its template-folder methods. The Obsidian plugin behaves as before and its build still bundles the engine.
2. **`brain vault --once`.** A vault on disk, credentials from the environment or the credentials file, the first-sync plan on the terminal with `--yes` to apply, one full sync, then exit with a status. Tests run the engine against a temporary folder and an in-process drive.
3. **`brain vault` keeps running.** Change feed, folder watcher for saves and deletes, renames paired by the engine, 30-minute full compare, clean stop on a signal.
4. **Renames.** Folded into phase 3, and made by the engine at each compare: following without them turned a move into a deletion in the brain.
5. **`--json` and the Neovim walking skeleton.** The message protocol; the plugin starts the job, shows the status, sends saves, reloads changed buffers, and asks the first-sync question with `vim.ui.select`.
6. **Deletes asked in Neovim.** More than five deletions, or files gone while nothing was running, are asked with `vim.ui.select`.
7. **Conflicts in Neovim.** `:Brain conflicts`, the diff split, settling a conflict (the drive's `DELETE /dav/.brain/conflicts/<id>`).
8. **Connect.** `brain vault connect` and Studio's local callback; `:Brain connect`. Needs a brain release before a deployed brain has it.
9. **Publishing.** A public repository for the Neovim plugin, installable with lazy.nvim, with a release of its own from this repository, as the Obsidian plugin has (`rizom-ai/obsidian-rizom-brain`). The docs already have `brain vault` and Neovim. Creating the repository and the first release need the owner's yes.

## Open questions

- The plugin's public repository name. `rizom-ai/rizom-brain.nvim` follows Neovim's convention.
- Whether `brain vault` should ship in `@rizom/brain` or in a smaller package of its own. `@rizom/brain` is a 7 MB Bun bundle with the whole runtime; a person who only syncs needs a fraction of it. It starts in `@rizom/brain`; a package of its own is a later step if the install size bothers people.
