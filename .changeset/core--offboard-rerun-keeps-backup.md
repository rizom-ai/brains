---
"@rizom/ops": patch
---

An offboarding rerun no longer deletes a server whose final backup has expired. Before, a rerun on or after the deletion day of the image an earlier run took deleted that image as expired, still trusted it, and went on to archive, DNS and server deletion with no backup left. `user:offboard` no longer deletes any image; the scheduled `offboard:prune-backups` workflow does. A rerun keeps the earlier image only while its deletion day is still ahead, and otherwise takes a fresh one with a new 30-day deletion day. Right before each server is deleted, the image is looked up again at Hetzner and must be a finished image of that server that is not yet due; if it is missing or due, a fresh one is taken, and if that fails the server is not deleted. The dry run no longer lists expired images of other servers.
