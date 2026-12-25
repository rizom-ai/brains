# @brains/vault-sync

The sync engine that keeps a folder of files in step with a brain through its drive (`plugins/webdav`). The Rizom Brain plugin for Obsidian runs it, and so does `brain vault` (`packages/brain-cli`), which the Neovim plugin (`packages/neovim-plugin`, published as `rizom-ai/rizom-brain.nvim`) runs. `docs/drive-and-obsidian.md` describes both for people who use them.

The brain's structure leads: notes are the files at the top of the folder, every other entry sits in the folder of its type, and anything else stays local. A version is told by the brain's ETag and a hash of the file, never by size or time. An edit made in both places is never lost: the brain's version goes into the folder and the other is kept as a conflict.

## Using it

- `SyncEngine` takes a vault (`SyncVault`: files by path), a `DriveClient` and a `StateStore`. `HttpFetch` is how the drive client sends a request, so each editor brings its own.
- `ChangeWatcher` and `ChangeFollower` follow the drive's change feed (`.brain/changes`) and sync the types that changed.
- `SyncEngine.comments(path)` reads the threads of comments on the entry a file is, and `SyncEngine.comment(path, action)` opens a thread on a passage, answers, resolves, reopens, attaches again or removes one. Both answer with a status: `ok`, `refused` with the brain's reason, `not-in-brain` for a file the brain does not hold, `old-brain`, `offline`, `unavailable` or `signed-out`. A passage is its words and what stands around them (`@brains/utils/passage-anchor` makes one from a selection and finds it again), so nothing is sent first when the file has unsent edits. Threads are never files: the `comment` type is in no vault.
- `ChangeFollower` takes an optional `onChanged`, called with every type the brain said changed, the ones no vault holds too. A panel that shows comments reads them again when it names `COMMENT_TYPE`, and after `fullSync`, when changes may have been missed.
- `generated` is optional: files an editor wants for the brain's types, in a folder of its own that is never synced. Obsidian passes its templates, fileClasses and bases.

## Tests

`test/` runs the engine against a real brain in process: the note, image, document, conflict and comments packages and the drive, over an entity store on disk. `@brains/vault-sync/test` exports that brain and a vault for other packages' tests.
