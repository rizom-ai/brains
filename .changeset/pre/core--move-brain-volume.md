---
"@rizom/brain": minor
"@rizom/ops": minor
---

`deploy/scripts/move-brain-volume.ts` moves a running brain into a live backup volume on the server's own disk, so `brain backup --live` works without an extra disk. It puts everything back if the brain does not become ready. You run it by hand; no existing server changes.
