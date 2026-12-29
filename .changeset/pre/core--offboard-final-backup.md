---
"@rizom/ops": patch
---

Offboarding now keeps a final backup of each server before it destroys anything. `user:offboard --apply` shuts the server down through the Hetzner API and keeps a snapshot image, labeled with the handle, server ID and a deletion day 30 days out. If the shutdown or image fails, nothing is archived or deleted, and a rerun keeps the image an earlier run took. The log names each image and its deletion day. Restore an image only without public networking or behind a deny-all firewall, because the brain starts on boot. The new `brains-ops offboard:prune-backups` command deletes expired images. A new scheduled `offboard-backups.yml` workflow runs it, and every offboarding runs it too.
