---
"@rizom/brain": patch
---

`brain vault <folder> --once` keeps a folder of files in step with a brain, the way the Rizom Brain plugin keeps an Obsidian vault: notes at the top, every other entry in its type's folder, through the brain's drive. Name the brain once with `--address`; the first sync shows what it will download, send up and replace, and starts on a yes (or `--yes`). The app password comes from `BRAIN_VAULT_USERNAME` and `BRAIN_VAULT_PASSWORD`, or is asked on a terminal and kept in `~/.config/rizom-brain/credentials.json` for its owner only. Deleted files go to the folder's `.rizom-brain/trash`. Following the brain without `--once` comes later.
