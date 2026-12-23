---
"@rizom/brain": minor
---

`brain backup --live` backs up a running brain without stopping or pausing it. The instance directory must be its own btrfs subvolume: the command takes one atomic snapshot, repairs that private copy as after a power loss, writes the same encrypted recovery point as `--stopped`, and deletes the copy. It refuses when part of the instance is a separate mount or subvolume, when an `assets:*` maintenance command is running, or when Git history stays damaged after three snapshots.
